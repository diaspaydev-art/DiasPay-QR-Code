-- Lot F (T2) : témoins (parcours 10 ; critères W-01 à W-07 du livrable 13 ; décisions A à G du lot F).
--
-- 1. witnesses : un témoin désigné par le PAYEUR pour une demande (tranche), par son numéro (compte existant ou invité,
--    rattaché à l’inscription par _attach_phone, comme le payeur invité). Plusieurs témoins par demande. Jamais le
--    demandeur, un payeur ou le prestataire de l’opération (WITNESS_NOT_ALLOWED). Statuts du modèle cible v2 : INVITED,
--    ACCEPTED, DECLINED, puis la déclaration : CONFIRMED (« Je confirme »), PARTIAL (« Je confirme en partie »), ANOMALY
--    (« Je signale une anomalie »), REFUSED (« Je ne peux pas confirmer »). « Bloquant » (K2) : attendre sa déclaration
--    avant de pouvoir payer. Sollicitation par le demandeur : reportée (décision G ; W-01 « En partie »).
-- 2. Le payeur peut retirer le témoin ou ne plus attendre sa déclaration tant qu’aucune déclaration n’est arrivée
--    (décision C). Aucun délai de réponse : paramètre ouvert, sans valeur.
-- 3. Le témoin accepte (identité vérifiée N1 au moins dès l’acceptation, décision E) avec un consentement explicite
--    WITNESS_DECLARATION (version temoin-2026-11-22, à valider par le conseil juridique) : il déclare n’avoir aucun lien
--    d’intérêt, ou déclare son lien (texte facultatif ; décision B, deux cases exclusives de P6), et reconnaît que sa
--    déclaration n’est pas une certification. Ou il décline.
-- 4. Déclaration immuable : nature, texte obligatoire (3 à 2000 caractères), pièces facultatives (3 au plus) avec empreinte
--    SHA-256 obligatoire (type WITNESS_EVIDENCE, chemin <opération>/WITNESS/<témoin>/…, immuables).
-- 5. accept_and_pay refuse WITNESS_PENDING tant qu’un témoin bloquant n’a ni déclaré ni décliné (start_payment y passe).
-- 6. Lecture du témoin (W-07) : witness_request_view, seulement sa demande : le payeur qui l’invite (nom, identité
--    vérifiée), le type de besoin, le montant, l’établissement, ce qu’il doit confirmer et, après acceptation, les pièces
--    NON sensibles de la demande (jamais le module Santé, décision A). Chaque ouverture d’une pièce passe par
--    get_document_access et est journalisée avec l’acteur « témoin ». Ni numéro, ni TrustToken, ni messages, ni chronologie,
--    ni autre témoin.
-- 7. Seul le payeur lit la déclaration (payer_request_view → witnesses) ; le demandeur ne voit que les événements de sa
--    chronologie (décision F). Les pièces du témoin sont écartées des lectures du demandeur et de la règle docs_read.

-- ---------- 1. Consentement du témoin ----------
alter table consent_texts drop constraint if exists consent_texts_purpose_check;
alter table consent_texts add constraint consent_texts_purpose_check check (purpose in ('IDENTITY_VERIFICATION','WITNESS_DECLARATION'));
insert into consent_texts(purpose, version, locale, body) values
 ('WITNESS_DECLARATION', 'temoin-2026-11-22', 'fr',
  'Je comprends que ma déclaration n’est pas une certification officielle. Elle est conservée par DiasPay et transmise au payeur qui m’a désigné.'),
 ('WITNESS_DECLARATION', 'temoin-2026-11-22', 'en',
  'I understand that my statement is not an official certification. DiasPay keeps it and shares it with the payer who named me.')
on conflict do nothing;

-- ---------- 2. Table des témoins ----------
create table if not exists witnesses (
  id            uuid primary key default gen_random_uuid(),
  tx_id         uuid not null references transactions(id) on delete cascade,
  tranche_id    uuid not null references tranches(id) on delete cascade,
  designated_by uuid not null references profiles(id),
  user_id       uuid references profiles(id),
  invited_phone text not null,
  subject       text not null check (length(trim(subject)) between 3 and 2000),
  blocking      boolean not null default false,
  status        text not null default 'INVITED'
                check (status in ('INVITED','ACCEPTED','DECLINED','CONFIRMED','PARTIAL','ANOMALY','REFUSED')),
  has_link      boolean,
  link_detail   text check (link_detail is null or length(link_detail) <= 2000),
  consent_id    uuid references consents(id),
  responded_at  timestamptz,
  statement     text check (statement is null or length(trim(statement)) between 3 and 2000),
  declared_at   timestamptz,
  removed_at    timestamptz,
  created_at    timestamptz not null default now(),
  check (status <> 'ACCEPTED' or (consent_id is not null and has_link is not null and responded_at is not null)),
  check (status not in ('CONFIRMED','PARTIAL','ANOMALY','REFUSED') or (statement is not null and declared_at is not null and consent_id is not null)),
  check (has_link is distinct from false or link_detail is null)
);
comment on table witnesses is 'Témoins d’une demande (lot F) : désignés par le payeur, déclaration immuable, jamais une certification.';
create index if not exists witnesses_tranche on witnesses(tranche_id);
create index if not exists witnesses_user on witnesses(user_id);
alter table witnesses enable row level security;
-- Aucune lecture ni écriture directe : tout passe par les fonctions ci-dessous.
revoke all on witnesses from anon, authenticated;

alter table documents add column if not exists witness_id uuid references witnesses(id);
alter table documents drop constraint if exists documents_witness_kind;
alter table documents add constraint documents_witness_kind check ((kind = 'WITNESS_EVIDENCE') = (witness_id is not null));

-- Déclaration immuable ; aucune suppression (sauf effacement de l’opération en cascade et remise à zéro de démonstration).
create or replace function _witnesses_immutable() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from transactions where id = old.tx_id) then return old; end if;
    if coalesce(current_setting('app.demo_reset', true), 'off') = 'on' and _mock_mode() then return old; end if;
    perform _err('WITNESS_CLOSED', 'Un témoin ne se supprime pas');
  end if;
  if (new.id, new.tx_id, new.tranche_id, new.designated_by, new.subject, new.created_at)
     is distinct from (old.id, old.tx_id, old.tranche_id, old.designated_by, old.subject, old.created_at) then
    perform _err('WITNESS_CLOSED', 'La désignation d’un témoin ne se modifie pas');
  end if;
  if old.declared_at is not null or old.status = 'DECLINED' or old.removed_at is not null then
    if (new.status, new.statement, new.declared_at, new.has_link, new.link_detail, new.consent_id, new.responded_at, new.blocking, new.removed_at, new.user_id)
       is distinct from (old.status, old.statement, old.declared_at, old.has_link, old.link_detail, old.consent_id, old.responded_at, old.blocking, old.removed_at, old.user_id) then
      perform _err('WITNESS_CLOSED', 'Témoin retiré, ayant décliné ou ayant déclaré : plus rien ne change');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists witnesses_immutable_trg on witnesses;
