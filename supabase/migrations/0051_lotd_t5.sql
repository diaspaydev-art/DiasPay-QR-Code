-- Lot D (T5) : annulation par le demandeur (critère S-04 ; décision 2 du lot D : « Annuler les échéances restantes »
-- seulement, jamais une seule échéance d’un plan).
--
-- 1. transition_tx(…, 'CANCELLED') : pendant un paiement (une demande ACCEPTED), refus explicite PAYMENT_IN_PROGRESS au lieu
--    d’un retour sans effet. Le reste est inchangé : toutes les demandes non payées sont annulées (références révoquées par
--    le déclencheur de 0028), l’opération est annulée si rien n’a été payé, close sinon. Reprise de la définition en place.
-- 2. Chronologie : REQUEST_CANCELLED (« Demande annulée par … ») rejoint la liste blanche.

create or replace function transition_tx(p_tx uuid, p_to tx_status, p_reason text DEFAULT NULL::text)
 RETURNS transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t transactions; ok boolean := false; r record;
begin
  perform _require_phone(true);   -- lot B (T5) : personnel exempté
  perform _require_user();
  if p_to = 'SUBMITTED' then return submit_operation(p_tx); end if;
  select * into t from transactions where id = p_tx for update;
  if not found or not (t.created_by = auth.uid() or is_party(p_tx) or is_validator()) then perform _err('TX_NOT_FOUND', 'Transaction introuvable'); end if;
  if not exists (select 1 from allowed_transitions where from_status = t.status and to_status = p_to) then
    perform _err('TRANSITION_UNKNOWN', format('Transition %s -> %s inconnue', t.status, p_to));
  end if;
  if exists (select 1 from allowed_transitions where from_status = t.status and to_status = p_to and validator_only) then
    if not is_validator() then perform _err('VALIDATOR_ONLY', 'Réservé aux validateurs'); end if;
    if is_party(p_tx) then perform _err('VALIDATOR_IS_PARTY', 'Un validateur ne peut pas agir sur un dossier dont il est partie'); end if;
    ok := true;
  elsif _is_initiator(p_tx) and exists (select 1 from allowed_transitions where from_status = t.status and to_status = p_to and role = 'INITIATOR') then
    ok := true;
  end if;
  if not ok then perform _err('TRANSITION_FORBIDDEN', format('Transition %s -> %s non autorisée', t.status, p_to)); end if;

  if p_to = 'ACTIVE' then
    return _activate_operation(p_tx, auth.uid(), 'STATUS_CHANGE', jsonb_build_object('reason', p_reason));
  end if;
  if p_to = 'CANCELLED' then
    -- Lot D (T5) : pendant un paiement (demande ACCEPTED), aucune annulation silencieuse : refus explicite.
    if exists (select 1 from tranches where tx_id = p_tx and status = 'ACCEPTED') then
      perform _err('PAYMENT_IN_PROGRESS', 'Un paiement est en cours : annulation impossible pour l’instant');
    end if;
    if t.status in ('PENDING_REVIEW','IN_REVIEW') then
      if coalesce(length(trim(p_reason)), 0) < 3 then perform _err('REASON_REQUIRED', 'Motif obligatoire'); end if;
      update transactions set reject_reason = trim(p_reason) where id = p_tx;
    end if;
    for r in select id from tranches where tx_id = p_tx and status in ('DRAFT','SUBMITTED','INFO_REQUESTED') loop
      perform set_config('app.via_transition','on', true);
      update tranches set status = 'CANCELLED' where id = r.id;
      insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
      values (p_tx, r.id, auth.uid(), 'REQUEST_CANCELLED', jsonb_build_object('tranche_to', 'CANCELLED'));
    end loop;
    if exists (select 1 from tranches where tx_id = p_tx and status in ('ACCEPTED','PAID','REFUNDED')) then
      perform _close_operation_if_done(p_tx, auth.uid());
      return (select x from transactions x where x.id = p_tx);
    end if;
  end if;
  return _set_tx_status(p_tx, p_to, auth.uid(), 'STATUS_CHANGE', jsonb_build_object('reason', p_reason));
end $function$;

create or replace function _timeline_events() returns text[] language sql immutable set search_path = public as $$
  select array['REQUEST_SUBMITTED','TOKEN_ISSUED','REQUEST_VIEWED','DOCUMENT_VIEWED','DOCUMENT_ADDED','INFO_REQUESTED','INFO_ANSWERED',
               'PLAN_ACCEPTED','REQUEST_ACCEPTED','PAYMENT_STARTED','PAYMENT_SUCCEEDED','PAYMENT_FAILED','REQUEST_PAID','REQUEST_REJECTED',
               'REQUEST_CANCELLED','REQUEST_EXPIRED','TOKEN_REVOKED','TOKEN_REISSUED','DISPUTE_OPENED','DISPUTE_RESOLVED','OPERATION_SUSPENDED',
               'OPERATION_RESUMED','TX_VALIDATED','TX_CLOSED']
$$;
revoke all on function _timeline_events() from public, anon, authenticated;
