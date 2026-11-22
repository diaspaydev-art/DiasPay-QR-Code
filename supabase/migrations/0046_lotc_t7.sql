-- Lot C (T7) : authentification renforcée selon le risque (exigence 5.2 du cahier), construite mais INACTIVE par défaut.
--
-- app_config.step_up_threshold : seuil par devise de la demande, JSON (par exemple {"XAF": 500000}), ABSENT par défaut
-- (paramètre ouvert 16) : sans seuil, rien ne change. Quand il est défini et que le montant de la demande l’atteint,
-- accept_and_pay exige une authentification récente par code : une entrée « otp » dans la revendication amr du jeton,
-- horodatée depuis moins de step_up_window_seconds (fenêtre dev_only de 300 s, posée en mock_mode seulement ; seuil défini
-- sans fenêtre : NOT_CONFIGURED). Sinon : STEP_UP_REQUIRED ; l’application envoie le code SMS, le fait vérifier (nouvelle
-- session, même compte) puis reprend le paiement avec la même clé.
-- Risque connu (décision 7 de T1) : « otp » ne distingue pas un code SMS d’un code reçu par e-mail ; à réexaminer quand un
-- seuil sera fixé (docs/release-checklist.md).

insert into app_config(key, value)
select 'step_up_window_seconds', '300'
where coalesce((select value from app_config where key = 'mock_mode'), 'false') = 'true'
on conflict (key) do nothing;

create or replace function _step_up_required(p_currency text, p_amount_minor bigint) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_threshold bigint;
begin
  v_threshold := ((select value::jsonb from app_config where key = 'step_up_threshold') ->> upper(p_currency))::bigint;
  return v_threshold is not null and p_amount_minor >= v_threshold;
end $$;

-- Authentification par code récente : revendication amr du jeton (vérifiée par PostgREST), méthode « otp ».
create or replace function _recent_sms_otp() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_window int := (select value::int from app_config where key = 'step_up_window_seconds');
begin
  if v_window is null or v_window <= 0 then perform _err('NOT_CONFIGURED', 'Fenêtre de l’authentification renforcée non configurée'); end if;
  return exists (select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr') = 'array' then auth.jwt()->'amr' else '[]'::jsonb end) e
                 where jsonb_typeof(e) = 'object' and e->>'method' = 'otp'
                   and (e->>'timestamp')::bigint >= extract(epoch from now())::bigint - v_window);
end $$;

create or replace function accept_and_pay(p_request uuid, p_idempotency_key text, p_quote_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_key text := trim(coalesce(p_idempotency_key, '')); a payment_attempts; tr tranches; t transactions; q fx_quotes; c contributions;
        v_provider text; v_due bigint;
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

revoke all on function _step_up_required(text, bigint) from public, anon, authenticated;
revoke all on function _recent_sms_otp() from public, anon, authenticated;
revoke all on function accept_and_pay(uuid, text, uuid) from public, anon;
grant execute on function accept_and_pay(uuid, text, uuid) to authenticated;