create trigger witnesses_immutable_trg before update or delete on witnesses for each row execute function _witnesses_immutable();

-- ---------- 3. Aides ----------
-- Témoin actif de l’opération pour l’utilisateur courant (a accepté, non retiré) : lecture des pièces de la demande.
create or replace function _witness_can_read(p_tx uuid, p_tranche uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from witnesses w where w.tx_id = p_tx and (p_tranche is null or w.tranche_id = p_tranche)
                   and w.user_id = auth.uid() and w.removed_at is null and w.status not in ('INVITED','DECLINED'))
$$;
-- Le numéro (ou le compte) appartient-il déjà à l’opération : demandeur ou initiateur, payeur, prestataire ?
create or replace function _witness_in_operation(p_tx uuid, p_phone text, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from transactions t where t.id = p_tx and (t.created_by = p_user or t.initiator_id = p_user
                   or _norm_phone((select phone from profiles where id = coalesce(t.initiator_id, t.created_by))) = _norm_phone(p_phone)))
      or exists (select 1 from transaction_parties p left join profiles pr on pr.id = p.user_id
                  where p.tx_id = p_tx and (p.user_id = p_user or _norm_phone(p.invited_phone) = _norm_phone(p_phone)
                                            or _norm_phone(pr.phone) = _norm_phone(p_phone)))
      or exists (select 1 from transactions t join providers pv on pv.id = t.provider_id left join profiles pr on pr.id = pv.user_id
                  where t.id = p_tx and (pv.user_id = p_user or _norm_phone(pv.phone) = _norm_phone(p_phone) or _norm_phone(pr.phone) = _norm_phone(p_phone)))
$$;
-- Témoin bloquant sans réponse (ni déclaration, ni refus) sur cette demande.
create or replace function _witness_pending(p_tranche uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from witnesses where tranche_id = p_tranche and blocking and removed_at is null and status in ('INVITED','ACCEPTED')
$$;
-- Le témoin courant et sa demande, verrouillés ; WITNESS_NOT_FOUND pour tout autre utilisateur.
create or replace function _my_witness(p_witness uuid) returns witnesses
language plpgsql security definer set search_path = public as $$
declare w witnesses;
begin
  perform _require_user();
  select * into w from witnesses where id = p_witness and user_id = auth.uid() and removed_at is null for update;
  if not found then perform _err('WITNESS_NOT_FOUND', 'Invitation introuvable'); end if;
  return w;
end $$;
-- La demande attend-elle encore une déclaration (demande ouverte, opération active) ?
create or replace function _witness_open(w witnesses) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tranches tr join transactions t on t.id = tr.tx_id
                  where tr.id = w.tranche_id and tr.status in ('SUBMITTED','INFO_REQUESTED') and t.status = 'ACTIVE')
