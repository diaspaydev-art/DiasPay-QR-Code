-- Lot C, revue du point d’arrêt T8.
--
-- 1. Chronologie : TOKEN_ISSUED rejoint la liste blanche (« TrustToken généré », spécification du TrustToken validée,
--    cahier §3.C), en plus de TOKEN_REISSUED.
-- 2. Ancienne signature reject_request(p_tranche, p_reason) (texte libre) : plus exécutable par authenticated ; la fonction
--    reste. Tout refus porte désormais un code de motif stable (reject_request(p_tranche, p_reason_code, p_note), 0042).

create or replace function _timeline_events() returns text[] language sql immutable set search_path = public as $$
  select array['REQUEST_SUBMITTED','TOKEN_ISSUED','REQUEST_VIEWED','DOCUMENT_VIEWED','INFO_REQUESTED','INFO_ANSWERED','PLAN_ACCEPTED',
               'REQUEST_ACCEPTED','PAYMENT_STARTED','PAYMENT_SUCCEEDED','PAYMENT_FAILED','REQUEST_PAID','REQUEST_REJECTED',
               'REQUEST_EXPIRED','TOKEN_REVOKED','TOKEN_REISSUED','DISPUTE_OPENED','DISPUTE_RESOLVED','OPERATION_SUSPENDED',
               'OPERATION_RESUMED','TX_VALIDATED','TX_CLOSED']
$$;
revoke all on function _timeline_events() from public, anon, authenticated;

revoke execute on function reject_request(uuid, text) from public, anon, authenticated;
