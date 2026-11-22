-- Lot E (T2) : vente d’un commerçant et QR de présentation (critères M-01, M-06 ; décisions 1 à 3 du lot E).
--
-- 1. Module RETAIL (« Achat en magasin ») : règlement direct, une demande, aucun bénéficiaire, aucune pièce. Fermé à
--    l’assistant « Nouvelle demande » (enabled = false : submit_operation répond VERTICAL_UNAVAILABLE) ; une
--    vente ne naît que par create_sale. Le client l’écarte aussi de la liste des types de besoin.
-- 2. create_sale(p_amount_minor, p_detail, p_payer_phone) : commerçant de niveau N2 au moins (K8 : tout compte N2, sans rôle
--    distinct ; ENROLMENT_REQUIRED en dessous), montant en francs CFA, détail obligatoire, payeur désigné facultatif (jamais
--    soi-même : SELF_PAYER). La vente est soumise aussitôt (demande SUBMITTED, TrustToken) et son premier QR de présentation
--    est émis par issue_presentation_token (empreinte seule, usage unique, durée presentation_token_ttl_seconds : 90 s en
--    développement, paramètre ouvert 2). Le renouvellement reste issue_presentation_token (l’ancien jeton est révoqué).

insert into request_modules(code, label_fr, label_en, description_fr, description_en, enabled, wave, release_mode, contest_hours,
                            dual_validation, platform_review, multiple_payers, required_documents, display_order, settlement_mode,
                            request_expiry_days, beneficiary_mode)
values ('RETAIL', 'Achat en magasin', 'In-store purchase', 'Vente d’un commerçant vérifié, payée en magasin',
        'Sale by a verified merchant, paid in store', false, 1, 'PROVIDER_CONFIRM', 48, false, 'NEVER', false, '[]'::jsonb, 99, 'DIRECT',
        null, 'NONE')
on conflict (code) do nothing;

create or replace function create_sale(p_amount_minor bigint, p_detail text, p_payer_phone text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles; v_uid uuid := auth.uid(); v_id uuid := gen_random_uuid(); v_detail text; v_payer_user uuid; tr tranches; v_qr jsonb;
begin
  perform _require_phone();
  perform _require_user();
  select * into me from profiles where id = v_uid;
  perform _require_enrolment(me, 'PROVIDER');
  if p_amount_minor is null or p_amount_minor <= 0 then perform _err('VALIDATION', 'Montant de la vente requis'); end if;
  if coalesce(length(trim(p_detail)), 0) < 3 or length(trim(p_detail)) > 200 then perform _err('VALIDATION', 'Détail de la vente : 3 à 200 caractères'); end if;
  v_detail := trim(p_detail);
  if nullif(trim(coalesce(p_payer_phone, '')), '') is not null then
    if not _valid_phone(p_payer_phone) then perform _err('PHONE_INVALID', 'Numéro du payeur invalide'); end if;
    v_payer_user := _user_by_phone(p_payer_phone);
    if _norm_phone(p_payer_phone) = _norm_phone(me.phone) or v_payer_user = v_uid then
      perform _err('SELF_PAYER', 'Vous ne pouvez pas être le payeur de votre propre vente');
    end if;
  end if;
  insert into transactions(id, vertical, purpose, amount_minor, currency, status, created_by, provider_name, plan_type, settlement_mode)
  values (v_id, 'RETAIL', v_detail, p_amount_minor, 'XAF', 'DRAFT', v_uid, coalesce(nullif(trim(me.full_name), ''), ''), 'SINGLE', 'DIRECT');
  insert into transaction_parties(tx_id, user_id, role) values (v_id, v_uid, 'PROVIDER');
  if nullif(trim(coalesce(p_payer_phone, '')), '') is not null then
    insert into transaction_parties(tx_id, user_id, role, invited_phone)
    values (v_id, v_payer_user, 'PAYER', case when v_payer_user is null then '+' || _norm_phone(p_payer_phone) end);
  end if;
  insert into tranches(tx_id, seq, label, amount_minor, release_mode, contest_hours)
  values (v_id, 1, v_detail, p_amount_minor, 'PROVIDER_CONFIRM', 48) returning * into tr;
  perform _activate_operation(v_id, v_uid, 'SALE_CREATED', jsonb_build_object('module', 'RETAIL'));
  select * into tr from tranches where id = tr.id;
  if tr.status <> 'SUBMITTED' then perform _err('NOT_PAYABLE', 'La vente n’a pas pu être ouverte'); end if;
  v_qr := issue_presentation_token(tr.id);
  return jsonb_build_object('txId', v_id, 'trancheId', tr.id, 'amountMinor', p_amount_minor, 'currency', 'XAF', 'detail', v_detail,
                            'qr', v_qr);
end $$;

revoke all on function create_sale(bigint, text, text) from public, anon;
grant execute on function create_sale(bigint, text, text) to authenticated;