$$;
create or replace function _iso(p timestamptz) returns text language sql immutable as $$
  select to_char(p at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;
-- Notification d’un événement de témoin : au témoin (invitation) ou aux payeurs (réponse, déclaration).
create or replace function _witness_notify(w witnesses, p_type text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_type = 'WITNESS_INVITED' then
    if w.user_id is not null then
      insert into notifications(user_id, tx_id, event, payload)
      values (w.user_id, w.tx_id, p_type, jsonb_build_object('type', p_type, 'witnessId', w.id));
    end if;
  else
    insert into notifications(user_id, tx_id, event, payload)
    select distinct p.user_id, w.tx_id, p_type, jsonb_build_object('type', p_type, 'txId', w.tx_id, 'trancheId', w.tranche_id, 'witnessId', w.id)
      from transaction_parties p where p.tx_id = w.tx_id and p.role = 'PAYER' and p.user_id is not null;
  end if;
end $$;

-- ---------- 4. Rattachement d’un témoin invité à l’inscription de son numéro ----------
create or replace function _attach_phone(p_uid uuid, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare w witnesses;
begin
  if _norm_phone(p_phone) is null then return; end if;
  update transaction_parties set user_id = p_uid
   where user_id is null and _norm_phone(invited_phone) = _norm_phone(p_phone);
  update providers set user_id = p_uid where user_id is null and _norm_phone(phone) = _norm_phone(p_phone);
  -- Lot F : invitations de témoin encore ouvertes (ni retirées, ni closes).
  for w in update witnesses set user_id = p_uid
            where user_id is null and removed_at is null and status = 'INVITED' and _norm_phone(invited_phone) = _norm_phone(p_phone)
            returning * loop
    perform _witness_notify(w, 'WITNESS_INVITED');
  end loop;
end $$;

-- ---------- 5. Payeur : désigner, retirer, ne plus attendre ----------
create or replace function designate_witness(p_tranche uuid, p_phone text, p_subject text, p_blocking boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tr tranches; v_user uuid; v_phone text; v_subject text; w witnesses;
begin
  perform _require_phone();
  tr := _request_tranche(p_tranche);
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  if tr.status not in ('SUBMITTED','INFO_REQUESTED') then
    perform _err('NOT_PAYABLE', 'Cette demande n’est plus à payer', json_build_object('status', tr.status)::text);
  end if;
  if not _valid_phone(p_phone) then perform _err('PHONE_INVALID', 'Numéro du témoin invalide'); end if;
  v_subject := _check_message(p_subject);
  v_phone := '+' || _norm_phone(p_phone);
  v_user := _user_by_phone(p_phone);
  if _witness_in_operation(tr.tx_id, v_phone, v_user) then
    perform _err('WITNESS_NOT_ALLOWED', 'Le demandeur, un payeur ou le prestataire ne peut pas être témoin');
  end if;
  if exists (select 1 from witnesses where tranche_id = tr.id and removed_at is null and status <> 'DECLINED'
               and (_norm_phone(invited_phone) = _norm_phone(v_phone) or (v_user is not null and user_id = v_user))) then
    perform _err('WITNESS_DUPLICATE', 'Cette personne est déjà témoin de cette demande');
  end if;
  insert into witnesses(tx_id, tranche_id, designated_by, user_id, invited_phone, subject, blocking)
  values (tr.tx_id, tr.id, auth.uid(), v_user, v_phone, v_subject, coalesce(p_blocking, false)) returning * into w;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (tr.tx_id, tr.id, auth.uid(), 'WITNESS_INVITED', jsonb_build_object('witness_id', w.id, 'blocking', w.blocking, 'invited', v_user is null));
  perform _witness_notify(w, 'WITNESS_INVITED');
  return _witness_payer_json(w);
end $$;

-- Retirer (p_action = 'REMOVE') ou ne plus attendre (p_action = 'STOP_WAITING') : tant qu’aucune déclaration n’est arrivée.
create or replace function update_witness(p_witness uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w witnesses;
begin
  perform _require_user();
  select * into w from witnesses where id = p_witness for update;
  if not found or not has_role(w.tx_id, 'PAYER') then perform _err('WITNESS_NOT_FOUND', 'Témoin introuvable'); end if;
  if w.removed_at is not null or w.status not in ('INVITED','ACCEPTED') then
    perform _err('WITNESS_CLOSED', 'Le témoin a déjà répondu ou a été retiré');
  end if;
  if p_action = 'REMOVE' then
    update witnesses set removed_at = now() where id = w.id returning * into w;
    insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
    values (w.tx_id, w.tranche_id, auth.uid(), 'WITNESS_REMOVED', jsonb_build_object('witness_id', w.id));
  elsif p_action = 'STOP_WAITING' then
    if not w.blocking then return _witness_payer_json(w); end if;
    update witnesses set blocking = false where id = w.id returning * into w;
    insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
    values (w.tx_id, w.tranche_id, auth.uid(), 'WITNESS_WAIVED', jsonb_build_object('witness_id', w.id));
  else
    perform _err('VALIDATION', 'Action inconnue');
  end if;
  return _witness_payer_json(w);
end $$;

-- ---------- 6. Témoin : invitations, lecture, réponse, déclaration ----------
create or replace function _witness_documents(p_witness uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', coalesce(d.file_name, regexp_replace(d.storage_path, '^.*/', '')),
           'mimeType', d.mime_type, 'contentHash', d.content_hash, 'uploadedAt', _iso(d.created_at)) order by d.created_at, d.id), '[]'::jsonb)
    from documents d where d.witness_id = p_witness and d.deleted_at is null
$$;

-- Vue d’un témoin pour le payeur (seul lecteur de la déclaration ; décision F).
create or replace function _witness_payer_json(w witnesses) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', w.id, 'trancheId', w.tranche_id, 'status', w.status, 'blocking', w.blocking, 'subject', w.subject,
    'name', nullif(trim(p.full_name), ''), 'level', p.enrolment_level,
    -- Le numéro que le payeur a saisi, tant qu’il n’a pas de compte (rien d’autre à montrer).
    'invitedPhone', case when w.user_id is null then w.invited_phone end,
    'hasLink', w.has_link, 'linkDetail', nullif(trim(w.link_detail), ''),
    'statement', w.statement, 'removed', w.removed_at is not null,
    'invitedAt', _iso(w.created_at), 'respondedAt', _iso(w.responded_at), 'declaredAt', _iso(w.declared_at),
    'documents', case when w.declared_at is not null then _witness_documents(w.id) end))
  from (select 1) one left join profiles p on p.id = w.user_id
$$;

-- Ce que le témoin voit (W-07) : sa demande, rien d’autre.
create or replace function _witness_json(w witnesses) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', w.id, 'txId', w.tx_id, 'status', w.status, 'subject', w.subject, 'blocking', w.blocking,
    'open', _witness_open(w),
    'invitedAt', _iso(w.created_at), 'respondedAt', _iso(w.responded_at), 'declaredAt', _iso(w.declared_at),
    'payer', (select jsonb_strip_nulls(jsonb_build_object('name', nullif(trim(p.full_name), ''), 'level', p.enrolment_level))
                from profiles p where p.id = w.designated_by),
    'request', (select jsonb_strip_nulls(jsonb_build_object('vertical', t.vertical, 'purpose', t.purpose, 'amountMinor', tr.amount_minor,
                  'currency', t.currency, 'label', tr.label,
                  'requesterName', (select nullif(trim(p.full_name), '') from profiles p where p.id = coalesce(t.initiator_id, t.created_by)),
                  'providerName', coalesce(nullif(trim(t.provider_name), ''), (select pv.name from providers pv where pv.id = t.provider_id)),
                  'beneficiaryName', case when m.beneficiary_mode = 'NAME' then nullif(trim(t.beneficiary_name), '') end))
                  from tranches tr join transactions t on t.id = tr.tx_id left join request_modules m on m.code = t.vertical
                 where tr.id = w.tranche_id),
    'hasLink', w.has_link, 'linkDetail', nullif(trim(w.link_detail), ''), 'statement', w.statement,
    -- Pièces de la demande, après acceptation : non sensibles seulement, jamais le module Santé (décision A).
    'documents', case when w.status not in ('INVITED','DECLINED') then (
        select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind,
                 'name', coalesce(d.file_name, regexp_replace(d.storage_path, '^.*/', '')), 'mimeType', d.mime_type) order by d.created_at, d.id), '[]'::jsonb)
          from documents d join transactions t on t.id = d.tx_id
         where d.tx_id = w.tx_id and d.deleted_at is null and d.witness_id is null
           and (d.tranche_id is null or d.tranche_id = w.tranche_id) and t.vertical <> 'HEALTH' and not _doc_sensitive(d)) end,
    'myDocuments', case when w.declared_at is not null then _witness_documents(w.id) end))
$$;

create or replace function witness_invitations() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_user();
  return (select coalesce(jsonb_agg(_witness_json(w) order by w.created_at desc, w.id), '[]'::jsonb)
            from witnesses w where w.user_id = auth.uid() and w.removed_at is null);
end $$;

