-- Lot B (T7) : enrôlement N2 (commerçant ou prestataire) et revue interne dans le bureau de contrôle (W-03), critère V-07
-- et B-06 du livrable 13.
--
--  1. Pièces N2 : extrait RCCM (BUSINESS_REGISTRATION), attestation NIU (NIU_CERTIFICATE, nouveau type) et justificatif
--     d’activité (ACTIVITY_PROOF). Prérequis inchangé : le niveau N1 du représentant (ENROLMENT_REQUIRED).
--  2. Informations de l’activité (data) contrôlées : legalName (raison sociale), businessType (COMMERCE, SERVICE_PROVIDER,
--     les deux types de la maquette W-03), rccm et niu. Aucun format officiel n’étant fourni, seule une forme prudente
--     est exigée (3 à 40 caractères parmi lettres, chiffres, espace, « / », « . », « - ») : VALIDATION sinon.
--  3. Décision B-4 : N2 passe par la revue interne (voie MANUAL, comme N3) et non plus par la vérification automatique :
--     un validateur non partie accorde le niveau, demande une pièce ou refuse, avec un motif.
--  4. Bureau de contrôle : enrolment_queue (dossiers à examiner, sans les siens), enrolment_case_detail (représentant,
--     informations, pièces sans chemin), request_enrolment_document (pièce à reprendre, motif obligatoire, relecteur du
--     dossier). Décision et prise en charge : claim_enrolment_case et decide_enrolment (0020), inchangées. Chaque
--     ouverture de pièce reste journalisée (get_enrolment_document_access, DOCUMENT_VIEWED), chaque décision consignée.
--     N3 reste hors de ce lot côté utilisateur.
-- Tests : supabase/tests/09_lotb.sql (section T7) ; Playwright : apps/web/e2e/enrolements.spec.ts.

alter table enrolment_documents drop constraint if exists enrolment_documents_kind_check;
alter table enrolment_documents add constraint enrolment_documents_kind_check check (kind in (
  'ID_DOCUMENT','SELFIE','BUSINESS_REGISTRATION','NIU_CERTIFICATE','ACTIVITY_PROOF','LEGAL_DOCUMENTS','REPRESENTATIVE_MANDATE'));

create or replace function _enrolment_required_kinds(p_level text) returns text[] language sql immutable as $$
  select case p_level
    when 'N1' then array['ID_DOCUMENT','SELFIE']
    when 'N2' then array['BUSINESS_REGISTRATION','NIU_CERTIFICATE','ACTIVITY_PROOF']
    when 'N3' then array['LEGAL_DOCUMENTS','REPRESENTATIVE_MANDATE'] end
$$;

create or replace function _check_enrolment_data(p_level text, p_data jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
declare k text;
begin
  if p_level <> 'N2' then return; end if;
  if length(trim(coalesce(p_data->>'legalName', ''))) not between 2 and 120 then perform _err('VALIDATION', 'Raison sociale manquante', 'legalName'); end if;
  if coalesce(p_data->>'businessType', '') not in ('COMMERCE','SERVICE_PROVIDER') then perform _err('VALIDATION', 'Type d’activité inconnu', 'businessType'); end if;
  foreach k in array array['rccm','niu'] loop
    if coalesce(trim(p_data->>k), '') !~ '^[A-Za-z0-9/. -]{3,40}$' then perform _err('VALIDATION', 'Numéro ' || upper(k) || ' manquant ou mal formé', k); end if;
  end loop;
end $$;
revoke all on function _check_enrolment_data(text, jsonb) from public, anon, authenticated;

-- submit_enrolment : 0038, plus les informations N2 et la voie MANUAL pour N2.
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
  perform _check_enrolment_data(p_level, coalesce(p_data, '{}'::jsonb));
  if jsonb_typeof(coalesce(p_consents, '[]'::jsonb)) <> 'array' then perform _err('VALIDATION', 'Consentements invalides'); end if;
  if p_level in ('N1','N2') and not exists (
       select 1 from jsonb_array_elements(p_consents) x join consent_texts t
         on t.purpose = x->>'purpose' and t.version = x->>'version' and t.locale = coalesce(x->>'locale', 'fr')
        where x->>'purpose' = 'IDENTITY_VERIFICATION') then
    perform _err('CONSENT_REQUIRED', 'Consentement au traitement des pièces requis');
  end if;

  insert into enrolment_cases(profile_id, requested_level, route, data)
  values (v_uid, p_level, case when p_level = 'N1' then 'KYC' else 'MANUAL' end, coalesce(p_data, '{}'::jsonb)) returning * into c;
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

-- ---------- Bureau de contrôle ----------
-- Dossiers à examiner (revue interne, ou résultat KYC « à revoir ») ; jamais ses propres dossiers.
create or replace function enrolment_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_user();
  if not is_validator() then perform _err('VALIDATOR_ONLY', 'Réservé aux validateurs'); end if;
  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', c.id, 'level', c.requested_level, 'status', c.status, 'route', c.route,
      'applicantName', nullif(trim(p.full_name), ''), 'applicantLevel', p.enrolment_level,
      'legalName', c.data->>'legalName', 'businessType', c.data->>'businessType',
      'documents', (select count(*) from enrolment_documents d where d.case_id = c.id and d.status <> 'SUPERSEDED'),
      'documentsRequired', (select count(distinct k) from unnest(_enrolment_required_kinds(c.requested_level)) k),
      'documentsAccepted', (select count(*) from enrolment_documents d where d.case_id = c.id and d.status = 'ACCEPTED'),
      'reviewerName', (select nullif(trim(full_name), '') from profiles r where r.id = c.reviewer_id),
      'reviewedByMe', c.reviewer_id = auth.uid(),
      'submittedAt', to_char(c.submitted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )) order by c.submitted_at)
      from enrolment_cases c join profiles p on p.id = c.profile_id
     where c.profile_id <> auth.uid()
       and (c.status in ('IN_REVIEW','RESUBMIT_REQUESTED') or (c.status = 'SUBMITTED' and (c.route = 'MANUAL' or c.kyc_result = 'REVIEW')))
  ), '[]'::jsonb);
