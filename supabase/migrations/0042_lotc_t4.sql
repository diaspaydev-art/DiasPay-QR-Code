-- Lot C (T4) : décisions du payeur sans paiement (critères P-09, P-10).
--
-- Refus d’une demande (F5-05, décision 5 de T1) : motif obligatoire parmi une liste de codes stables, précision facultative.
-- Le code est rangé avec le message du refus (request_messages.reason_code) ; le demandeur le lit dans ses messages.
-- Nouvelle signature reject_request(p_tranche, p_reason_code, p_note) ; l’ancienne (texte libre) reste en place, l’application
-- ne l’appelle plus.

alter table request_messages add column reason_code text
  check (reason_code is null or reason_code in ('NOT_RECOGNISED','AMOUNT_MISMATCH','INSUFFICIENT_DOCUMENTS','OTHER'));
comment on column request_messages.reason_code is 'Lot C : motif de refus du payeur (code stable) ; NULL pour les autres messages.';

create or replace function reject_request(p_tranche uuid, p_reason_code text, p_note text) returns tranches
language plpgsql security definer set search_path = public as $$
declare tr tranches; v_code text := upper(trim(coalesce(p_reason_code, ''))); v_note text; m request_messages;
begin
  perform _require_phone();
  tr := _request_tranche(p_tranche);
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  if tr.status not in ('SUBMITTED','INFO_REQUESTED') then
    perform _err('TRANSITION_UNKNOWN', format('Transition de demande %s -> REJECTED inconnue', tr.status));
  end if;
  if v_code = '' then perform _err('REASON_REQUIRED', 'Motif de refus obligatoire'); end if;
  if v_code not in ('NOT_RECOGNISED','AMOUNT_MISMATCH','INSUFFICIENT_DOCUMENTS','OTHER') then perform _err('VALIDATION', 'Motif de refus inconnu'); end if;
  -- Précision facultative : vide = absente ; sinon les règles d’un message (3 à 2000 caractères).
  if nullif(trim(coalesce(p_note, '')), '') is not null then v_note := _check_message(p_note); end if;
  insert into request_messages(tx_id, tranche_id, author_id, kind, body, reason_code)
  values (tr.tx_id, tr.id, auth.uid(), 'NOTE', coalesce(v_note, v_code), v_code) returning * into m;
  perform _revoke_active_token(p_tranche, 'Demande rejetée par le payeur', auth.uid());
  return _set_tranche_status(p_tranche, 'REJECTED', auth.uid(), 'REQUEST_REJECTED',
                             jsonb_strip_nulls(jsonb_build_object('message_id', m.id, 'reason_code', v_code, 'reason', v_note)));
end $$;

revoke all on function reject_request(uuid, text, text) from public, anon;
grant execute on function reject_request(uuid, text, text) to authenticated;