create or replace function witness_request_view(p_witness uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w witnesses;
begin
  perform _require_user();
  select * into w from witnesses where id = p_witness and user_id = auth.uid() and removed_at is null;
  if not found then perform _err('WITNESS_NOT_FOUND', 'Invitation introuvable'); end if;
  return _witness_json(w);
end $$;

-- Accepter : identité vérifiée (N1 au moins), aucun lien OU lien déclaré (texte facultatif), « pas une certification »,
-- consentement WITNESS_DECLARATION enregistré (objet, version, langue, date).
create or replace function accept_witness(p_witness uuid, p_has_link boolean, p_link_detail text, p_not_certification boolean,
                                          p_consent_version text, p_locale text default 'fr') returns jsonb
language plpgsql security definer set search_path = public as $$
declare w witnesses; me profiles; c consents; v_detail text := nullif(trim(coalesce(p_link_detail, '')), '');
begin
  perform _require_phone();
  w := _my_witness(p_witness);
  if w.status <> 'INVITED' then perform _err('WITNESS_CLOSED', 'Vous avez déjà répondu à cette invitation'); end if;
  if not _witness_open(w) then perform _err('WITNESS_CLOSED', 'Cette demande n’attend plus de déclaration'); end if;
  select * into me from profiles where id = auth.uid();
  if _level_rank(coalesce(me.enrolment_level, 'N0')) < _level_rank('N1') then
    perform _err('ENROLMENT_REQUIRED', 'Identité vérifiée requise pour être témoin',
                 json_build_object('required', 'N1', 'current', coalesce(me.enrolment_level, 'N0'))::text);
  end if;
  if p_has_link is null then perform _err('VALIDATION', 'Déclarez l’absence de lien ou votre lien'); end if;
  if not p_has_link and v_detail is not null then perform _err('VALIDATION', 'Aucun lien déclaré : pas de précision'); end if;
  if v_detail is not null and length(v_detail) > 2000 then perform _err('VALIDATION', 'Précision trop longue'); end if;
  if not coalesce(p_not_certification, false) then perform _err('CONSENT_REQUIRED', 'Reconnaissez que la déclaration n’est pas une certification'); end if;
  begin
    insert into consents(profile_id, purpose, text_version, locale) values (auth.uid(), 'WITNESS_DECLARATION', p_consent_version, coalesce(p_locale, 'fr'))
    returning * into c;
  exception when foreign_key_violation or not_null_violation then perform _err('CONSENT_REQUIRED', 'Version de consentement inconnue');
  end;
  update witnesses set status = 'ACCEPTED', has_link = p_has_link, link_detail = case when p_has_link then v_detail end,
         consent_id = c.id, responded_at = now()
   where id = w.id returning * into w;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (w.tx_id, w.tranche_id, auth.uid(), 'WITNESS_ACCEPTED', jsonb_build_object('witness_id', w.id, 'has_link', w.has_link,
          'consent_id', c.id, 'consent_version', c.text_version));
  perform _witness_notify(w, 'WITNESS_ACCEPTED');
  return _witness_json(w);
end $$;

create or replace function decline_witness(p_witness uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w witnesses;
begin
  w := _my_witness(p_witness);
  if w.status <> 'INVITED' then perform _err('WITNESS_CLOSED', 'Vous avez déjà répondu à cette invitation'); end if;
  update witnesses set status = 'DECLINED', responded_at = now() where id = w.id returning * into w;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (w.tx_id, w.tranche_id, auth.uid(), 'WITNESS_DECLINED', jsonb_build_object('witness_id', w.id));
  perform _witness_notify(w, 'WITNESS_DECLINED');
  return _witness_json(w);
end $$;

-- Déclaration (une seule, immuable). p_files : [{path, name, mimeType, sizeBytes, contentHash}], 3 au plus, empreinte obligatoire.
create or replace function submit_witness_statement(p_witness uuid, p_outcome text, p_statement text, p_files jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w witnesses; v_text text; f jsonb; v_hash text; d documents; v_reuse int; v_n int := 0;
begin
  perform _require_phone();
  w := _my_witness(p_witness);
  if w.status <> 'ACCEPTED' then
    perform _err('WITNESS_CLOSED', case when w.status = 'INVITED' then 'Acceptez d’abord l’invitation' else 'Déclaration déjà envoyée' end);
  end if;
  if not _witness_open(w) then perform _err('WITNESS_CLOSED', 'Cette demande n’attend plus de déclaration'); end if;
  if coalesce(p_outcome, '') not in ('CONFIRMED','PARTIAL','ANOMALY','REFUSED') then perform _err('VALIDATION', 'Nature de la déclaration inconnue'); end if;
  v_text := _check_message(p_statement);
  if p_files is null then p_files := '[]'::jsonb; end if;
  if jsonb_typeof(p_files) <> 'array' then perform _err('VALIDATION', 'Pièces invalides'); end if;
  if jsonb_array_length(p_files) > 3 then perform _err('TOO_MANY_FILES', 'Au plus 3 pièces par déclaration'); end if;
  for f in select * from jsonb_array_elements(p_files) loop
    v_hash := _norm_hash(f->>'contentHash');
    if nullif(trim(coalesce(f->>'contentHash', '')), '') is null then perform _err('HASH_REQUIRED', 'Empreinte de la pièce obligatoire'); end if;
    if v_hash is null or v_hash !~ '^[0-9a-f]{64}$' then perform _err('HASH_INVALID', 'Empreinte invalide (SHA-256 hexadécimal attendu)'); end if;
    if coalesce(f->>'mimeType', '') not in ('image/jpeg','image/png','application/pdf') then perform _err('FILE_TYPE', 'Format accepté : JPEG, PNG ou PDF'); end if;
    if coalesce(f->>'sizeBytes', '') !~ '^[0-9]{1,9}$' or (f->>'sizeBytes')::int <= 0 or (f->>'sizeBytes')::int > 10 * 1024 * 1024 then
      perform _err('FILE_TOO_LARGE', 'Fichier vide ou de plus de 10 Mo');
    end if;
    if coalesce(f->>'path', '') !~ ('^' || w.tx_id::text || '/WITNESS/' || w.id::text || '/[A-Za-z0-9._-]{1,120}$') then
      perform _err('VALIDATION', 'Chemin de pièce invalide');
    end if;
    insert into documents(tx_id, tranche_id, witness_id, kind, storage_path, mime_type, size_bytes, uploaded_by, file_name, content_hash, hash_algo)
    values (w.tx_id, w.tranche_id, w.id, 'WITNESS_EVIDENCE', f->>'path', f->>'mimeType', (f->>'sizeBytes')::int, auth.uid(),
            nullif(trim(coalesce(f->>'name', '')), ''), v_hash, 'SHA-256') returning * into d;
    v_reuse := cardinality(_hash_reuse(v_hash, w.tx_id));
    v_n := v_n + 1;
    -- Journal de l’ajout (hors chronologie des parties : la déclaration ne se lit que chez le payeur).
    insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
    values (w.tx_id, w.tranche_id, auth.uid(), 'WITNESS_DOCUMENT_ADDED', jsonb_build_object('witness_id', w.id, 'document_id', d.id, 'reuse_count', v_reuse));
  end loop;
  update witnesses set status = p_outcome, statement = v_text, declared_at = now() where id = w.id returning * into w;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (w.tx_id, w.tranche_id, auth.uid(), 'WITNESS_DECLARED', jsonb_build_object('witness_id', w.id, 'outcome', w.status, 'documents', v_n));
  perform _witness_notify(w, 'WITNESS_DECLARED');
  return _witness_json(w);
end $$;

-- ---------- 7. Pièces : immuables, lues par le payeur et le témoin seulement ----------
create or replace function _documents_immutable() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_status tx_status; v_tr tranche_status;
begin
  if tg_op = 'UPDATE' and (new.content_hash is distinct from old.content_hash or new.hash_algo is distinct from old.hash_algo) then
    perform _err('HASH_IMMUTABLE', 'L’empreinte d’une pièce ne se modifie pas');
  end if;
  if tg_op = 'DELETE' and coalesce(current_setting('app.demo_reset', true), 'off') = 'on' and _mock_mode() then return old; end if;
  select status into v_status from transactions where id = old.tx_id;
  if not found then return case when tg_op = 'DELETE' then old else new end; end if;
  -- Lot F : une pièce de témoin ne se modifie ni ne se supprime jamais.
  if old.kind = 'WITNESS_EVIDENCE' then perform _err('DOCUMENT_LOCKED', 'Pièce d’un témoin : ni modification ni suppression'); end if;
  if v_status = 'DRAFT' then return case when tg_op = 'DELETE' then old else new end; end if;
  if old.tranche_id is not null then
    select status into v_tr from tranches where id = old.tranche_id;
    if v_tr = 'INFO_REQUESTED' then return case when tg_op = 'DELETE' then old else new end; end if;
  end if;
  perform _err('DOCUMENT_LOCKED', 'Pièce d’une demande soumise : ni modification ni suppression');
  return null;
end $$;

-- Lecture directe des lignes : une pièce de témoin n’est visible que des payeurs (et du personnel).
drop policy if exists docs_read on documents;
create policy docs_read on documents for select
  using ((is_party(tx_id) and (witness_id is null or has_role(tx_id, 'PAYER'))) or is_validator());

create or replace function get_document_access(p_document uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare d documents; t transactions; v_role text; v_witness boolean := false;
begin
  perform _require_user();
  select * into d from documents where id = p_document and deleted_at is null;
  if not found then perform _err('NOT_FOUND', 'Pièce introuvable'); end if;
  select * into t from transactions where id = d.tx_id;
  if d.witness_id is not null then
    -- Pièce d’un témoin : les payeurs, le témoin qui l’a jointe, le personnel. Jamais le demandeur ni le prestataire.
    v_witness := exists (select 1 from witnesses w where w.id = d.witness_id and w.user_id = auth.uid());
    if not (has_role(t.id, 'PAYER') or v_witness or is_validator()) then perform _err('NOT_FOUND', 'Pièce introuvable'); end if;
  elsif not (t.created_by = auth.uid() or is_party(t.id) or is_validator()) then
    -- Témoin de la demande (décision A) : après acceptation, pièce non sensible, jamais le module Santé.
    if t.vertical <> 'HEALTH' and not _doc_sensitive(d) and _witness_can_read(t.id, d.tranche_id) then v_witness := true;
    else perform _err('NOT_FOUND', 'Pièce introuvable'); end if;
  end if;
  if not (t.status = 'DRAFT' and t.created_by = auth.uid() and not has_audit(t.id)) then
    v_role := case when v_witness then 'WITNESS' else
              coalesce((select p.role::text from transaction_parties p where p.tx_id = t.id and p.user_id = auth.uid()
                        order by case p.role when 'PAYER' then 1 when 'REQUESTER' then 2 else 3 end limit 1),
                       case when is_validator() then 'STAFF' else 'CREATOR' end) end;
    insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
    values (d.tx_id, d.tranche_id, auth.uid(), 'DOCUMENT_VIEWED',
            _doc_view_payload(d) || jsonb_build_object('role', v_role, 'via', 'get_document_access'));
  end if;
  return jsonb_build_object('id', d.id, 'path', d.storage_path, 'name', coalesce(d.file_name, regexp_replace(d.storage_path, '^.*/', '')),
                            'mimeType', d.mime_type, 'contentHash', d.content_hash);
end $$;

-- Stockage : le témoin lit un fichier qu’il vient d’ouvrir par get_document_access (consultation journalisée) ; il dépose
-- les fichiers de sa déclaration sous <opération>/WITNESS/<témoin>/ tant qu’il a accepté sans avoir déclaré. Règle de lecture
-- aux mêmes conditions que l’insertion (le stockage crée l’objet par INSERT … RETURNING ; leçon de 0052).
create or replace function _witness_upload_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from witnesses w where w.tx_id = _storage_tx(p_name) and w.id::text = (storage.foldername(p_name))[3]
                   and w.user_id = auth.uid() and w.removed_at is null and w.status = 'ACCEPTED' and _witness_open(w))
$$;
create or replace function _witness_of_storage(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from witnesses w where w.tx_id = _storage_tx(p_name) and w.user_id = auth.uid() and w.removed_at is null)
$$;
drop policy if exists dossiers_read_witness on storage.objects;
create policy dossiers_read_witness on storage.objects for select to authenticated using (
  bucket_id = 'dossiers' and _recently_opened(name) and _witness_of_storage(name));
drop policy if exists dossiers_insert_witness on storage.objects;
create policy dossiers_insert_witness on storage.objects for insert to authenticated with check (
  bucket_id = 'dossiers' and (storage.foldername(name))[2] = 'WITNESS' and _witness_upload_ok(name));
drop policy if exists dossiers_read_witness_upload on storage.objects;
create policy dossiers_read_witness_upload on storage.objects for select to authenticated using (
  bucket_id = 'dossiers' and (storage.foldername(name))[2] = 'WITNESS' and _witness_upload_ok(name));

-- ---------- 8. Paiement : témoin bloquant sans réponse → WITNESS_PENDING ----------
create or replace function accept_and_pay(p_request uuid, p_idempotency_key text, p_quote_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_key text := trim(coalesce(p_idempotency_key, '')); a payment_attempts; tr tranches; t transactions; q fx_quotes; c contributions;
        v_provider text; v_due bigint; v_pending int;
begin
  perform _require_phone();
  perform _require_user();
  if length(v_key) not between 8 and 200 then perform _err('VALIDATION', 'Clé d’idempotence invalide (8 à 200 caractères)'); end if;
  select * into a from payment_attempts where idempotency_key = v_key;
  if found then
    if a.tranche_id <> p_request or a.created_by is distinct from auth.uid() then
      perform _err('IDEMPOTENCY_CONFLICT', 'Clé d’idempotence déjà utilisée pour un autre paiement');
    end if;
    return _attempt_json(a);
  end if;
  select * into tr from tranches where id = p_request for update;
  if not found or not is_party(tr.tx_id) then perform _err('TRANCHE_NOT_FOUND', 'Tranche introuvable'); end if;
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  select * into t from transactions where id = tr.tx_id;
  if tr.on_hold then perform _err('REQUEST_ON_HOLD', 'Demande suspendue par un litige'); end if;
  -- Lot C (T6) : opération suspendue : code dédié (P-05), avant l’état général de l’opération.
  if t.status = 'SUSPENDED' then perform _err('OPERATION_SUSPENDED', 'Opération suspendue : paiement impossible pour l’instant'); end if;
  if t.status <> 'ACTIVE' then perform _err('TX_NOT_ACTIVE', 'L’opération n’est pas active'); end if;
  if exists (select 1 from payment_attempts where tranche_id = p_request and status in ('INITIATED','PENDING')) then
    perform _err('PAYMENT_IN_PROGRESS', 'Un paiement est déjà en cours pour cette tranche');
  end if;
  if tr.expires_at is not null and tr.expires_at <= now() and tr.status in ('SUBMITTED','INFO_REQUESTED') then
    perform _err('REQUEST_EXPIRED', 'Demande expirée : elle ne peut plus être payée');
  end if;
  -- Lot C (T6) : la raison précise (statut de la demande : payée, annulée, refusée, échue…) accompagne le refus.
  if tr.status <> 'SUBMITTED' then perform _err('NOT_PAYABLE', 'Cette demande n’est pas à payer', json_build_object('status', tr.status)::text); end if;
  if not exists (select 1 from tranche_tokens where tranche_id = tr.id and revoked_at is null) then
    perform _err('TOKEN_REVOKED', 'Jeton de la demande révoqué : paiement impossible',
                 json_build_object('reason', (select revoke_reason from tranche_tokens where tranche_id = tr.id order by created_at desc limit 1))::text);
  end if;
  -- Lot F (K2) : un témoin bloquant n’a ni déclaré ni décliné.
  v_pending := _witness_pending(tr.id);
  if v_pending > 0 then perform _err('WITNESS_PENDING', 'Un témoin doit encore déclarer avant le paiement', json_build_object('count', v_pending)::text); end if;
  select * into q from fx_quotes where id = p_quote_id for update;
  if not found or q.tranche_id <> tr.id or q.payer_id <> auth.uid() or q.request_amount_minor <> tr.amount_minor or q.request_currency <> t.currency then
    perform _err('QUOTE_INVALID', 'Devis inconnu ou d’une autre demande');
  end if;
  if q.used_at is not null then perform _err('QUOTE_USED', 'Devis déjà utilisé'); end if;
  if q.expires_at <= now() then perform _err('QUOTE_EXPIRED', 'Devis expiré : demandez-en un nouveau'); end if;
  -- Lot C (T5) : frais non fixés : refus hors développement (aucun total inventé).
  -- Lot C (T7) : authentification renforcée selon le risque (exigence 5.2 du cahier), inactive sans seuil.
  if _step_up_required(t.currency::text, tr.amount_minor) and not _recent_sms_otp() then
    perform _err('STEP_UP_REQUIRED', 'Confirmez ce paiement avec le code reçu par SMS');
  end if;
  if q.total_debit_minor is null and not _mock_mode() then perform _err('FEES_NOT_CONFIGURED', 'Frais non configurés : paiement impossible pour l’instant'); end if;
  v_due := tr.amount_minor - coalesce((select sum(amount_minor) from contributions where tranche_id = tr.id and status = 'CONFIRMED'), 0);
  perform _check_payer_limits(auth.uid(), t.currency, v_due);
  insert into contributions(tx_id, tranche_id, payer_id, amount_minor, currency)
  values (t.id, tr.id, auth.uid(), v_due, t.currency) returning * into c;
  v_provider := coalesce((select value from app_config where key = 'payment_provider'), 'SIMULATED');
  insert into payment_attempts(tx_id, tranche_id, contribution_id, quote_id, idempotency_key, provider, method, status, amount_minor, currency,
                               debit_currency, debit_amount_minor, fees_minor, provider_ref, created_by)
  values (t.id, tr.id, c.id, q.id, v_key, v_provider, q.method, 'INITIATED', v_due, t.currency,
          q.debit_currency, q.debit_amount_minor, coalesce(q.total_debit_minor - q.debit_amount_minor, 0),   -- dev_only : 0 sans barème
          case when v_provider = 'SIMULATED' then 'SIM-' || replace(gen_random_uuid()::text, '-', '') end, auth.uid())
  returning * into a;
  update fx_quotes set used_at = now(), attempt_id = a.id where id = q.id;
  perform _set_tranche_status(tr.id, 'ACCEPTED', auth.uid(), 'REQUEST_ACCEPTED', jsonb_build_object('attempt_id', a.id));
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (tr.tx_id, tr.id, auth.uid(), 'PAYMENT_STARTED', jsonb_build_object('attempt_id', a.id, 'method', a.method, 'provider', a.provider,
          'quote_id', q.id, 'debit_currency', q.debit_currency, 'total_debit_minor', q.total_debit_minor));
  return _attempt_json(a);
end $$;

-- ---------- 9. Chronologie : événements de témoin (sans contenu), acteur « témoin » ----------
create or replace function _timeline_events() returns text[] language sql immutable set search_path = public as $$
  select array['REQUEST_SUBMITTED','TOKEN_ISSUED','REQUEST_VIEWED','DOCUMENT_VIEWED','DOCUMENT_ADDED','INFO_REQUESTED','INFO_ANSWERED',
               'PLAN_ACCEPTED','REQUEST_ACCEPTED','PAYMENT_STARTED','PAYMENT_SUCCEEDED','PAYMENT_FAILED','REQUEST_PAID','REQUEST_REJECTED',
               'REQUEST_CANCELLED','REQUEST_EXPIRED','TOKEN_REVOKED','TOKEN_REISSUED','DISPUTE_OPENED','DISPUTE_RESOLVED','OPERATION_SUSPENDED',
               'OPERATION_RESUMED','TX_VALIDATED','TX_CLOSED',
               'WITNESS_INVITED','WITNESS_ACCEPTED','WITNESS_DECLINED','WITNESS_DECLARED','WITNESS_REMOVED','WITNESS_WAIVED']
$$;

create or replace function _timeline_actor(p_tx uuid, p_actor uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_actor is null then 'SYSTEM'
    when p_actor = auth.uid() then 'YOU'
    when exists (select 1 from transaction_parties where tx_id = p_tx and user_id = p_actor and role in ('PAYER','PROVIDER','REQUESTER','INITIATOR')) then
      (select case role when 'INITIATOR' then 'REQUESTER' else role::text end from transaction_parties
        where tx_id = p_tx and user_id = p_actor and role in ('PAYER','PROVIDER','REQUESTER','INITIATOR')
        order by case role when 'PAYER' then 1 when 'PROVIDER' then 2 when 'REQUESTER' then 3 else 4 end limit 1)
    when exists (select 1 from profiles where id = p_actor and platform_role in ('VALIDATOR','ADMIN')) then 'STAFF'
    when exists (select 1 from witnesses where tx_id = p_tx and user_id = p_actor) then 'WITNESS'
    else 'SYSTEM' end
$$;

-- ---------- 10. Lectures existantes : témoins pour le payeur ; pièces du témoin hors de la lecture du demandeur ----------
create or replace function payer_request_view(p_tranche uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tr tranches; t transactions; v_init uuid; v_init_role text; v_req jsonb; v_prov jsonb; v_tok tranche_tokens; v_token jsonb;
        v_docs jsonb; v_plan jsonb; v_dispute boolean; v_witnesses jsonb;
begin
  perform _require_user();
  select * into tr from tranches where id = p_tranche;
  if not found or not is_party(tr.tx_id) then perform _err('TRANCHE_NOT_FOUND', 'Tranche introuvable'); end if;
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  select * into t from transactions where id = tr.tx_id;

  -- Initiateur : nom et niveau vérifiés (profil), sa place dans l’opération ; jamais son numéro.
  v_init := coalesce(t.initiator_id, t.created_by);
  v_init_role := case when v_init = auth.uid() then 'YOU'
                      when exists (select 1 from transaction_parties where tx_id = t.id and user_id = v_init and role = 'PROVIDER') then 'PROVIDER'
                      else 'REQUESTER' end;
  select jsonb_strip_nulls(jsonb_build_object('name', nullif(trim(p.full_name), ''), 'level', p.enrolment_level, 'role', v_init_role))
    into v_req from profiles p where p.id = v_init;

  -- Établissement payé directement : niveau seulement s’il est rattaché à un compte, sinon le badge « vérifié ».
  select jsonb_strip_nulls(jsonb_build_object('name', coalesce(nullif(trim(t.provider_name), ''), pr.name), 'verified', coalesce(pr.verified, false),
           'level', (select p.enrolment_level from profiles p where p.id = pr.user_id)))
    into v_prov from (select 1) one left join providers pr on pr.id = t.provider_id;

  -- TrustToken de la demande : le plus récent, avec son état.
  select * into v_tok from tranche_tokens where tranche_id = tr.id order by created_at desc, id desc limit 1;
  if found then
    v_token := jsonb_strip_nulls(jsonb_build_object('reference', v_tok.reference,
      'state', case when v_tok.revoked_at is not null then 'REVOKED' when v_tok.expires_at is not null and v_tok.expires_at <= now() then 'EXPIRED'
                    when v_tok.used_at is not null then 'USED' else 'ACTIVE' end,
      'expiresAt', to_char(v_tok.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
  end if;

  -- Pièces de l’opération (et de cette demande) : consultée par moi, réutilisations ailleurs (un nombre, rien d’autre).
  -- Lot F : les pièces d’un témoin sont rattachées à sa déclaration (witnesses), pas à la liste des pièces de la demande.
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', d.id, 'kind', d.kind, 'name', coalesce(d.file_name, regexp_replace(d.storage_path, '^.*/', '')), 'mimeType', d.mime_type,
           'uploadedAt', to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
           'uploadedBy', _timeline_actor(t.id, d.uploaded_by),
           'viewedAt', (select to_char(min(a.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from audit_log a
                         where a.tx_id = t.id and a.event = 'DOCUMENT_VIEWED' and a.actor_id = auth.uid() and a.payload->>'document_id' = d.id::text),
           'reuseCount', case when d.content_hash is not null then cardinality(_hash_reuse(d.content_hash, t.id)) else 0 end))
         order by d.created_at, d.id), '[]'::jsonb)
    into v_docs
  from documents d where d.tx_id = t.id and d.deleted_at is null and d.witness_id is null and (d.tranche_id is null or d.tranche_id = tr.id);

  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'seq', x.seq, 'label', x.label, 'amountMinor', x.amount_minor,
           'dueDate', x.due_date, 'scheduledFor', x.scheduled_for, 'status', x.status, 'onHold', x.on_hold,
           'paidAt', to_char(x.paid_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) order by x.seq), '[]'::jsonb)
    into v_plan from tranches x where x.tx_id = t.id;

  v_dispute := exists (select 1 from disputes where tranche_id = tr.id and status <> 'RESOLVED');

  -- Lot F : témoins de cette demande (le payeur est le seul lecteur de la déclaration), retirés compris.
  select coalesce(jsonb_agg(_witness_payer_json(w) order by w.created_at, w.id), '[]'::jsonb) into v_witnesses
    from witnesses w where w.tranche_id = tr.id;

  return jsonb_strip_nulls(jsonb_build_object(
    'trancheId', tr.id, 'txId', t.id, 'seq', tr.seq, 'label', tr.label, 'trancheCount', (select count(*) from tranches where tx_id = t.id),
    'status', tr.status, 'txStatus', t.status, 'settlementMode', t.settlement_mode, 'vertical', t.vertical, 'purpose', t.purpose,
    'amountMinor', tr.amount_minor, 'currency', t.currency, 'totalAmountMinor', t.amount_minor, 'refundedMinor', tr.refunded_minor,
    'beneficiaryName', nullif(trim(t.beneficiary_name), ''), 'beneficiaryReference', t.beneficiary_reference,
    'dueDate', tr.due_date, 'expiresAt', to_char(tr.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'onHold', tr.on_hold,
    'firstViewedAt', to_char(tr.first_viewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'payerDocumentsViewedAt', to_char(t.payer_documents_viewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'disputeOpen', v_dispute,
    'requester', v_req, 'provider', v_prov, 'token', v_token, 'documents', v_docs,
    'witnesses', v_witnesses, 'witnessPending', _witness_pending(tr.id),
    'plan', jsonb_strip_nulls(jsonb_build_object('type', t.plan_type,
              'acceptedAt', to_char(t.accepted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'tranches', v_plan)),
    'timeline', _party_timeline(t.id)));
end $$;

create or replace function requester_requests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform _require_user();
  select coalesce(jsonb_agg(item order by sort_at desc), '[]'::jsonb) into v from (
    select t.coalesce_at as sort_at, jsonb_strip_nulls(jsonb_build_object(
      'txId', t.id, 'vertical', t.vertical, 'purpose', t.purpose, 'status', t.status, 'settlementMode', t.settlement_mode,
      'currency', t.currency, 'totalAmountMinor', t.amount_minor, 'planType', t.plan_type,
      'createdAt', to_char(t.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'acceptedAt', to_char(t.accepted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'payerDocumentsViewedAt', to_char(t.payer_documents_viewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'rejectionReason', nullif(trim(t.reject_reason), ''),
      'beneficiaryName', nullif(trim(t.beneficiary_name), ''), 'beneficiaryReference', t.beneficiary_reference,
      'myRole', (select case p.role when 'PROVIDER' then 'PROVIDER' else 'REQUESTER' end from transaction_parties p
                  where p.tx_id = t.id and p.user_id = auth.uid() and p.role in ('PROVIDER','REQUESTER','INITIATOR')
                  order by case p.role when 'PROVIDER' then 1 else 2 end limit 1),
      -- Payeur : nom affiché seulement ; invité tant que son numéro n’a pas de compte. Jamais le numéro.
      'payer', (select jsonb_strip_nulls(jsonb_build_object('name', nullif(trim(pr.full_name), ''), 'invited', p.user_id is null))
                  from transaction_parties p left join profiles pr on pr.id = p.user_id
                 where p.tx_id = t.id and p.role = 'PAYER' order by p.user_id nulls last limit 1),
      'provider', (select jsonb_strip_nulls(jsonb_build_object('name', coalesce(nullif(trim(t.provider_name), ''), pv.name),
                     'verified', coalesce(pv.verified, false), 'level', (select x.enrolment_level from profiles x where x.id = pv.user_id)))
                     from (select 1) one left join providers pv on pv.id = t.provider_id),
      -- Lot F : jamais les pièces d’un témoin (seul le payeur lit la déclaration).
      'documents', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', d.id, 'kind', d.kind,
                       'name', coalesce(d.file_name, regexp_replace(d.storage_path, '^.*/', '')), 'trancheId', d.tranche_id,
                       'uploadedAt', to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) order by d.created_at, d.id), '[]'::jsonb)
                      from documents d where d.tx_id = t.id and d.deleted_at is null and d.witness_id is null),
      -- Question en cours : dernière question d’une demande en « Informations demandées ».
      'question', (select jsonb_build_object('trancheId', m.tranche_id, 'seq', x.seq, 'body', m.body,
                     'at', to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
                     from request_messages m join tranches x on x.id = m.tranche_id
                    where m.tx_id = t.id and m.kind = 'INFO_REQUEST' and x.status = 'INFO_REQUESTED'
                    order by m.created_at desc, m.id desc limit 1),
      -- Dernier refus du payeur : code stable et précision.
      'refusal', (select jsonb_strip_nulls(jsonb_build_object('trancheId', m.tranche_id, 'reasonCode', m.reason_code,
                    'note', case when m.body <> coalesce(m.reason_code, '') then m.body end))
                    from request_messages m join tranches x on x.id = m.tranche_id
                   where m.tx_id = t.id and m.kind = 'NOTE' and x.status = 'REJECTED'
                   order by m.created_at desc, m.id desc limit 1),
      'tranches', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', r.id, 'seq', r.seq, 'label', r.label,
                     'amountMinor', r.amount_minor, 'refundedMinor', r.refunded_minor, 'status', r.status, 'onHold', r.on_hold,
                     'dueDate', r.due_date, 'scheduledFor', r.scheduled_for,
                     'paidAt', to_char(r.paid_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                     'firstViewedAt', to_char(r.first_viewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                     'expiresAt', to_char(r.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                     'disputeOpen', exists (select 1 from disputes ds where ds.tranche_id = r.id and ds.status <> 'RESOLVED'),
                     'overdue', _tranche_overdue(r.status, r.due_date))) order by r.seq), '[]'::jsonb)
                     from tranches r where r.tx_id = t.id),
      'overdue', exists (select 1 from tranches r where r.tx_id = t.id and _tranche_overdue(r.status, r.due_date)),
      'group', case
        when t.status in ('CLOSED','CANCELLED','REJECTED','EXPIRED') then 'DONE'
        when exists (select 1 from tranches r where r.tx_id = t.id and (r.status = 'INFO_REQUESTED' or _tranche_overdue(r.status, r.due_date))) then 'TO_DO'
        else 'IN_PROGRESS' end,
      'timeline', _party_timeline(t.id))) as item
    from (select tx.*, coalesce(tx.updated_at, tx.created_at) as coalesce_at from transactions tx
           where coalesce(tx.initiator_id, tx.created_by) = auth.uid() and tx.status <> 'DRAFT') t
  ) s;
  return v;
end $$;

-- ---------- 11. Droits ----------
revoke all on function _witnesses_immutable(), _witness_can_read(uuid, uuid), _witness_in_operation(uuid, text, uuid), _witness_pending(uuid),
  _my_witness(uuid), _witness_open(witnesses), _witness_notify(witnesses, text), _witness_documents(uuid), _witness_payer_json(witnesses),
  _witness_json(witnesses), _iso(timestamptz), _attach_phone(uuid, text), _documents_immutable(), _timeline_events(), _timeline_actor(uuid, uuid)
  from public, anon, authenticated;
-- Les règles de stockage appellent _witness_upload_ok et _witness_of_storage avec les droits de l’utilisateur.
revoke all on function _witness_upload_ok(text), _witness_of_storage(text) from public, anon;
grant execute on function _witness_upload_ok(text), _witness_of_storage(text) to authenticated;
revoke all on function designate_witness(uuid, text, text, boolean), update_witness(uuid, text), witness_invitations(), witness_request_view(uuid),
  accept_witness(uuid, boolean, text, boolean, text, text), decline_witness(uuid), submit_witness_statement(uuid, text, text, jsonb),
  get_document_access(uuid), accept_and_pay(uuid, text, uuid), payer_request_view(uuid), requester_requests() from public, anon;
grant execute on function designate_witness(uuid, text, text, boolean), update_witness(uuid, text), witness_invitations(), witness_request_view(uuid),
  accept_witness(uuid, boolean, text, boolean, text, text), decline_witness(uuid), submit_witness_statement(uuid, text, text, jsonb),
  get_document_access(uuid), accept_and_pay(uuid, text, uuid), payer_request_view(uuid), requester_requests() to authenticated;
