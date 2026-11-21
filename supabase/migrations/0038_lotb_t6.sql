-- Lot B (T6) : enrôlement N1 de bout en bout (critères V-01 à V-06 et V-08 du livrable 13).
--
--  1. Consentement (exigence 5.3 du cahier) : consent_texts (texte exact par objet, version et langue, lisible par tout
--     utilisateur connecté) et consents (objet, version du texte, langue, date ; journal immuable du titulaire). Un dossier
--     N1 ou N2 n’est reçu qu’avec le consentement IDENTITY_VERIFICATION (DiasPay et son partenaire de vérification
--     traitent les pièces pour vérifier l’identité), dans une version publiée (CONSENT_REQUIRED sinon).
--  2. Pièces : type de pièce (ID_CARD, PASSPORT, RESIDENCE_PERMIT) et face (FRONT, BACK, PHOTO_PAGE) ; N1 exige la pièce
--     complète (recto et verso, ou page avec photo d’un passeport) et un selfie. Empreinte SHA-256 désormais obligatoire
--     (HASH_REQUIRED), taille de 10 Mo au plus (FILE_TOO_LARGE, limite du bucket « identity »), JPEG, PNG ou PDF
--     (FILE_TYPE). Les métadonnées de localisation sont retirées par l’application avant l’envoi (réencodage JPEG) : le
--     serveur ne peut pas le vérifier.
--  3. Statut par pièce (SUBMITTED, ACCEPTED, RESUBMIT, REJECTED, SUPERSEDED) avec motif ; statut de dossier
--     RESUBMIT_REQUESTED (« pièce à reprendre ») ; resubmit_enrolment_document remplace la seule pièce à reprendre, les
--     pièces acceptées sont conservées (V-05). Résultat KYC RESUBMIT (une pièce désignée, avec motif).
--  4. KYC simulé (V-08, mock_mode seulement, réglage dev_only kyc_simulated_result) : APPROVED, REJECTED, REVIEW et
--     RESUBMIT_BACK (verso, ou page avec photo, à reprendre). Après une reprise, le simulateur accepte (pas de boucle).
--  5. Alertes dans l’application à chaque changement de statut d’un dossier (notifications, sans tx_id) : types
--     ENROLMENT_SUBMITTED, ENROLMENT_IN_REVIEW, ENROLMENT_RESUBMIT, ENROLMENT_APPROVED, ENROLMENT_REJECTED.
--  6. my_enrolment renvoie aussi les pièces du dernier dossier (type, face, statut, motif), sans chemin de stockage.
-- Aucun droit pour anon ; écritures seulement par les fonctions. Tests : supabase/tests/09_lotb.sql (section T6).

-- ---------- 1. Statuts et journal ----------
alter table enrolment_cases drop constraint if exists enrolment_cases_status_check;
alter table enrolment_cases add constraint enrolment_cases_status_check
  check (status in ('SUBMITTED','IN_REVIEW','RESUBMIT_REQUESTED','APPROVED','REJECTED'));
alter table enrolment_cases drop constraint if exists enrolment_cases_kyc_result_check;
alter table enrolment_cases add constraint enrolment_cases_kyc_result_check check (kyc_result in ('APPROVED','REJECTED','REVIEW','RESUBMIT'));
drop index if exists enrolment_cases_one_open;
create unique index enrolment_cases_one_open on enrolment_cases(profile_id) where status in ('SUBMITTED','IN_REVIEW','RESUBMIT_REQUESTED');

alter table enrolment_events drop constraint if exists enrolment_events_event_check;
alter table enrolment_events add constraint enrolment_events_event_check check (event in (
  'CASE_SUBMITTED','KYC_RESULT','CASE_CLAIMED','CASE_APPROVED','CASE_REJECTED','DOCUMENT_VIEWED','LEVEL_CHANGED',
  'CONSENT_RECORDED','CASE_RESUBMIT_REQUESTED','DOCUMENT_REPLACED','CASE_RESUBMITTED'));

