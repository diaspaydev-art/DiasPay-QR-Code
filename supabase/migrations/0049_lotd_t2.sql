-- Lot D (T2) : lecture du demandeur (critères S-01, S-02, S-07, T-02).
--
-- requester_requests() : une entrée par opération dont l’utilisateur est l’initiateur (initiator_id, à défaut le créateur),
-- hors brouillons. Pour chacune : statut, montants, payeur (nom affiché, jamais son numéro ; « invité » s’il n’a pas encore
-- de compte), établissement payé, bénéficiaire, pièces, question en cours du payeur, dernier refus (code et précision),
-- motif d’un rejet par le bureau, échéances (avec les éléments des libellés du Dr), chronologie par la liste blanche du
-- lot C, indicateur « En retard », et le groupe du tableau de bord :
--   TO_DO        question en cours (INFO_REQUESTED) ou échéance en retard (impayée, non finale, date passée) ;
--   DONE         opération terminée : close, annulée (y compris rejetée par le bureau, motif visible), refusée, échue ;
--   IN_PROGRESS  le reste.
-- Règle pure miroir : dashboardGroup (@diaspay/domain). Seules les opérations de l’initiateur : aucune autre n’est lue
-- (un étranger ne voit rien, T-02) ; la place vient de l’opération, jamais du profil (S-07).

create or replace function _tranche_overdue(p_status tranche_status, p_due date) returns boolean
language sql immutable set search_path = public as $$
  select p_due is not null and p_status in ('SUBMITTED','INFO_REQUESTED','ACCEPTED') and p_due < current_date
$$;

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
      'documents', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', d.id, 'kind', d.kind,
                       'name', coalesce(d.file_name, regexp_replace(d.storage_path, '^.*/', '')), 'trancheId', d.tranche_id,
                       'uploadedAt', to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) order by d.created_at, d.id), '[]'::jsonb)
                      from documents d where d.tx_id = t.id and d.deleted_at is null),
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

revoke all on function _tranche_overdue(tranche_status, date) from public, anon, authenticated;
revoke all on function requester_requests() from public, anon;
grant execute on function requester_requests() to authenticated;
