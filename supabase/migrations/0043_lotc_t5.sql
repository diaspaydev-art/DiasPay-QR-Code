-- Lot C (T5) : devis détaillé et moyens de paiement déclarés par le serveur (critère P-03 ; décisions 1 et 2 de T1).
--
-- 1. Frais sans barème : NULL (affichés « à fixer »), jamais 0. Barème partiel : un poste absent du barème est NULL lui aussi.
--    Total débité NULL dès qu’un frais est NULL. Hors mock_mode, accept_and_pay refuse alors : FEES_NOT_CONFIGURED.
--    En développement (mock_mode), le paiement reste possible ; le devis porte devOnlyTotalMinor (montant débité sans frais),
--    marqué dev_only, et la tentative enregistre 0 de frais.
-- 2. Moyens de paiement par devise débitée : app_config.payment_methods (JSON {"EUR": ["CARD", …], …}). Absent ou vide :
--    aucun moyen, get_quote refuse (PAYMENT_METHOD_UNAVAILABLE). payment_methods(p_currency) les lit pour l’écran.
--    Liste dev_only posée en mock_mode seulement. Le moyen SIMULATED reste accepté en mock_mode (tests, start_payment).

alter table fx_quotes alter column fee_service_minor drop not null, alter column fee_fx_minor drop not null,
  alter column fee_method_minor drop not null, alter column total_debit_minor drop not null;

-- Liste de développement (dev_only, paramètre ouvert 15) : posée seulement sur un projet en mock_mode.
insert into app_config(key, value)
select 'payment_methods', '{"XAF": ["CARD", "BANK_TRANSFER", "MOBILE_MONEY"], "EUR": ["CARD", "BANK_TRANSFER", "MOBILE_MONEY"], "USD": ["CARD", "BANK_TRANSFER", "MOBILE_MONEY"]}'
where coalesce((select value from app_config where key = 'mock_mode'), 'false') = 'true'
on conflict (key) do nothing;

create or replace function _payment_methods(p_currency text) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array(select jsonb_array_elements_text(
           coalesce((select value::jsonb from app_config where key = 'payment_methods'), '{}'::jsonb) -> upper(coalesce(p_currency, ''))))
         , array[]::text[])
$$;

create or replace function payment_methods(p_currency text) returns text[]
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_user();
  return array(select m from unnest(_payment_methods(p_currency)) m where m in ('MOBILE_MONEY','CARD','BANK_TRANSFER'));
end $$;

-- Frais par poste ; NULL quand le barème (ou ce poste) manque. Pas de frais de change sans change.
create or replace function _quote_fees(p_debit_minor bigint, p_method text, p_cross boolean) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s jsonb := (select value::jsonb from app_config where key = 'fee_schedule');
        f_service bigint; f_fx bigint; f_method bigint;
begin
  if s is not null and s ? 'serviceBps' then f_service := ceil(p_debit_minor * (s->>'serviceBps')::int / 10000.0)::bigint; end if;
  if not p_cross then f_fx := 0;
  elsif s is not null and s ? 'fxBps' then f_fx := ceil(p_debit_minor * (s->>'fxBps')::int / 10000.0)::bigint; end if;
  if s is not null and (s->'methodBps') ? p_method then f_method := ceil(p_debit_minor * (s->'methodBps'->>p_method)::int / 10000.0)::bigint; end if;
  return jsonb_build_object('service', f_service, 'fx', f_fx, 'method', f_method);
end $$;

