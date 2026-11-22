-- Lot C (T2) : données de l’espace de vérification du payeur (critères P-01, D-05, T-02).
--
-- 1. Chronologie lisible par les parties : liste blanche d’événements (décision 8 de T1), l’acteur est toujours un rôle
--    (YOU, PAYER, REQUESTER, PROVIDER, STAFF, SYSTEM), jamais un identifiant ni un nom ; aucun contenu libre.
--    request_timeline(p_tx) : toute partie de l’opération ; étranger : TX_NOT_FOUND.
-- 2. payer_request_view(p_tranche) : une seule lecture, réservée au payeur de la demande : identité vérifiée de l’initiateur
--    (nom, niveau, rôle), montant, objet, bénéficiaire, établissement payé et son niveau (s’il est rattaché à un compte),
--    TrustToken (référence et état), pièces (consultée par moi, réutilisations ailleurs : un nombre), échéancier, chronologie,
--    et les éléments du libellé de suivi. Étranger : TRANCHE_NOT_FOUND, comme une demande inexistante ; autre partie :
--    PAYER_ONLY. Aucun numéro de téléphone.
-- 3. audit_log : la lecture directe est retirée aux parties (la chronologie passe par 1 et 2) ; le personnel la garde.

-- ---------- 1. Chronologie ----------
create or replace function _timeline_events() returns text[] language sql immutable set search_path = public as $$
  select array['REQUEST_SUBMITTED','REQUEST_VIEWED','DOCUMENT_VIEWED','INFO_REQUESTED','INFO_ANSWERED','PLAN_ACCEPTED',
               'REQUEST_ACCEPTED','PAYMENT_STARTED','PAYMENT_SUCCEEDED','PAYMENT_FAILED','REQUEST_PAID','REQUEST_REJECTED',
               'REQUEST_EXPIRED','TOKEN_REVOKED','TOKEN_REISSUED','DISPUTE_OPENED','DISPUTE_RESOLVED','OPERATION_SUSPENDED',
               'OPERATION_RESUMED','TX_VALIDATED','TX_CLOSED']
$$;

-- Rôle d’un acteur vu par l’utilisateur connecté : lui-même, sa place dans l’opération, le personnel, sinon le système.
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
    else 'SYSTEM' end
$$;

create or replace function _party_timeline(p_tx uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'at', to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
           'event', a.event, 'trancheId', a.tranche_id, 'seq', tr.seq,
           'actor', _timeline_actor(a.tx_id, a.actor_id),
           'documentKind', case when a.event = 'DOCUMENT_VIEWED' then a.payload->>'kind' end)) order by a.id), '[]'::jsonb)
  from audit_log a left join tranches tr on tr.id = a.tranche_id
  where a.tx_id = p_tx and a.event = any(_timeline_events())
$$;

create or replace function request_timeline(p_tx uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_user();
  if not exists (select 1 from transactions where id = p_tx) or not is_party(p_tx) then
    perform _err('TX_NOT_FOUND', 'Transaction introuvable');
  end if;
  return _party_timeline(p_tx);
end $$;

-- ---------- 2. Espace de vérification du payeur ----------
create or replace function payer_request_view(p_tranche uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tr tranches; t transactions; v_init uuid; v_init_role text; v_req jsonb; v_prov jsonb; v_tok tranche_tokens; v_token jsonb;
        v_docs jsonb; v_plan jsonb; v_dispute boolean;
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
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', d.id, 'kind', d.kind, 'name', coalesce(d.file_name, regexp_replace(d.storage_path, '^.*/', '')), 'mimeType', d.mime_type,
           'uploadedAt', to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
           'uploadedBy', _timeline_actor(t.id, d.uploaded_by),
           'viewedAt', (select to_char(min(a.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from audit_log a
                         where a.tx_id = t.id and a.event = 'DOCUMENT_VIEWED' and a.actor_id = auth.uid() and a.payload->>'document_id' = d.id::text),
           'reuseCount', case when d.content_hash is not null then cardinality(_hash_reuse(d.content_hash, t.id)) else 0 end))
         order by d.created_at, d.id), '[]'::jsonb)
    into v_docs
  from documents d where d.tx_id = t.id and d.deleted_at is null and (d.tranche_id is null or d.tranche_id = tr.id);

  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'seq', x.seq, 'label', x.label, 'amountMinor', x.amount_minor,
           'dueDate', x.due_date, 'scheduledFor', x.scheduled_for, 'status', x.status, 'onHold', x.on_hold,
           'paidAt', to_char(x.paid_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) order by x.seq), '[]'::jsonb)
    into v_plan from tranches x where x.tx_id = t.id;

  v_dispute := exists (select 1 from disputes where tranche_id = tr.id and status <> 'RESOLVED');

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
    'plan', jsonb_strip_nulls(jsonb_build_object('type', t.plan_type,
              'acceptedAt', to_char(t.accepted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'tranches', v_plan)),
    'timeline', _party_timeline(t.id)));
end $$;

-- ---------- 3. audit_log : lecture directe réservée au personnel ----------
drop policy if exists audit_read on audit_log;
create policy audit_read_staff on audit_log for select to authenticated using (is_validator());

-- ---------- Droits ----------
revoke all on function _timeline_events() from public, anon, authenticated;
revoke all on function _timeline_actor(uuid, uuid) from public, anon, authenticated;
revoke all on function _party_timeline(uuid) from public, anon, authenticated;
revoke all on function request_timeline(uuid) from public, anon;
revoke all on function payer_request_view(uuid) from public, anon;
grant execute on function request_timeline(uuid) to authenticated;
grant execute on function payer_request_view(uuid) to authenticated;