end $$;

-- Détail d’un dossier pour le personnel : représentant, informations, pièces (sans chemin), décisions passées.
create or replace function enrolment_case_detail(p_case uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c enrolment_cases; p profiles;
begin
  perform _require_user();
  if not is_validator() then perform _err('VALIDATOR_ONLY', 'Réservé aux validateurs'); end if;
  select * into c from enrolment_cases where id = p_case;
  if not found then perform _err('NOT_FOUND', 'Dossier d’enrôlement introuvable'); end if;
  if c.profile_id = auth.uid() then perform _err('SELF_REVIEW', 'Vous ne pouvez pas examiner votre propre dossier'); end if;
  select * into p from profiles where id = c.profile_id;
  return jsonb_strip_nulls(_enrolment_json(c) || jsonb_build_object(
    'applicantName', nullif(trim(p.full_name), ''), 'applicantLevel', p.enrolment_level, 'data', c.data,
    'reviewedByMe', c.reviewer_id = auth.uid(),
    'reviewerName', (select nullif(trim(full_name), '') from profiles r where r.id = c.reviewer_id),
    'documents', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', d.id, 'kind', d.kind, 'documentType', d.document_type,
        'side', d.side, 'status', d.status, 'reason', d.review_reason, 'mimeType', d.mime_type, 'sizeBytes', d.size_bytes,
        'uploadedAt', to_char(d.uploaded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) order by d.uploaded_at)
      from enrolment_documents d where d.case_id = c.id and d.status <> 'SUPERSEDED'), '[]'::jsonb)));
end $$;

-- Pièce à reprendre (relecteur du dossier, non partie) : motif obligatoire ; les autres pièces sont conservées.
create or replace function request_enrolment_document(p_case uuid, p_document uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c enrolment_cases;
begin
  perform _require_user();
  if not is_validator() then perform _err('VALIDATOR_ONLY', 'Réservé aux validateurs'); end if;
  select * into c from enrolment_cases where id = p_case for update;
  if not found then perform _err('NOT_FOUND', 'Dossier d’enrôlement introuvable'); end if;
  if c.profile_id = auth.uid() then perform _err('SELF_REVIEW', 'Vous ne pouvez pas examiner votre propre dossier'); end if;
  if c.status <> 'IN_REVIEW' then
    perform _err(case when c.status in ('APPROVED','REJECTED') then 'CASE_CLOSED' else 'NOT_CLAIMED' end, 'Dossier non pris en charge ou déjà tranché');
  end if;
  if c.reviewer_id <> auth.uid() then perform _err('ALREADY_CLAIMED', 'Dossier pris en charge par un autre relecteur'); end if;
  c := _request_document(c.id, p_document, auth.uid(), p_reason, 'REVIEW');
  return _enrolment_json(c);
end $$;

revoke all on function enrolment_queue(), enrolment_case_detail(uuid), request_enrolment_document(uuid, uuid, text) from public, anon;
grant execute on function enrolment_queue(), enrolment_case_detail(uuid), request_enrolment_document(uuid, uuid, text) to authenticated;