create or replace function _quote_json(q fx_quotes) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', q.id, 'trancheId', q.tranche_id, 'requestCurrency', q.request_currency, 'requestAmountMinor', q.request_amount_minor,
    'debitCurrency', q.debit_currency, 'rate', q.rate::text, 'source', q.source, 'simulated', q.simulated, 'method', q.method,
    'debitAmountMinor', q.debit_amount_minor,
    'fees', jsonb_build_object('serviceMinor', q.fee_service_minor, 'fxMinor', q.fee_fx_minor, 'methodMinor', q.fee_method_minor),
    'totalDebitMinor', q.total_debit_minor, 'feesConfigured', q.total_debit_minor is not null,
    'quotedAt', to_char(q.quoted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'expiresAt', to_char(q.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
  || case when q.total_debit_minor is null and _mock_mode() then jsonb_build_object('devOnlyTotalMinor', q.debit_amount_minor) else '{}'::jsonb end
$$;

create or replace function get_quote(p_request uuid, p_debit_currency text default null, p_method text default 'SIMULATED') returns jsonb
language plpgsql security definer set search_path = public as $$
declare tr tranches; t transactions; v_ttl int; v_debit currency; v_rate numeric; v_source text; v_sim boolean; v_debit_minor bigint;
        v_rates jsonb; v_pair text; v_fees jsonb; v_provider text; q fx_quotes; v_total bigint;
begin
  perform _require_phone();
  perform _require_user();
  select * into tr from tranches where id = p_request;
  if not found or not is_party(tr.tx_id) then perform _err('TRANCHE_NOT_FOUND', 'Tranche introuvable'); end if;
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  select * into t from transactions where id = tr.tx_id;
  if tr.on_hold then perform _err('REQUEST_ON_HOLD', 'Demande suspendue par un litige'); end if;
  if t.status <> 'ACTIVE' then perform _err('TX_NOT_ACTIVE', 'L’opération n’est pas active'); end if;
  if exists (select 1 from payment_attempts where tranche_id = p_request and status in ('INITIATED','PENDING')) then
    perform _err('PAYMENT_IN_PROGRESS', 'Un paiement est déjà en cours pour cette tranche');
  end if;
  if tr.expires_at is not null and tr.expires_at <= now() and tr.status in ('SUBMITTED','INFO_REQUESTED') then
    perform _err('REQUEST_EXPIRED', 'Demande expirée : elle ne peut plus être payée');
  end if;
  if tr.status <> 'SUBMITTED' then perform _err('NOT_PAYABLE', 'Cette demande n’est pas à payer'); end if;
  if coalesce(p_method, '') not in ('SIMULATED','MOBILE_MONEY','CARD','BANK_TRANSFER') then perform _err('VALIDATION', 'Moyen de paiement inconnu'); end if;
  if p_debit_currency is not null and p_debit_currency not in ('XAF','EUR','USD') then perform _err('VALIDATION', 'Devise inconnue'); end if;
  v_debit := coalesce(p_debit_currency, t.currency::text)::currency;
  -- Lot C (T5) : moyen déclaré disponible pour la devise débitée ; SIMULATED en mock_mode seulement.
  if p_method = 'SIMULATED' then
    if not _mock_mode() then perform _err('PAYMENT_METHOD_UNAVAILABLE', 'Moyen de paiement indisponible'); end if;
  elsif not (p_method = any(_payment_methods(v_debit::text))) then
    perform _err('PAYMENT_METHOD_UNAVAILABLE', 'Moyen de paiement indisponible pour cette devise');
  end if;
  v_ttl := (select value::int from app_config where key = 'fx_quote_ttl_seconds');
  if v_ttl is null or v_ttl <= 0 then perform _err('NOT_CONFIGURED', 'Durée de vie des devis non configurée'); end if;
  v_provider := coalesce((select value from app_config where key = 'payment_provider'), 'SIMULATED');
  if v_debit = t.currency then
    v_rate := 1; v_source := 'IDENTITY'; v_sim := v_provider = 'SIMULATED';
    v_debit_minor := tr.amount_minor;
  else
    if v_provider <> 'SIMULATED' then perform _err('QUOTE_UNAVAILABLE', 'Cotation indisponible pour ces devises'); end if;
    v_rates := coalesce((select value::jsonb from app_config where key = 'simulated_fx_rates'), '{}'::jsonb);
    v_pair := v_debit::text || '/' || t.currency::text;
    if v_rates ? v_pair then v_rate := 1 / (v_rates->>v_pair)::numeric;
    elsif v_rates ? (t.currency::text || '/' || v_debit::text) then v_rate := (v_rates->>(t.currency::text || '/' || v_debit::text))::numeric;
    else perform _err('QUOTE_UNAVAILABLE', 'Cotation indisponible pour ces devises'); end if;
    v_source := 'SIMULATED'; v_sim := true;
    if v_rates ? v_pair then
      v_debit_minor := ceil(tr.amount_minor * power(10::numeric, _currency_decimals(v_debit))
                            / (power(10::numeric, _currency_decimals(t.currency)) * (v_rates->>v_pair)::numeric))::bigint;
    else
      v_debit_minor := ceil(tr.amount_minor * power(10::numeric, _currency_decimals(v_debit)) * v_rate
                            / power(10::numeric, _currency_decimals(t.currency)))::bigint;
    end if;
    v_rate := round(v_rate, 12);
  end if;
  v_fees := _quote_fees(v_debit_minor, p_method, v_debit <> t.currency);
  v_total := v_debit_minor + (v_fees->>'service')::bigint + (v_fees->>'fx')::bigint + (v_fees->>'method')::bigint;   -- NULL si un frais manque
  insert into fx_quotes(tx_id, tranche_id, payer_id, request_currency, request_amount_minor, debit_currency, rate, source, simulated, method,
                        debit_amount_minor, fee_service_minor, fee_fx_minor, fee_method_minor, total_debit_minor, expires_at)
  values (t.id, tr.id, auth.uid(), t.currency, tr.amount_minor, v_debit, v_rate, v_source, v_sim, p_method, v_debit_minor,
          (v_fees->>'service')::bigint, (v_fees->>'fx')::bigint, (v_fees->>'method')::bigint, v_total,
          now() + make_interval(secs => v_ttl))
  returning * into q;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (t.id, tr.id, auth.uid(), 'QUOTE_ISSUED', jsonb_build_object('quote_id', q.id, 'debit_currency', q.debit_currency,
          'total_debit_minor', q.total_debit_minor, 'source', q.source, 'simulated', q.simulated, 'method', q.method));
  return _quote_json(q);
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
  if t.status <> 'ACTIVE' then perform _err('TX_NOT_ACTIVE', 'L’opération n’est pas active'); end if;
  if exists (select 1 from payment_attempts where tranche_id = p_request and status in ('INITIATED','PENDING')) then
    perform _err('PAYMENT_IN_PROGRESS', 'Un paiement est déjà en cours pour cette tranche');
  end if;
  if tr.expires_at is not null and tr.expires_at <= now() and tr.status in ('SUBMITTED','INFO_REQUESTED') then
    perform _err('REQUEST_EXPIRED', 'Demande expirée : elle ne peut plus être payée');
  end if;
  if tr.status <> 'SUBMITTED' then perform _err('NOT_PAYABLE', 'Cette demande n’est pas à payer'); end if;
  if not exists (select 1 from tranche_tokens where tranche_id = tr.id and revoked_at is null) then
    perform _err('TOKEN_REVOKED', 'Jeton de la demande révoqué : paiement impossible');
  end if;
  select * into q from fx_quotes where id = p_quote_id for update;
  if not found or q.tranche_id <> tr.id or q.payer_id <> auth.uid() or q.request_amount_minor <> tr.amount_minor or q.request_currency <> t.currency then
    perform _err('QUOTE_INVALID', 'Devis inconnu ou d’une autre demande');
  end if;
  if q.used_at is not null then perform _err('QUOTE_USED', 'Devis déjà utilisé'); end if;
  if q.expires_at <= now() then perform _err('QUOTE_EXPIRED', 'Devis expiré : demandez-en un nouveau'); end if;
  -- Lot C (T5) : frais non fixés : refus hors développement (aucun total inventé).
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

revoke all on function _payment_methods(text) from public, anon, authenticated;
revoke all on function payment_methods(text) from public, anon;
grant execute on function payment_methods(text) to authenticated;
revoke all on function _quote_fees(bigint, text, boolean) from public, anon, authenticated;
revoke all on function get_quote(uuid, text, text) from public, anon;
grant execute on function get_quote(uuid, text, text) to authenticated;
revoke all on function accept_and_pay(uuid, text, uuid) from public, anon;
grant execute on function accept_and_pay(uuid, text, uuid) to authenticated;