-- ---------- 2. Pièces : type, face, statut, motif ----------
alter table enrolment_documents
  add column if not exists document_type text check (document_type in ('ID_CARD','PASSPORT','RESIDENCE_PERMIT')),
  add column if not exists side text check (side in ('FRONT','BACK','PHOTO_PAGE')),
  add column if not exists status text not null default 'SUBMITTED' check (status in ('SUBMITTED','ACCEPTED','RESUBMIT','REJECTED','SUPERSEDED')),
  add column if not exists review_reason text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists replaces_id uuid references enrolment_documents(id);
alter table enrolment_documents drop constraint if exists enrolment_documents_resubmit_reason;
alter table enrolment_documents add constraint enrolment_documents_resubmit_reason
  check (status not in ('RESUBMIT','REJECTED') or length(trim(coalesce(review_reason, ''))) >= 3);
-- Pièces des dossiers déjà tranchés : statut aligné sur le dossier.
update enrolment_documents d set status = case c.status when 'APPROVED' then 'ACCEPTED' else 'REJECTED' end,
       review_reason = case when c.status = 'REJECTED' then coalesce(c.rejection_reason, 'Dossier refusé') end
  from enrolment_cases c where c.id = d.case_id and c.status in ('APPROVED','REJECTED') and d.status = 'SUBMITTED';

-- ---------- 3. Consentements ----------
create table if not exists consent_texts (
  purpose      text not null check (purpose in ('IDENTITY_VERIFICATION')),
  version      text not null check (version ~ '^[A-Za-z0-9._-]{1,40}$'),
  locale       text not null check (locale in ('fr','en')),
  body         text not null check (length(trim(body)) >= 10),
  published_at timestamptz not null default now(),
  primary key (purpose, version, locale)
);
comment on table consent_texts is 'Texte exact de chaque consentement, par version et par langue (exigence 5.3). Une version publiée ne change plus.';
alter table consent_texts enable row level security;
drop policy if exists consent_texts_read on consent_texts;
create policy consent_texts_read on consent_texts for select to authenticated using (true);
revoke all on consent_texts from anon;
revoke insert, update, delete on consent_texts from authenticated;
grant select on consent_texts to authenticated;

create or replace function _consent_texts_immutable() returns trigger language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = 'Un texte de consentement publié ne se modifie pas : publier une nouvelle version', hint = 'AUDIT_IMMUTABLE';
end $$;
drop trigger if exists consent_texts_immutable on consent_texts;
create trigger consent_texts_immutable before update or delete on consent_texts for each row execute function _consent_texts_immutable();

insert into consent_texts(purpose, version, locale, body) values
 ('IDENTITY_VERIFICATION', 'identite-2026-11-21', 'fr',
  'J’accepte que DiasPay et son partenaire de vérification traitent ces documents pour vérifier mon identité.'),
 ('IDENTITY_VERIFICATION', 'identite-2026-11-21', 'en',
  'I agree that DiasPay and its verification partner process these documents to verify my identity.')
on conflict do nothing;

create table if not exists consents (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references profiles(id) on delete cascade,
  purpose      text not null,
  text_version text not null,
  locale       text not null,
  case_id      uuid references enrolment_cases(id) on delete set null,
  accepted_at  timestamptz not null default now(),
  foreign key (purpose, text_version, locale) references consent_texts(purpose, version, locale)
);
create index if not exists consents_profile on consents(profile_id, accepted_at);
alter table consents enable row level security;
drop policy if exists consents_read on consents;
create policy consents_read on consents for select using (profile_id = auth.uid() or is_validator());
revoke all on consents from anon;
revoke insert, update, delete on consents from authenticated;
grant select on consents to authenticated;

create or replace function _consents_immutable() returns trigger language plpgsql as $$
begin
  -- Suppression du compte (cascade depuis profiles) ; détachement d’un dossier supprimé (on delete set null).
  if tg_op = 'DELETE' and not exists (select 1 from profiles where id = old.profile_id) then return old; end if;
  if tg_op = 'UPDATE' and new.case_id is null and old.case_id is not null
     and (new.profile_id, new.purpose, new.text_version, new.locale, new.accepted_at)
         = (old.profile_id, old.purpose, old.text_version, old.locale, old.accepted_at) then return new; end if;
  raise exception using errcode = 'P0001', message = 'Consentement enregistré : il ne se modifie pas', hint = 'AUDIT_IMMUTABLE';
end $$;
drop trigger if exists consents_immutable on consents;
create trigger consents_immutable before update or delete on consents for each row execute function _consents_immutable();

-- ---------- 4. Contrôle des pièces (par niveau ; T7 précise N2) ----------
-- p_documents : [{kind, documentType?, side?, path, contentHash, mimeType?, sizeBytes?}], chemins sous <uid>/.
create or replace function _check_enrolment_file(p_uid uuid, d jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(d->>'path', '') !~ ('^' || p_uid::text || '/[A-Za-z0-9._/-]{1,200}$') or position('..' in d->>'path') > 0 then
    perform _err('VALIDATION', 'Chemin de pièce invalide');
  end if;
  if nullif(d->>'contentHash', '') is null then perform _err('HASH_REQUIRED', 'Empreinte de la pièce obligatoire'); end if;
  if d->>'contentHash' !~ '^[0-9a-fA-F]{64}$' then perform _err('HASH_INVALID', 'Empreinte invalide'); end if;
  if (d->>'sizeBytes') ~ '^[0-9]+$' and ((d->>'sizeBytes')::bigint <= 0 or (d->>'sizeBytes')::bigint > 10485760) then
    perform _err('FILE_TOO_LARGE', 'Pièce vide ou de plus de 10 Mo');
  end if;
  if nullif(d->>'mimeType', '') is not null and d->>'mimeType' not in ('image/jpeg','image/png','application/pdf') then
    perform _err('FILE_TYPE', 'Format attendu : JPEG, PNG ou PDF');
  end if;
end $$;

create or replace function _check_enrolment_documents(p_level text, p_documents jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
declare v_kinds text[]; v_types text[]; v_sides text[]; v_missing text;
begin
  select coalesce(array_agg(x->>'kind'), '{}') into v_kinds from jsonb_array_elements(p_documents) x;
  select k into v_missing from unnest(_enrolment_required_kinds(p_level)) k where k <> all(v_kinds) limit 1;
  if v_missing is not null then perform _err('DOCUMENT_REQUIRED', 'Pièce obligatoire manquante', v_missing); end if;
  if p_level = 'N1' then
    select coalesce(array_agg(distinct x->>'documentType'), '{}'), coalesce(array_agg(x->>'side'), '{}')
      into v_types, v_sides from jsonb_array_elements(p_documents) x where x->>'kind' = 'ID_DOCUMENT';
    if cardinality(v_types) <> 1 or v_types[1] is null or v_types[1] not in ('ID_CARD','PASSPORT','RESIDENCE_PERMIT') then
      perform _err('VALIDATION', 'Type de pièce d’identité manquant ou multiple');
    end if;
    if v_types[1] = 'PASSPORT' then
      if not ('PHOTO_PAGE' = any(v_sides)) then perform _err('DOCUMENT_REQUIRED', 'Page avec photo du passeport manquante', 'ID_DOCUMENT:PHOTO_PAGE'); end if;
      if cardinality(v_sides) <> 1 then perform _err('VALIDATION', 'Passeport : la seule page avec photo est attendue'); end if;
    else
      if not ('FRONT' = any(v_sides)) then perform _err('DOCUMENT_REQUIRED', 'Recto de la pièce manquant', 'ID_DOCUMENT:FRONT'); end if;
      if not ('BACK' = any(v_sides)) then perform _err('DOCUMENT_REQUIRED', 'Verso de la pièce manquant', 'ID_DOCUMENT:BACK'); end if;
      if cardinality(v_sides) <> 2 then perform _err('VALIDATION', 'Recto et verso : une photo de chaque'); end if;
    end if;
    if (select count(*) from jsonb_array_elements(p_documents) x where x->>'kind' = 'SELFIE') <> 1 then
      perform _err('VALIDATION', 'Un selfie est attendu');
    end if;
  end if;
end $$;

-- ---------- 5. Résultat KYC : RESUBMIT (une pièce, avec motif) ----------
create or replace function _approve_enrolment(p_case uuid, p_actor uuid, p_via text) returns enrolment_cases
language plpgsql security definer set search_path = public as $$
declare c enrolment_cases; v_old text;
begin
  update enrolment_cases set status = 'APPROVED', reviewed_at = now(), reviewer_id = coalesce(reviewer_id, p_actor)
   where id = p_case returning * into c;
  update enrolment_documents set status = 'ACCEPTED', reviewed_at = now()
   where case_id = c.id and status in ('SUBMITTED','RESUBMIT');
  select enrolment_level into v_old from profiles where id = c.profile_id;
  if _level_rank(c.requested_level) > _level_rank(v_old) then
    update profiles set enrolment_level = c.requested_level where id = c.profile_id;
    insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
    values (c.profile_id, c.id, p_actor, 'LEVEL_CHANGED', jsonb_build_object('from', v_old, 'to', c.requested_level, 'via', p_via));
  end if;
  insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
  values (c.profile_id, c.id, p_actor, 'CASE_APPROVED', jsonb_build_object('level', c.requested_level, 'via', p_via));
  return c;
end $$;

-- Pièce à reprendre : la pièce désignée passe en RESUBMIT avec son motif ; les autres pièces en attente sont acceptées
-- (elles seront conservées) ; le dossier attend la reprise (RESUBMIT_REQUESTED).
create or replace function _request_document(p_case uuid, p_document uuid, p_actor uuid, p_reason text, p_via text) returns enrolment_cases
language plpgsql security definer set search_path = public as $$
declare c enrolment_cases; d enrolment_documents;
begin
  if length(trim(coalesce(p_reason, ''))) < 3 then perform _err('REASON_REQUIRED', 'Motif de la pièce à reprendre obligatoire'); end if;
  select * into d from enrolment_documents where id = p_document and case_id = p_case and status in ('SUBMITTED','ACCEPTED');
  if not found then perform _err('NOT_FOUND', 'Pièce introuvable dans ce dossier'); end if;
  update enrolment_documents set status = 'RESUBMIT', review_reason = trim(p_reason), reviewed_at = now() where id = d.id;
  update enrolment_documents set status = 'ACCEPTED', reviewed_at = now() where case_id = p_case and status = 'SUBMITTED';
  update enrolment_cases set status = 'RESUBMIT_REQUESTED', reviewer_id = coalesce(reviewer_id, p_actor) where id = p_case returning * into c;
  insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
  values (c.profile_id, c.id, p_actor, 'CASE_RESUBMIT_REQUESTED',
          jsonb_build_object('document_id', d.id, 'kind', d.kind, 'side', d.side, 'reason', trim(p_reason), 'via', p_via));
  return c;
end $$;

drop function if exists apply_kyc_result(uuid, text, text, text, text);
drop function if exists _apply_kyc(uuid, text, text, text, text);
create or replace function _apply_kyc(p_case uuid, p_result text, p_reference text, p_reason text, p_provider text, p_document uuid default null)
returns enrolment_cases language plpgsql security definer set search_path = public as $$
declare c enrolment_cases;
begin
  select * into c from enrolment_cases where id = p_case for update;
  if not found then perform _err('NOT_FOUND', 'Dossier d’enrôlement introuvable'); end if;
  if p_result not in ('APPROVED','REJECTED','REVIEW','RESUBMIT') then perform _err('INVALID_OUTCOME', 'Résultat KYC invalide'); end if;
  if c.status not in ('SUBMITTED','IN_REVIEW') or c.route <> 'KYC' then return c; end if;
  update enrolment_cases set kyc_result = p_result, kyc_reference = coalesce(p_reference, kyc_reference), kyc_provider = p_provider
   where id = p_case returning * into c;
  insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
  values (c.profile_id, c.id, null, 'KYC_RESULT', jsonb_strip_nulls(jsonb_build_object('result', p_result, 'provider', p_provider,
          'reference', p_reference, 'document_id', p_document)));
  if p_result = 'APPROVED' then c := _approve_enrolment(c.id, null, 'KYC');
  elsif p_result = 'REJECTED' then c := _reject_enrolment(c.id, null, coalesce(nullif(trim(p_reason), ''), 'Vérification d’identité refusée'), 'KYC');
  elsif p_result = 'RESUBMIT' then c := _request_document(c.id, p_document, null, coalesce(nullif(trim(p_reason), ''), 'Pièce illisible'), 'KYC');
  end if;
  return c;
end $$;

-- Adaptateur réel (fonction Edge, rôle service) : jamais appelable par un utilisateur. RESUBMIT exige p_document.
create or replace function apply_kyc_result(p_case uuid, p_result text, p_reference text, p_reason text default null,
                                            p_provider text default 'KYC', p_document uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return _enrolment_json(_apply_kyc(p_case, p_result, p_reference, p_reason, p_provider, p_document));
end $$;
revoke all on function apply_kyc_result(uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function apply_kyc_result(uuid, text, text, text, text, uuid) to service_role;
revoke all on function _apply_kyc(uuid, text, text, text, text, uuid), _request_document(uuid, uuid, uuid, text, text),
  _check_enrolment_file(uuid, jsonb), _check_enrolment_documents(text, jsonb) from public, anon, authenticated;

-- KYC simulé (mock_mode seulement) : issue du réglage dev_only kyc_simulated_result. RESUBMIT_BACK désigne le verso, ou la
-- page avec photo d’un passeport ; après une reprise, le simulateur accepte.
create or replace function _simulate_kyc(p_case uuid) returns enrolment_cases
language plpgsql security definer set search_path = public as $$
declare c enrolment_cases; v_result text; v_doc uuid; v_ref text := 'SIMKYC-' || replace(gen_random_uuid()::text, '-', '');
begin
  select * into c from enrolment_cases where id = p_case;
  if not _mock_mode() or c.route <> 'KYC' then return c; end if;
  v_result := coalesce((select value from app_config where key = 'kyc_simulated_result'), 'REVIEW');
  if v_result = 'RESUBMIT_BACK' then
    if exists (select 1 from enrolment_documents where case_id = p_case and replaces_id is not null) then
      return _apply_kyc(p_case, 'APPROVED', v_ref, null, 'SIMULATED');
    end if;
    select id into v_doc from enrolment_documents where case_id = p_case and status = 'SUBMITTED' and side in ('BACK','PHOTO_PAGE')
     order by side limit 1;
    if v_doc is null then
      select id into v_doc from enrolment_documents where case_id = p_case and status = 'SUBMITTED' order by uploaded_at limit 1;
    end if;
    return _apply_kyc(p_case, 'RESUBMIT', v_ref, 'Photo floue (simulation) : reprenez-la en pleine lumière, la pièce bien à plat.', 'SIMULATED', v_doc);
  end if;
  if v_result not in ('APPROVED','REJECTED','REVIEW') then v_result := 'REVIEW'; end if;
  return _apply_kyc(p_case, v_result, v_ref, case when v_result = 'REJECTED' then 'Refus simulé' end, 'SIMULATED');
end $$;
revoke all on function _simulate_kyc(uuid) from public, anon, authenticated;

-- ---------- 6. Dépôt et reprise ----------
drop function if exists submit_enrolment(text, jsonb, jsonb);
create or replace function submit_enrolment(p_level text, p_documents jsonb, p_data jsonb default '{}'::jsonb, p_consents jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; me profiles; c enrolment_cases; d jsonb; k jsonb;
begin
  perform _require_phone();   -- lot B (T5)
  v_uid := _require_user();
  select * into me from profiles where id = v_uid for update;
  if p_level not in ('N1','N2','N3') then perform _err('VALIDATION', 'Niveau demandé invalide'); end if;
  if _level_rank(p_level) <= _level_rank(me.enrolment_level) then perform _err('ALREADY_ENROLLED', 'Niveau déjà atteint'); end if;
  if p_level in ('N2','N3') and _level_rank(me.enrolment_level) < 1 then
    perform _err('ENROLMENT_REQUIRED', 'Le niveau N1 du représentant est requis d’abord', json_build_object('required', 'N1', 'current', me.enrolment_level)::text);
  end if;
  if exists (select 1 from enrolment_cases where profile_id = v_uid and status in ('SUBMITTED','IN_REVIEW','RESUBMIT_REQUESTED')) then
    perform _err('ENROLMENT_PENDING', 'Un dossier d’enrôlement est déjà en cours');
  end if;
  if jsonb_typeof(coalesce(p_documents, 'null')) <> 'array' or jsonb_array_length(p_documents) = 0 or jsonb_array_length(p_documents) > 10 then
    perform _err('VALIDATION', 'Pièces du dossier manquantes');
  end if;
  if jsonb_typeof(coalesce(p_data, '{}'::jsonb)) <> 'object' then perform _err('VALIDATION', 'Données du dossier invalides'); end if;
  for d in select * from jsonb_array_elements(p_documents) loop perform _check_enrolment_file(v_uid, d); end loop;
  perform _check_enrolment_documents(p_level, p_documents);
  -- Consentement : obligatoire pour la vérification automatique (N1, N2), dans une version publiée.
  if jsonb_typeof(coalesce(p_consents, '[]'::jsonb)) <> 'array' then perform _err('VALIDATION', 'Consentements invalides'); end if;
  if p_level in ('N1','N2') and not exists (
       select 1 from jsonb_array_elements(p_consents) x join consent_texts t
         on t.purpose = x->>'purpose' and t.version = x->>'version' and t.locale = coalesce(x->>'locale', 'fr')
        where x->>'purpose' = 'IDENTITY_VERIFICATION') then
    perform _err('CONSENT_REQUIRED', 'Consentement au traitement des pièces requis');
  end if;

  insert into enrolment_cases(profile_id, requested_level, route, data)
  values (v_uid, p_level, case when p_level = 'N3' then 'MANUAL' else 'KYC' end, coalesce(p_data, '{}'::jsonb)) returning * into c;
  begin
    insert into enrolment_documents(case_id, profile_id, kind, document_type, side, storage_path, content_hash, mime_type, size_bytes)
    select c.id, v_uid, x->>'kind', nullif(x->>'documentType', ''), nullif(x->>'side', ''), x->>'path', lower(x->>'contentHash'),
           nullif(x->>'mimeType', ''), case when (x->>'sizeBytes') ~ '^[0-9]+$' then (x->>'sizeBytes')::int end
      from jsonb_array_elements(p_documents) x;
  exception when check_violation then perform _err('VALIDATION', 'Type ou face de pièce inconnu');
            when unique_violation then perform _err('VALIDATION', 'Pièce déjà déposée');
  end;
  for k in select * from jsonb_array_elements(p_consents) loop
    begin
      insert into consents(profile_id, purpose, text_version, locale, case_id)
      values (v_uid, k->>'purpose', k->>'version', coalesce(k->>'locale', 'fr'), c.id);
    exception when foreign_key_violation then perform _err('CONSENT_REQUIRED', 'Version de consentement inconnue');
    end;
    insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
    values (v_uid, c.id, v_uid, 'CONSENT_RECORDED', jsonb_build_object('purpose', k->>'purpose', 'version', k->>'version', 'locale', coalesce(k->>'locale', 'fr')));
  end loop;
  insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
  values (v_uid, c.id, v_uid, 'CASE_SUBMITTED', jsonb_build_object('level', p_level, 'route', c.route, 'documents', jsonb_array_length(p_documents)));
  c := _simulate_kyc(c.id);
  return _enrolment_json(c);
end $$;
revoke all on function submit_enrolment(text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function submit_enrolment(text, jsonb, jsonb, jsonb) to authenticated;

-- Reprise d’une pièce à reprendre (titulaire) : nouvelle pièce, l’ancienne remplacée (SUPERSEDED) ; les pièces acceptées
-- restent. Quand plus aucune pièce n’est à reprendre, le dossier repart : vérification automatique (KYC) ou revue.
create or replace function resubmit_enrolment_document(p_document uuid, p_file jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; d enrolment_documents; c enrolment_cases; v_new uuid;
begin
  perform _require_phone();   -- lot B (T5)
  v_uid := _require_user();
  select * into d from enrolment_documents where id = p_document and profile_id = v_uid for update;
  if not found then perform _err('NOT_FOUND', 'Pièce introuvable'); end if;
  select * into c from enrolment_cases where id = d.case_id for update;
  if d.status <> 'RESUBMIT' or c.status <> 'RESUBMIT_REQUESTED' then
    perform _err('DOCUMENT_NOT_RESUBMITTABLE', 'Cette pièce n’est pas à reprendre');
  end if;
  if jsonb_typeof(coalesce(p_file, 'null')) <> 'object' then perform _err('VALIDATION', 'Pièce manquante'); end if;
  perform _check_enrolment_file(v_uid, p_file);
  begin
    insert into enrolment_documents(case_id, profile_id, kind, document_type, side, storage_path, content_hash, mime_type, size_bytes, replaces_id)
    values (c.id, v_uid, d.kind, d.document_type, d.side, p_file->>'path', lower(p_file->>'contentHash'), nullif(p_file->>'mimeType', ''),
            case when (p_file->>'sizeBytes') ~ '^[0-9]+$' then (p_file->>'sizeBytes')::int end, d.id)
    returning id into v_new;
  exception when unique_violation then perform _err('VALIDATION', 'Pièce déjà déposée');
  end;
  update enrolment_documents set status = 'SUPERSEDED' where id = d.id;
  insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
  values (v_uid, c.id, v_uid, 'DOCUMENT_REPLACED', jsonb_build_object('old_document_id', d.id, 'new_document_id', v_new, 'kind', d.kind, 'side', d.side));
  if not exists (select 1 from enrolment_documents where case_id = c.id and status = 'RESUBMIT') then
    update enrolment_cases set status = case when route = 'KYC' and reviewer_id is null then 'SUBMITTED' else 'IN_REVIEW' end,
           kyc_result = case when route = 'KYC' and reviewer_id is null then null else kyc_result end
     where id = c.id returning * into c;
    insert into enrolment_events(profile_id, case_id, actor_id, event) values (v_uid, c.id, v_uid, 'CASE_RESUBMITTED');
    if c.status = 'SUBMITTED' then c := _simulate_kyc(c.id); end if;
  end if;
  return my_enrolment();
end $$;
revoke all on function resubmit_enrolment_document(uuid, jsonb) from public, anon;
grant execute on function resubmit_enrolment_document(uuid, jsonb) to authenticated;

-- Titulaire : niveau, dernier dossier et ses pièces (type, face, statut, motif ; jamais le chemin de stockage).
create or replace function my_enrolment() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid; c enrolment_cases;
begin
  v_uid := _require_user();
  select * into c from enrolment_cases where profile_id = v_uid order by submitted_at desc limit 1;
  return jsonb_strip_nulls(jsonb_build_object('level', (select enrolment_level from profiles where id = v_uid),
    'case', case when c.id is not null then _enrolment_json(c) || jsonb_build_object('documents', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', d.id, 'kind', d.kind, 'documentType', d.document_type, 'side', d.side,
                                                            'status', d.status, 'reason', d.review_reason)) order by d.uploaded_at)
        from enrolment_documents d where d.case_id = c.id and d.status <> 'SUPERSEDED'), '[]'::jsonb)) end));
end $$;

-- ---------- 7. Alertes d’enrôlement (dans l’application) ----------
create or replace function _notify_enrolment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_type text; v_doc enrolment_documents;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  v_type := case new.status when 'SUBMITTED' then 'ENROLMENT_SUBMITTED' when 'IN_REVIEW' then 'ENROLMENT_IN_REVIEW'
                            when 'RESUBMIT_REQUESTED' then 'ENROLMENT_RESUBMIT' when 'APPROVED' then 'ENROLMENT_APPROVED'
                            when 'REJECTED' then 'ENROLMENT_REJECTED' end;
  if new.status = 'RESUBMIT_REQUESTED' then
    select * into v_doc from enrolment_documents where case_id = new.id and status = 'RESUBMIT' order by reviewed_at desc limit 1;
  end if;
  insert into notifications(user_id, tx_id, event, payload)
  values (new.profile_id, null, v_type, jsonb_strip_nulls(jsonb_build_object('type', v_type, 'caseId', new.id, 'level', new.requested_level,
          'reason', case when new.status = 'REJECTED' then new.rejection_reason when new.status = 'RESUBMIT_REQUESTED' then v_doc.review_reason end,
          'documentKind', v_doc.kind, 'side', v_doc.side)));
  return new;
end $$;
revoke all on function _notify_enrolment() from public, anon, authenticated;
drop trigger if exists notify_enrolment_trg on enrolment_cases;
create trigger notify_enrolment_trg after insert or update of status on enrolment_cases for each row execute function _notify_enrolment();
