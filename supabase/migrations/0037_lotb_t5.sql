-- Lot B (T5) : numéro de téléphone vérifié exigé pour agir comme partie (critères C-06, C-07, C-08 du livrable 13).
--
--  1. _phone_verified(uid) : le profil porte un numéro. profiles.phone n’est écrit que par handle_new_user (inscription
--     par SMS) et par handle_user_phone_change (numéro vérifié par Supabase Auth, 0025) ; guard_profile interdit au
--     titulaire de le modifier. Un compte créé par e-mail, Google ou Apple n’en a pas tant que l’étape du téléphone
--     n’est pas faite.
--  2. _require_phone(p_staff_exempt) : si app_config.require_phone = 'true' (0036), PHONE_REQUIRED pour un utilisateur
--     connecté sans numéro. Avec p_staff_exempt, un validateur ou un administrateur (comptes du personnel, connectés par
--     e-mail sans numéro) passe : transition_tx, revoke_token et reissue_token servent aussi au personnel.
--  3. La garde est ajoutée en tête des 28 fonctions où l’utilisateur agit comme partie (liste du relevé T1, validée par
--     Jean-Baptiste le 21 novembre 2026, plus request_info, revoke_token et reissue_token : actions du payeur ou de
--     l’initiateur oubliées dans le relevé). Consulter reste possible (lectures, get_*, resolve_*, my_enrolment) ; les
--     retraits sur ses propres brouillons aussi (delete_draft, remove_document) ; le personnel et la démonstration ne
--     sont pas gardés. Corps des fonctions recopiés à l’identique depuis le projet de développement
--     (pg_get_functiondef, 21 novembre 2026), seule la ligne « perform _require_phone(…) » est ajoutée.
--  4. Numéro ajouté après coup (compte créé par e-mail, Google ou Apple) : handle_user_phone_change rattache désormais
--     les invitations en attente (transaction_parties) et les fiches de prestataire (providers) comme à l’inscription
--     (_attach_invitations, 0005), et refuse un numéro déjà porté par un autre profil (PHONE_UNAVAILABLE, sans rien
--     révéler de l’autre compte). Supabase Auth refuse déjà un numéro identique (phone_exists) ; l’index normalisé
--     (profiles_phone_norm_key, 0025) couvre deux écritures d’un même numéro.
-- Codes : PHONE_REQUIRED, PHONE_UNAVAILABLE (docs/error-codes.md). Tests : supabase/tests/09_lotb.sql (section T5).

create or replace function _phone_verified(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select _norm_phone(phone) is not null from profiles where id = p_uid), false)
$$;

create or replace function _require_phone(p_staff_exempt boolean default false) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;   -- _require_user répond NOT_AUTHENTICATED
  if coalesce((select value from app_config where key = 'require_phone'), 'true') <> 'true' then return; end if;
  if p_staff_exempt and is_validator() then return; end if;
  if not _phone_verified(auth.uid()) then
    perform _err('PHONE_REQUIRED', 'Un numéro de téléphone vérifié est requis pour cette action');
  end if;
end $$;
revoke all on function _phone_verified(uuid), _require_phone(boolean) from public, anon, authenticated;

-- Rattachement d’un numéro vérifié à un compte (inscription par SMS ou numéro ajouté après coup).
create or replace function _attach_phone(p_uid uuid, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if _norm_phone(p_phone) is null then return; end if;
  update transaction_parties set user_id = p_uid
   where user_id is null and _norm_phone(invited_phone) = _norm_phone(p_phone);
  update providers set user_id = p_uid where user_id is null and _norm_phone(phone) = _norm_phone(p_phone);
end $$;
revoke all on function _attach_phone(uuid, text) from public, anon, authenticated;

create or replace function _attach_invitations() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform _attach_phone(new.id, new.phone);
  return new;
end $$;

-- Numéro vérifié recopié depuis auth.users (seul flux légitime), puis invitations rattachées. Numéro déjà porté par un
-- autre profil : refusé (la mise à jour d’auth.users est annulée), sans nommer l’autre compte.
create or replace function handle_user_phone_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.phone is not distinct from old.phone then return new; end if;
  if _norm_phone(new.phone) is not null
     and exists (select 1 from profiles where id <> new.id and _norm_phone(phone) = _norm_phone(new.phone)) then
    raise exception using errcode = 'P0001', message = 'Ce numéro ne peut pas être ajouté à ce compte', hint = 'PHONE_UNAVAILABLE';
  end if;
  update profiles set phone = new.phone where id = new.id and phone is distinct from new.phone;
  perform _attach_phone(new.id, new.phone);
  return new;
end $$;
revoke all on function handle_user_phone_change() from public, anon, authenticated;

-- ---------- Garde PHONE_REQUIRED en tête des fonctions où l’utilisateur agit comme partie ----------

-- save_draft
CREATE OR REPLACE FUNCTION public.save_draft(p_draft jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid; v_id uuid; t transactions; v_role tx_role; v_vertical text; v_amount bigint; v_purpose text;
  v_currency text; v_date date; v_plan text; v_prov jsonb; v_prov_row providers; v_prov_user uuid; v_prov_name text;
  v_prov_phone text; v_payer_phone text; v_payer_user uuid; v_creator text; me profiles; rule release_rules; it jsonb; n int := 0;
  v_bmode text; v_bname text; v_bref text;
begin
  perform _require_phone();   -- lot B (T5)
  v_uid := _require_user();
  begin v_id := (p_draft->>'id')::uuid; exception when others then perform _err('VALIDATION', 'Identifiant de brouillon invalide'); end;
  if v_id is null then perform _err('VALIDATION', 'Identifiant de brouillon manquant'); end if;
  v_vertical := p_draft->>'vertical';
  if v_vertical is null or not exists (select 1 from request_modules where code = v_vertical) then
    perform _err('VALIDATION', 'Type de besoin manquant ou inconnu');
  end if;
  -- X6 (K13) : bénéficiaire selon le module ; référence minimale (code ou initiales), jamais un nom pour REFERENCE_ONLY.
  select beneficiary_mode into v_bmode from request_modules where code = v_vertical;
  v_bname := nullif(trim(coalesce(p_draft->>'beneficiaryName', '')), '');
  v_bref := nullif(upper(trim(coalesce(p_draft->>'beneficiaryReference', ''))), '');
  if v_bmode <> 'NAME' then
    if v_bname is not null then perform _err('BENEFICIARY_NAME_NOT_ALLOWED', 'Ce type de besoin n’enregistre pas le nom du bénéficiaire'); end if;
    if v_bmode = 'NONE' then v_bref := null;
    elsif v_bref is not null and v_bref !~ '^[A-Z0-9][A-Z0-9./-]{0,15}$' then
      perform _err('BENEFICIARY_REFERENCE_INVALID', 'Référence : code ou initiales, sans espace (16 caractères au plus)');
    end if;
  else
    v_bref := null;
  end if;
  v_creator := nullif(p_draft->>'creatorRole', '');
  if v_creator is not null and v_creator not in ('PAYER','REQUESTER','PROVIDER') then
    perform _err('VALIDATION', 'Rôle du créateur inconnu');
  end if;

  select * into t from transactions where id = v_id for update;
  if found then
    if t.created_by <> v_uid then perform _err('TX_NOT_FOUND', 'Transaction introuvable'); end if;
    if t.status not in ('DRAFT','REJECTED') then perform _err('NOT_EDITABLE', 'Seul un brouillon ou un dossier rejeté se modifie'); end if;
  end if;

  select * into me from profiles where id = v_uid;
  v_role := coalesce(v_creator, case when me.primary_role = 'REQUESTER' then 'REQUESTER' else 'PAYER' end)::tx_role;
  if v_role = 'REQUESTER' then perform _require_enrolment(me, 'REQUESTER'); end if;

  v_amount := case when (p_draft->>'amountMinor') ~ '^[0-9]+$' and (p_draft->>'amountMinor')::bigint > 0
                   then (p_draft->>'amountMinor')::bigint end;
  v_currency := case when p_draft->>'currency' in ('EUR','USD','XAF') then p_draft->>'currency' end;
  v_purpose := case when length(trim(coalesce(p_draft->>'purpose', ''))) between 3 and 500 then trim(p_draft->>'purpose') end;
  v_date := case when (p_draft->>'desiredDate') ~ '^\d{4}-\d{2}-\d{2}$' then (p_draft->>'desiredDate')::date end;
  v_plan := case when p_draft->>'planType' in ('SINGLE','PARTIAL','INSTALLMENTS','RECURRING') then p_draft->>'planType' end;
  v_prov := p_draft->'provider';
  v_payer_phone := nullif(trim(coalesce(p_draft->>'counterpartyPhone', '')), '');
  if v_payer_phone is not null and not _valid_phone(v_payer_phone) then perform _err('PHONE_INVALID', 'Numéro du payeur invalide'); end if;

  if v_role = 'PROVIDER' then
    perform _require_enrolment(me, 'PROVIDER');
    if v_payer_phone is not null and (_norm_phone(v_payer_phone) = _norm_phone(me.phone) or _user_by_phone(v_payer_phone) = v_uid) then
      perform _err('SELF_PAYER', 'Vous ne pouvez pas être le payeur de votre propre demande');
    end if;
    v_prov_name := coalesce(nullif(trim(coalesce(v_prov->>'name', '')), ''), nullif(trim(me.full_name), ''));
  else
    if v_prov is not null and nullif(v_prov->>'id', '') is not null then
      begin select * into v_prov_row from providers where id = (v_prov->>'id')::uuid; exception when others then v_prov_row := null; end;
    end if;
    if v_prov is not null and nullif(v_prov->>'invitedPhone', '') is not null and not _valid_phone(v_prov->>'invitedPhone') then
      perform _err('PHONE_INVALID', 'Numéro du prestataire invalide');
    end if;
    v_prov_name := coalesce(v_prov_row.name, nullif(trim(coalesce(v_prov->>'name', '')), ''));
  end if;

  if t.id is null then
    insert into transactions(id, vertical, purpose, amount_minor, currency, status, created_by, due_date,
                             beneficiary_name, beneficiary_reference, provider_id, provider_name, plan_type, draft_data)
    values (v_id, v_vertical, v_purpose, v_amount, v_currency::currency, 'DRAFT', v_uid, v_date,
            v_bname, v_bref, v_prov_row.id, v_prov_name, v_plan, p_draft - 'documents' - 'id');
  else
    update transactions set vertical = v_vertical, purpose = v_purpose, amount_minor = v_amount, currency = v_currency::currency,
      due_date = v_date, beneficiary_name = v_bname, beneficiary_reference = v_bref,
      provider_id = v_prov_row.id, provider_name = v_prov_name, plan_type = v_plan, draft_data = p_draft - 'documents' - 'id'
    where id = v_id;
  end if;

  delete from transaction_parties where tx_id = v_id;
  insert into transaction_parties(tx_id, user_id, role) values (v_id, v_uid, v_role);
  if v_role in ('REQUESTER','PROVIDER') and v_payer_phone is not null then
    v_payer_user := _user_by_phone(v_payer_phone);
    insert into transaction_parties(tx_id, user_id, role, invited_phone)
    values (v_id, v_payer_user, 'PAYER', case when v_payer_user is null then '+' || _norm_phone(v_payer_phone) end);
  end if;
  if v_role <> 'PROVIDER' then
    v_prov_user := v_prov_row.user_id;
    v_prov_phone := coalesce(v_prov_row.phone, v_prov->>'invitedPhone');
    if v_prov_user is null and v_prov_phone is not null then v_prov_user := _user_by_phone(v_prov_phone); end if;
    if v_prov_user is not null and v_prov_user <> v_uid then
      insert into transaction_parties(tx_id, user_id, role) values (v_id, v_prov_user, 'PROVIDER');
    elsif v_prov_user is null and _valid_phone(v_prov_phone) then
      insert into transaction_parties(tx_id, role, invited_phone) values (v_id, 'PROVIDER', '+' || _norm_phone(v_prov_phone));
    end if;
  end if;

  select * into rule from release_rules where vertical = v_vertical;
  delete from tranches where tx_id = v_id;
  for it in select * from jsonb_array_elements(coalesce(p_draft->'tranches', '[]'::jsonb)) loop
    if (it->>'amountMinor') ~ '^[0-9]+$' and (it->>'amountMinor')::bigint > 0 and length(trim(coalesce(it->>'label', ''))) > 0 then
      n := n + 1;
      insert into tranches(tx_id, seq, label, amount_minor, due_date, release_mode, contest_hours)
      values (v_id, n, trim(it->>'label'), (it->>'amountMinor')::bigint,
              case when (it->>'dueDate') ~ '^\d{4}-\d{2}-\d{2}$' then (it->>'dueDate')::date end, rule.release_mode, rule.contest_hours);
    end if;
  end loop;
  if v_plan = 'RECURRING' and p_draft ? 'recurrence' and (p_draft->'recurrence'->>'installments') ~ '^[0-9]+$'
     and (p_draft->'recurrence'->>'installments')::int between 2 and 60 and (p_draft->'recurrence'->>'startDate') ~ '^\d{4}-\d{2}-\d{2}$' then
    insert into recurrence_plans(tx_id, frequency, installments, start_date)
    values (v_id, (p_draft->'recurrence'->>'frequency')::recurrence_freq, (p_draft->'recurrence'->>'installments')::int,
            (p_draft->'recurrence'->>'startDate')::date)
    on conflict (tx_id) do update set frequency = excluded.frequency, installments = excluded.installments, start_date = excluded.start_date;
  else
    delete from recurrence_plans where tx_id = v_id;
  end if;
  return _draft_json(v_id);
end $function$;

-- add_document
CREATE OR REPLACE FUNCTION public.add_document(p_tx uuid, p_kind text, p_path text, p_name text, p_mime text, p_size integer, p_hash text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t transactions; d documents;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into t from transactions where id = p_tx;
  if not found or not (t.created_by = auth.uid() or is_party(p_tx)) then perform _err('TX_NOT_FOUND', 'Transaction introuvable'); end if;
  if not (t.created_by = auth.uid() or has_role(p_tx,'REQUESTER') or has_role(p_tx,'PAYER')) then
    perform _err('TRANSITION_FORBIDDEN', 'Réservé au payeur ou au demandeur');
  end if;
  if t.status not in ('DRAFT','REJECTED') then perform _err('NOT_EDITABLE', 'Dossier non modifiable'); end if;
  insert into documents(tx_id, kind, storage_path, mime_type, size_bytes, uploaded_by, file_name, content_hash)
  values (p_tx, p_kind, p_path, p_mime, p_size, auth.uid(), p_name, _norm_hash(p_hash)) returning * into d;
  return jsonb_build_object('id', d.id, 'kind', d.kind, 'name', d.file_name, 'mimeType', d.mime_type, 'sizeBytes', d.size_bytes,
                            'status', 'UPLOADED', 'storagePath', d.storage_path, 'contentHash', d.content_hash,
                            'uploadedAt', to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
end $function$;

-- submit_operation
CREATE OR REPLACE FUNCTION public.submit_operation(p_tx uuid)
 RETURNS transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t transactions; total bigint; missing text; v_review jsonb; v_mode settlement_mode;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into t from transactions where id = p_tx for update;
  if not found or not (t.created_by = auth.uid() or is_party(p_tx)) then perform _err('TX_NOT_FOUND', 'Transaction introuvable'); end if;
  if t.status <> 'DRAFT' then perform _err('TRANSITION_UNKNOWN', format('Transition %s -> soumission inconnue', t.status)); end if;
  if not _is_initiator(p_tx) then perform _err('INITIATOR_ONLY', 'Réservé à l’initiateur de la demande'); end if;
  -- Lot X-C (T3) : l’initiateur d’un brouillon est toujours son créateur (0014) ; toute autre valeur est une falsification.
  if t.initiator_id is distinct from t.created_by then
    perform _err('INITIATOR_MISMATCH', 'Initiateur incohérent avec le créateur du dossier');
  end if;
  perform _check_initiator_level(p_tx);
  if not exists (select 1 from request_modules where code = t.vertical and enabled) then
    perform _err('VERTICAL_UNAVAILABLE', 'Ce type de besoin n’est pas encore ouvert');
  end if;
  if t.purpose is null or t.amount_minor is null or t.currency is null then perform _err('VALIDATION', 'Dossier incomplet'); end if;
  -- Lot X-C (T3) : même règle qu’à l’enregistrement (K13) — le nom du bénéficiaire n’existe que si le module le prévoit.
  if (select beneficiary_mode from request_modules where code = t.vertical) <> 'NAME' and t.beneficiary_name is not null then
    perform _err('BENEFICIARY_NAME_NOT_ALLOWED', 'Ce type de besoin n’enregistre pas le nom du bénéficiaire');
  end if;
  if (select beneficiary_mode from request_modules where code = t.vertical) = 'REFERENCE_ONLY' and t.beneficiary_reference is null then
    perform _err('BENEFICIARY_REFERENCE_REQUIRED', 'Référence du bénéficiaire requise (code ou initiales)');
  end if;
  if not exists (select 1 from transaction_parties where tx_id = p_tx and role = 'PAYER') then
    perform _err('VALIDATION', 'Téléphone du payeur requis');
  end if;
  select sum(amount_minor) into total from tranches where tx_id = p_tx;
  if total is null then perform _err('PLAN_EMPTY', 'Au moins une tranche est requise'); end if;
  if total <> t.amount_minor then
    perform _err('PLAN_SUM_MISMATCH', format('La somme des tranches (%s) doit égaler le montant total (%s)', total, t.amount_minor),
                 json_build_object('sum', total, 'total', t.amount_minor, 'gap', t.amount_minor - total)::text);
  end if;
  if not exists (select 1 from documents where tx_id = p_tx and tranche_id is null and deleted_at is null) then
    perform _err('TX_NO_DOCUMENT', 'Au moins une pièce justificative est requise');
  end if;
  select rd.kind into missing from required_documents rd
   where rd.vertical = t.vertical and rd.required
     and not exists (select 1 from documents d where d.tx_id = p_tx and d.kind = rd.kind and d.tranche_id is null and d.deleted_at is null)
   order by rd.kind limit 1;
  if missing is not null then perform _err('DOCUMENT_REQUIRED', 'Pièce obligatoire manquante', missing); end if;

  -- Lot X-C (T3) : le mode de règlement est celui du module au moment de la soumission (recalculé, jamais fourni).
  v_mode := coalesce((select settlement_mode from request_modules where code = t.vertical), 'DIRECT');
  update transactions set reject_reason = null, settlement_mode = v_mode where id = p_tx;
  v_review := _platform_review(p_tx);
  if (v_review->>'review')::boolean then
    return _set_tx_status(p_tx, 'PENDING_REVIEW', auth.uid(), 'STATUS_CHANGE', jsonb_build_object('review', v_review));
  end if;
  return _activate_operation(p_tx, auth.uid(), 'AUTO_ACTIVATED', jsonb_build_object('mode', v_review->>'mode'));
end $function$;

-- create_tranches
CREATE OR REPLACE FUNCTION public.create_tranches(p_tx uuid, p_items jsonb)
 RETURNS SETOF tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t transactions; rule release_rules; it jsonb; n int := 0;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into t from transactions where id = p_tx;
  if not found or not (t.created_by = auth.uid() or is_party(p_tx)) then perform _err('TX_NOT_FOUND', 'Transaction introuvable'); end if;
  if t.status not in ('DRAFT','REJECTED') then perform _err('NOT_EDITABLE', 'Plan de paiement non modifiable'); end if;
  if not (has_role(p_tx,'REQUESTER') or has_role(p_tx,'PAYER')) then perform _err('TRANSITION_FORBIDDEN', 'Réservé au payeur ou au demandeur'); end if;
  select * into rule from release_rules where vertical = t.vertical::text;
  if not found then perform _err('VALIDATION', format('Aucune règle de déblocage pour %s', t.vertical)); end if;
  delete from tranches where tx_id = p_tx;
  for it in select * from jsonb_array_elements(p_items) loop
    if coalesce((it->>'amount_minor')::bigint, 0) <= 0 then perform _err('PLAN_BAD_AMOUNT', 'Chaque tranche doit avoir un montant positif'); end if;
    n := n + 1;
    insert into tranches(tx_id, seq, label, amount_minor, due_date, release_mode, contest_hours)
    values (p_tx, n, it->>'label', (it->>'amount_minor')::bigint, nullif(it->>'due_date','')::date, rule.release_mode, rule.contest_hours);
  end loop;
  return query select * from tranches where tx_id = p_tx order by seq;
end $function$;

-- generate_recurring_tranches
CREATE OR REPLACE FUNCTION public.generate_recurring_tranches(p_tx uuid, p_freq recurrence_freq, p_n integer, p_start date, p_label text DEFAULT 'Échéance'::text)
 RETURNS SETOF tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t transactions; base bigint; items jsonb := '[]'::jsonb; i int; step interval; amt bigint;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into t from transactions where id = p_tx;
  if not found or not (t.created_by = auth.uid() or is_party(p_tx)) then perform _err('TX_NOT_FOUND', 'Transaction introuvable'); end if;
  if p_n is null or p_n < 2 or p_n > 60 then perform _err('PLAN_BAD_COUNT', 'Le nombre d’échéances doit être entre 2 et 60'); end if;
  if t.amount_minor is null or t.amount_minor / p_n <= 0 then perform _err('PLAN_TOO_SMALL', 'Montant trop faible pour ce nombre d’échéances'); end if;
  step := case p_freq when 'WEEKLY' then interval '1 week' when 'MONTHLY' then interval '1 month' else interval '3 months' end;
  base := t.amount_minor / p_n;
  for i in 1..p_n loop
    amt := case when i = p_n then t.amount_minor - base * (p_n - 1) else base end;
    items := items || jsonb_build_object('label', p_label || ' ' || i, 'amount_minor', amt, 'due_date', (p_start + step * (i-1))::date);
  end loop;
  insert into recurrence_plans(tx_id, frequency, installments, start_date) values (p_tx, p_freq, p_n, p_start)
  on conflict (tx_id) do update set frequency = excluded.frequency, installments = excluded.installments, start_date = excluded.start_date;
  return query select * from create_tranches(p_tx, items);
end $function$;

-- transition_tx
CREATE OR REPLACE FUNCTION public.transition_tx(p_tx uuid, p_to tx_status, p_reason text DEFAULT NULL::text)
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

-- transition_tranche
CREATE OR REPLACE FUNCTION public.transition_tranche(p_tranche uuid, p_to tranche_status, p_reason text DEFAULT NULL::text)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _request_tranche(p_tranche);
  if not exists (select 1 from tranche_transitions where from_status = tr.status and to_status = p_to) then
    perform _err('TRANSITION_UNKNOWN', format('Transition de demande %s -> %s inconnue', tr.status, p_to));
  end if;
  if not exists (select 1 from tranche_transitions where from_status = tr.status and to_status = p_to and role = 'INITIATOR')
     or (tr.status = 'INFO_REQUESTED' and p_to = 'SUBMITTED') then
    perform _err('TRANSITION_FORBIDDEN', 'Utiliser la fonction dédiée (answer_info, request_info, reject_request, paiement)');
  end if;
  if not _is_initiator(tr.tx_id) then perform _err('INITIATOR_ONLY', 'Réservé à l’initiateur de la demande'); end if;
  if p_to = 'SUBMITTED' then return _submit_request(p_tranche, auth.uid()); end if;
  perform _revoke_active_token(p_tranche, 'Demande annulée par l’initiateur', auth.uid());
  return _set_tranche_status(p_tranche, p_to, auth.uid(), 'REQUEST_CANCELLED', jsonb_build_object('reason', p_reason));
end $function$;

-- answer_info
CREATE OR REPLACE FUNCTION public.answer_info(p_tranche uuid, p_message text)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; v_text text; m request_messages;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _request_tranche(p_tranche);
  if not _is_initiator(tr.tx_id) then perform _err('INITIATOR_ONLY', 'Réservé à l’initiateur de la demande'); end if;
  if tr.status <> 'INFO_REQUESTED' then perform _err('TRANSITION_UNKNOWN', format('Transition de demande %s -> SUBMITTED inconnue', tr.status)); end if;
  v_text := _check_message(p_message);
  insert into request_messages(tx_id, tranche_id, author_id, kind, body) values (tr.tx_id, tr.id, auth.uid(), 'INFO_ANSWER', v_text) returning * into m;
  return _set_tranche_status(p_tranche, 'SUBMITTED', auth.uid(), 'INFO_ANSWERED', jsonb_build_object('message_id', m.id));
end $function$;

-- revoke_token
CREATE OR REPLACE FUNCTION public.revoke_token(p_tranche uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; v_id uuid;
begin
  perform _require_phone(true);   -- lot B (T5) : personnel exempté
  tr := _check_token_manager(p_tranche);
  if coalesce(length(trim(p_reason)), 0) < 3 then perform _err('REASON_REQUIRED', 'Motif de révocation obligatoire'); end if;
  v_id := _revoke_active_token(p_tranche, p_reason, auth.uid());
  if v_id is null then perform _err('NO_TOKEN', 'Aucun jeton actif pour cette tranche'); end if;
  return jsonb_build_object('trancheId', tr.id, 'tokenId', v_id, 'revoked', true);
end $function$;

-- reissue_token
CREATE OR REPLACE FUNCTION public.reissue_token(p_tranche uuid, p_reason text DEFAULT 'Réémission du jeton'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; v_old uuid; k tranche_tokens;
begin
  perform _require_phone(true);   -- lot B (T5) : personnel exempté
  tr := _check_token_manager(p_tranche);
  if tr.status = 'DRAFT' then perform _err('NO_TOKEN', 'Demande pas encore soumise : aucun jeton'); end if;
  if _token_reissue_closed(p_tranche) then perform _err('REQUEST_CLOSED', 'Demande terminée : aucun jeton ne peut être réémis'); end if;
  if coalesce(length(trim(p_reason)), 0) < 3 then perform _err('REASON_REQUIRED', 'Motif de réémission obligatoire'); end if;
  v_old := _revoke_active_token(p_tranche, p_reason, auth.uid());
  perform _issue_tranche_token(p_tranche);
  select * into k from tranche_tokens where tranche_id = p_tranche and revoked_at is null;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (tr.tx_id, tr.id, auth.uid(), 'TOKEN_REISSUED', jsonb_build_object('token_id', k.id, 'replaces', v_old));
  return jsonb_build_object('trancheId', tr.id, 'tokenId', k.id,
    'expiresAt', case when k.expires_at is not null then to_char(k.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end);
end $function$;

-- issue_presentation_token
CREATE OR REPLACE FUNCTION public.issue_presentation_token(p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; v_ttl int; v_ref text; k presentation_tokens;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _request_tranche(p_request);
  if not _is_initiator(tr.tx_id) then perform _err('INITIATOR_ONLY', 'Réservé à l’initiateur de la demande'); end if;
  if tr.status <> 'SUBMITTED' then perform _err('NOT_PAYABLE', 'Seule une demande soumise se présente'); end if;
  v_ttl := (select value::int from app_config where key = 'presentation_token_ttl_seconds');
  if v_ttl is null or v_ttl <= 0 then perform _err('NOT_CONFIGURED', 'Durée de vie du jeton de présentation non configurée'); end if;
  update presentation_tokens set revoked_at = now() where tranche_id = p_request and revoked_at is null and claimed_at is null;
  v_ref := replace(gen_random_uuid()::text, '-', '');
  insert into presentation_tokens(tranche_id, token_hash, expires_at, created_by)
  values (p_request, _token_hash(v_ref), now() + make_interval(secs => v_ttl), auth.uid()) returning * into k;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (tr.tx_id, tr.id, auth.uid(), 'PRESENTATION_TOKEN_ISSUED', jsonb_build_object('token_id', k.id, 'expires_at', k.expires_at));
  return jsonb_build_object('reference', v_ref, 'expiresAt', to_char(k.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
end $function$;

-- revoke_presentation_tokens
CREATE OR REPLACE FUNCTION public.revoke_presentation_tokens(p_request uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; n int;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _request_tranche(p_request);
  if not _is_initiator(tr.tx_id) then perform _err('INITIATOR_ONLY', 'Réservé à l’initiateur de la demande'); end if;
  update presentation_tokens set revoked_at = now() where tranche_id = p_request and revoked_at is null and claimed_at is null;
  get diagnostics n = row_count;
  if n > 0 then
    insert into audit_log(tx_id, tranche_id, actor_id, event, payload) values (tr.tx_id, tr.id, auth.uid(), 'PRESENTATION_TOKEN_REVOKED', jsonb_build_object('count', n));
  end if;
  return n;
end $function$;

-- claim_presentation_token
CREATE OR REPLACE FUNCTION public.claim_presentation_token(p_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k presentation_tokens; tr tranches; t transactions; v_payer transaction_parties; v_name text;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  perform _reference_guard();
  select * into k from presentation_tokens where token_hash = _token_hash(p_reference) for update;
  if found then
    select * into tr from tranches where id = k.tranche_id;
    select * into t from transactions where id = tr.tx_id;
    select * into v_payer from transaction_parties where tx_id = t.id and role = 'PAYER' order by user_id nulls last limit 1;
  end if;
  if k.id is null
     or (v_payer.user_id is not null and v_payer.user_id <> auth.uid())
     -- Lot X-C (T5) : payeur invité par téléphone : seul le titulaire du numéro vérifié prend la demande en charge.
     or (v_payer.tx_id is not null and v_payer.user_id is null and _norm_phone(v_payer.invited_phone) is distinct from
         _norm_phone((select phone from profiles where id = auth.uid())))
     or coalesce(t.initiator_id, t.created_by) = auth.uid() then
    perform _reference_failed(p_reference, 'claim_presentation_token');
    return null;
  end if;
  if k.revoked_at is not null then perform _err('TOKEN_REVOKED', 'Ce QR a été révoqué'); end if;
  if k.claimed_at is not null then perform _err('TOKEN_USED', 'Ce QR a déjà été utilisé'); end if;
  if k.expires_at <= now() then perform _err('TOKEN_EXPIRED', 'QR expiré'); end if;
  if tr.status <> 'SUBMITTED' or t.status <> 'ACTIVE' then perform _err('NOT_PAYABLE', 'Cette demande n’est plus présentable'); end if;
  update presentation_tokens set claimed_at = now(), claimed_by = auth.uid() where id = k.id;
  if v_payer.tx_id is null then
    insert into transaction_parties(tx_id, user_id, role) values (t.id, auth.uid(), 'PAYER');
  elsif v_payer.user_id is null then
    update transaction_parties set user_id = auth.uid() where id = v_payer.id;
  end if;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (t.id, tr.id, auth.uid(), 'PRESENTATION_CLAIMED', jsonb_build_object('token_id', k.id));
  select coalesce(nullif(trim(full_name), ''), '') into v_name from profiles where id = coalesce(t.initiator_id, t.created_by);
  return jsonb_build_object('trancheId', tr.id, 'txId', t.id, 'initiatorName', coalesce(v_name, ''), 'amountMinor', tr.amount_minor, 'currency', t.currency);
end $function$;

-- accept_plan
CREATE OR REPLACE FUNCTION public.accept_plan(p_operation uuid)
 RETURNS transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t transactions;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into t from transactions where id = p_operation for update;
  if not found or not (is_party(p_operation) or _is_initiator(p_operation)) then perform _err('TX_NOT_FOUND', 'Transaction introuvable'); end if;
  if not has_role(p_operation, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  if t.status not in ('ACTIVE','SUSPENDED') then perform _err('TX_NOT_ACTIVE', 'L’opération n’est pas active'); end if;
  if t.accepted_at is not null then return t; end if;   -- idempotente
  update transactions set accepted_at = now(), accepted_by = auth.uid() where id = p_operation returning * into t;
  insert into audit_log(tx_id, actor_id, event, payload) values (p_operation, auth.uid(), 'PLAN_ACCEPTED', '{}');
  return t;
end $function$;

-- request_info
CREATE OR REPLACE FUNCTION public.request_info(p_tranche uuid, p_message text)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; v_text text; m request_messages;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _request_tranche(p_tranche);
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  if tr.status <> 'SUBMITTED' then perform _err('TRANSITION_UNKNOWN', format('Transition de demande %s -> INFO_REQUESTED inconnue', tr.status)); end if;
  if _is_initiator(tr.tx_id) then perform _err('TRANSITION_FORBIDDEN', 'Vous êtes l’initiateur de cette demande'); end if;
  if tr.on_hold then perform _err('REQUEST_ON_HOLD', 'Demande suspendue par un litige'); end if;
  v_text := _check_message(p_message);
  insert into request_messages(tx_id, tranche_id, author_id, kind, body) values (tr.tx_id, tr.id, auth.uid(), 'INFO_REQUEST', v_text) returning * into m;
  return _set_tranche_status(p_tranche, 'INFO_REQUESTED', auth.uid(), 'INFO_REQUESTED', jsonb_build_object('message_id', m.id));
end $function$;

-- reject_request
CREATE OR REPLACE FUNCTION public.reject_request(p_tranche uuid, p_reason text)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; v_text text; m request_messages;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _request_tranche(p_tranche);
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  if tr.status not in ('SUBMITTED','INFO_REQUESTED') then
    perform _err('TRANSITION_UNKNOWN', format('Transition de demande %s -> REJECTED inconnue', tr.status));
  end if;
  v_text := _check_message(p_reason);
  insert into request_messages(tx_id, tranche_id, author_id, kind, body) values (tr.tx_id, tr.id, auth.uid(), 'NOTE', v_text) returning * into m;
  perform _revoke_active_token(p_tranche, 'Demande rejetée par le payeur', auth.uid());
  return _set_tranche_status(p_tranche, 'REJECTED', auth.uid(), 'REQUEST_REJECTED', jsonb_build_object('message_id', m.id, 'reason', v_text));
end $function$;

-- mark_received
CREATE OR REPLACE FUNCTION public.mark_received(p_tranche uuid)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into tr from tranches where id = p_tranche for update;
  if not found or not is_party(tr.tx_id) then perform _err('TRANCHE_NOT_FOUND', 'Tranche introuvable'); end if;
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Réservé au payeur'); end if;
  if tr.first_viewed_at is null then
    update tranches set first_viewed_at = now() where id = p_tranche returning * into tr;
    insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
    values (tr.tx_id, tr.id, auth.uid(), 'REQUEST_VIEWED', '{}');
  end if;
  return tr;
end $function$;

-- get_quote
CREATE OR REPLACE FUNCTION public.get_quote(p_request uuid, p_debit_currency text DEFAULT NULL::text, p_method text DEFAULT 'SIMULATED'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; t transactions; v_ttl int; v_debit currency; v_rate numeric; v_source text; v_sim boolean; v_debit_minor bigint;
        v_rates jsonb; v_pair text; v_fees jsonb; v_provider text; q fx_quotes;
begin
  perform _require_phone();   -- lot B (T5)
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
  -- Lot X-C (T6) : une demande échue n’est plus payable, même avant le passage horaire d’expire_due_requests.
  if tr.expires_at is not null and tr.expires_at <= now() and tr.status in ('SUBMITTED','INFO_REQUESTED') then
    perform _err('REQUEST_EXPIRED', 'Demande expirée : elle ne peut plus être payée');
  end if;
  if tr.status <> 'SUBMITTED' then perform _err('NOT_PAYABLE', 'Cette demande n’est pas à payer'); end if;
  if coalesce(p_method, '') not in ('SIMULATED','MOBILE_MONEY','CARD','BANK_TRANSFER') then perform _err('VALIDATION', 'Moyen de paiement inconnu'); end if;
  if p_debit_currency is not null and p_debit_currency not in ('XAF','EUR','USD') then perform _err('VALIDATION', 'Devise inconnue'); end if;
  v_ttl := (select value::int from app_config where key = 'fx_quote_ttl_seconds');
  if v_ttl is null or v_ttl <= 0 then perform _err('NOT_CONFIGURED', 'Durée de vie des devis non configurée'); end if;
  v_debit := coalesce(p_debit_currency, t.currency::text)::currency;
  v_provider := coalesce((select value from app_config where key = 'payment_provider'), 'SIMULATED');
  if v_debit = t.currency then
    v_rate := 1; v_source := 'IDENTITY'; v_sim := v_provider = 'SIMULATED';
    v_debit_minor := tr.amount_minor;
  else
    -- Le partenaire réel ne fournit pas encore de devis (point ouvert 7) : seul le simulateur cote, et le marque.
    if v_provider <> 'SIMULATED' then perform _err('QUOTE_UNAVAILABLE', 'Cotation indisponible pour ces devises'); end if;
    v_rates := coalesce((select value::jsonb from app_config where key = 'simulated_fx_rates'), '{}'::jsonb);
    v_pair := v_debit::text || '/' || t.currency::text;              -- 1 unité débitée = x unités de la demande
    if v_rates ? v_pair then v_rate := 1 / (v_rates->>v_pair)::numeric;
    elsif v_rates ? (t.currency::text || '/' || v_debit::text) then v_rate := (v_rates->>(t.currency::text || '/' || v_debit::text))::numeric;
    else perform _err('QUOTE_UNAVAILABLE', 'Cotation indisponible pour ces devises'); end if;
    v_source := 'SIMULATED'; v_sim := true;
    -- Conversion exacte puis arrondi au supérieur (domaine : convertMinor).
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
  insert into fx_quotes(tx_id, tranche_id, payer_id, request_currency, request_amount_minor, debit_currency, rate, source, simulated, method,
                        debit_amount_minor, fee_service_minor, fee_fx_minor, fee_method_minor, total_debit_minor, expires_at)
  values (t.id, tr.id, auth.uid(), t.currency, tr.amount_minor, v_debit, v_rate, v_source, v_sim, p_method, v_debit_minor,
          (v_fees->>'service')::bigint, (v_fees->>'fx')::bigint, (v_fees->>'method')::bigint,
          v_debit_minor + (v_fees->>'service')::bigint + (v_fees->>'fx')::bigint + (v_fees->>'method')::bigint,
          now() + make_interval(secs => v_ttl))
  returning * into q;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (t.id, tr.id, auth.uid(), 'QUOTE_ISSUED', jsonb_build_object('quote_id', q.id, 'debit_currency', q.debit_currency,
          'total_debit_minor', q.total_debit_minor, 'source', q.source, 'simulated', q.simulated));
  return _quote_json(q);
end $function$;

-- accept_and_pay
CREATE OR REPLACE FUNCTION public.accept_and_pay(p_request uuid, p_idempotency_key text, p_quote_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_key text := trim(coalesce(p_idempotency_key, '')); a payment_attempts; tr tranches; t transactions; q fx_quotes; c contributions;
        v_provider text; v_due bigint;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  if length(v_key) not between 8 and 200 then perform _err('VALIDATION', 'Clé d’idempotence invalide (8 à 200 caractères)'); end if;
  -- Rejeu de la même clé : même résultat, sans nouveau paiement (avant tout autre contrôle).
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
  -- Lot X-C (T6) : une demande échue n’est plus payable, même avant le passage horaire d’expire_due_requests.
  if tr.expires_at is not null and tr.expires_at <= now() and tr.status in ('SUBMITTED','INFO_REQUESTED') then
    perform _err('REQUEST_EXPIRED', 'Demande expirée : elle ne peut plus être payée');
  end if;
  if tr.status <> 'SUBMITTED' then perform _err('NOT_PAYABLE', 'Cette demande n’est pas à payer'); end if;
  -- Lot X-C (T7) : tout paiement est associé au TrustToken actif de la demande (exigence 5.1) ; révoqué ou absent : refusé.
  if not exists (select 1 from tranche_tokens where tranche_id = tr.id and revoked_at is null) then
    perform _err('TOKEN_REVOKED', 'Jeton de la demande révoqué : paiement impossible');
  end if;
  -- Devis : du payeur, pour cette demande et ce montant, non utilisé, non expiré.
  select * into q from fx_quotes where id = p_quote_id for update;
  if not found or q.tranche_id <> tr.id or q.payer_id <> auth.uid() or q.request_amount_minor <> tr.amount_minor or q.request_currency <> t.currency then
    perform _err('QUOTE_INVALID', 'Devis inconnu ou d’une autre demande');
  end if;
  if q.used_at is not null then perform _err('QUOTE_USED', 'Devis déjà utilisé'); end if;
  if q.expires_at <= now() then perform _err('QUOTE_EXPIRED', 'Devis expiré : demandez-en un nouveau'); end if;
  -- Plafond du niveau d’enrôlement du payeur (0020), dans la devise de la demande.
  v_due := tr.amount_minor - coalesce((select sum(amount_minor) from contributions where tranche_id = tr.id and status = 'CONFIRMED'), 0);
  perform _check_payer_limits(auth.uid(), t.currency, v_due);

  insert into contributions(tx_id, tranche_id, payer_id, amount_minor, currency)
  values (t.id, tr.id, auth.uid(), v_due, t.currency) returning * into c;
  v_provider := coalesce((select value from app_config where key = 'payment_provider'), 'SIMULATED');
  insert into payment_attempts(tx_id, tranche_id, contribution_id, quote_id, idempotency_key, provider, method, status, amount_minor, currency,
                               debit_currency, debit_amount_minor, fees_minor, provider_ref, created_by)
  values (t.id, tr.id, c.id, q.id, v_key, v_provider, q.method, 'INITIATED', v_due, t.currency,
          q.debit_currency, q.debit_amount_minor, q.total_debit_minor - q.debit_amount_minor,
          case when v_provider = 'SIMULATED' then 'SIM-' || replace(gen_random_uuid()::text, '-', '') end, auth.uid())
  returning * into a;
  update fx_quotes set used_at = now(), attempt_id = a.id where id = q.id;
  perform _set_tranche_status(tr.id, 'ACCEPTED', auth.uid(), 'REQUEST_ACCEPTED', jsonb_build_object('attempt_id', a.id));
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (tr.tx_id, tr.id, auth.uid(), 'PAYMENT_STARTED', jsonb_build_object('attempt_id', a.id, 'method', a.method, 'provider', a.provider,
          'quote_id', q.id, 'debit_currency', q.debit_currency, 'total_debit_minor', q.total_debit_minor));
  return _attempt_json(a);
end $function$;

-- start_payment
CREATE OR REPLACE FUNCTION public.start_payment(p_tranche uuid, p_idempotency_key text, p_method text DEFAULT 'SIMULATED'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_key text := trim(coalesce(p_idempotency_key, '')); q jsonb;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  if length(v_key) between 8 and 200 and exists (select 1 from payment_attempts where idempotency_key = v_key) then
    return accept_and_pay(p_tranche, v_key, null);
  end if;
  if length(v_key) not between 8 and 200 then perform _err('VALIDATION', 'Clé d’idempotence invalide (8 à 200 caractères)'); end if;
  q := get_quote(p_tranche, null, p_method);
  return accept_and_pay(p_tranche, v_key, (q->>'id')::uuid);
end $function$;

-- approve_release
CREATE OR REPLACE FUNCTION public.approve_release(p_tranche uuid)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _conditional_tranche(p_tranche);
  if not has_role(tr.tx_id, 'PAYER') then perform _err('PAYER_ONLY', 'Seul le payeur peut approuver la libération anticipée'); end if;
  if tr.confirmed_at is null then perform _err('NOT_CONFIRMED', 'La prestation n’est pas encore confirmée'); end if;
  return _set_funds_state(p_tranche, 'RELEASED', auth.uid(), 'FUNDS_RELEASED', jsonb_build_object('trigger', 'PAYER_APPROVAL'));
end $function$;

-- confirm_service
CREATE OR REPLACE FUNCTION public.confirm_service(p_tranche uuid)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _conditional_tranche(p_tranche);
  if tr.release_mode <> 'PAYER_CONFIRM' or not has_role(tr.tx_id, 'PAYER') then
    perform _err('WRONG_CONFIRMER', format('Ce rôle ne peut pas confirmer cette demande (mode %s)', tr.release_mode));
  end if;
  return _confirm_service(tr, auth.uid(), 'SERVICE_CONFIRMED', '{}');
end $function$;

-- confirm_by_reference
CREATE OR REPLACE FUNCTION public.confirm_by_reference(p_ref text, p_device_time timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k tranche_tokens; tr tranches; at_time timestamptz;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  perform _reference_guard();
  k := _party_token(p_ref);
  if k.id is null then perform _err('UNKNOWN_REFERENCE', 'Référence inconnue'); end if;
  select * into k from tranche_tokens where id = k.id for update;
  if k.revoked_at is not null then perform _err('TOKEN_REVOKED', 'Ce QR a été révoqué'); end if;
  select * into tr from tranches where id = k.tranche_id for update;
  if not has_role(tr.tx_id,'PROVIDER') then perform _err('PROVIDER_ONLY', 'Réservé au prestataire'); end if;
  if k.used_at is not null then perform _err('TOKEN_USED', 'Ce QR a déjà été utilisé'); end if;
  at_time := coalesce(p_device_time, now());
  if at_time > now() + interval '5 minutes' then perform _err('DEVICE_TIME_INVALID', 'Heure de l’appareil invalide'); end if;
  if at_time > k.expires_at then perform _err('TOKEN_EXPIRED', 'QR expiré'); end if;
  if (select settlement_mode from transactions where id = tr.tx_id) <> 'CONDITIONAL' then
    perform _err('WRONG_MODE', 'Règlement direct : aucune confirmation par scan');
  end if;
  if tr.status <> 'PAID' or tr.funds_state <> 'HELD' then perform _err('NOT_PAID', format('Demande non payée ou déjà traitée (%s)', tr.status)); end if;
  if tr.release_mode <> 'PROVIDER_CONFIRM' then perform _err('WRONG_MODE', 'Cette demande ne se confirme pas par scan prestataire'); end if;
  update tranche_tokens set used_at = now() where id = k.id;
  return _confirm_service(tr, auth.uid(), 'PROVIDER_SCAN', jsonb_build_object('device_time', at_time, 'offline', p_device_time is not null));
end $function$;

-- submit_evidence
CREATE OR REPLACE FUNCTION public.submit_evidence(p_tranche uuid)
 RETURNS tranches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches;
begin
  perform _require_phone();   -- lot B (T5)
  tr := _conditional_tranche(p_tranche);
  if not has_role(tr.tx_id, 'PROVIDER') then perform _err('PROVIDER_ONLY', 'Réservé au prestataire'); end if;
  if tr.release_mode <> 'EVIDENCE_REVIEW' then perform _err('NO_EVIDENCE_NEEDED', 'Cette demande ne requiert pas de preuve'); end if;
  if not exists (select 1 from documents where tranche_id = p_tranche and deleted_at is null) then perform _err('EVIDENCE_MISSING', 'Déposez au moins une pièce probante'); end if;
  update tranches set evidence_submitted_at = now() where id = p_tranche returning * into tr;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload) values (tr.tx_id, tr.id, auth.uid(), 'EVIDENCE_SUBMITTED', '{}');
  return tr;
end $function$;

-- open_dispute
CREATE OR REPLACE FUNCTION public.open_dispute(p_tranche uuid, p_reason text, p_reason_code text DEFAULT NULL::text)
 RETURNS disputes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tr tranches; d disputes; v_before boolean;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into tr from tranches where id = p_tranche for update;
  if not found or not is_party(tr.tx_id) then perform _err('TRANCHE_NOT_FOUND', 'Tranche introuvable'); end if;
  if not (has_role(tr.tx_id,'PAYER') or has_role(tr.tx_id,'PROVIDER')) then perform _err('NOT_A_PARTY', 'Seuls le payeur et le prestataire ouvrent un litige'); end if;
  if coalesce(length(trim(p_reason)), 0) < 10 then perform _err('REASON_TOO_SHORT', 'Décrivez le problème (10 caractères minimum)'); end if;
  if p_reason_code is not null and p_reason_code not in ('NOT_DELIVERED','INCOMPLETE','WRONG_AMOUNT','OTHER') then perform _err('VALIDATION', 'Motif de litige inconnu'); end if;
  if tr.status in ('SUBMITTED','INFO_REQUESTED','ACCEPTED') then v_before := true;
  elsif tr.status in ('PAID','REFUNDED') then v_before := false;
  else perform _err('DISPUTE_NOT_ALLOWED', format('Litige impossible dans l’état %s', tr.status)); end if;
  if exists (select 1 from disputes where tranche_id = p_tranche and status <> 'RESOLVED') then perform _err('DISPUTE_NOT_ALLOWED', 'Un litige est déjà en cours'); end if;
  insert into disputes(tx_id, tranche_id, opened_by, reason, reason_code, before_payment)
  values (tr.tx_id, p_tranche, auth.uid(), trim(p_reason), p_reason_code, v_before) returning * into d;
  insert into dispute_messages(dispute_id, tx_id, author_id, kind, body) values (d.id, d.tx_id, auth.uid(), 'STATEMENT', trim(p_reason));
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (tr.tx_id, tr.id, auth.uid(), 'DISPUTE_OPENED', jsonb_build_object('dispute_id', d.id, 'before_payment', v_before, 'tranche_status', tr.status));
  if v_before then
    update tranches set on_hold = true where id = p_tranche;
    if (select status from transactions where id = tr.tx_id) = 'ACTIVE' then
      perform _set_tx_status(tr.tx_id, 'SUSPENDED', null, 'OPERATION_SUSPENDED', jsonb_build_object('dispute_id', d.id));
    end if;
  end if;
  return d;
end $function$;

-- respond_dispute
CREATE OR REPLACE FUNCTION public.respond_dispute(p_dispute uuid, p_text text)
 RETURNS disputes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d disputes;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into d from disputes where id = p_dispute for update;
  if not found or not is_party(d.tx_id) then perform _err('NO_OPEN_DISPUTE', 'Litige introuvable'); end if;
  if d.status = 'RESOLVED' then perform _err('NO_OPEN_DISPUTE', 'Litige déjà clos'); end if;
  if d.opened_by = auth.uid() or not (has_role(d.tx_id, 'PAYER') or has_role(d.tx_id, 'PROVIDER')) then
    perform _err('NOT_RESPONDENT', 'Seule la partie adverse répond au litige');
  end if;
  if d.response is not null then perform _err('ALREADY_ANSWERED', 'Une réponse a déjà été donnée'); end if;
  if coalesce(length(trim(p_text)), 0) < 10 then perform _err('REASON_TOO_SHORT', 'Réponse trop courte (10 caractères minimum)'); end if;
  update disputes set response = trim(p_text), responded_by = auth.uid(), responded_at = now(), status = 'IN_MEDIATION' where id = p_dispute returning * into d;
  insert into dispute_messages(dispute_id, tx_id, author_id, kind, body) values (d.id, d.tx_id, auth.uid(), 'RESPONSE', trim(p_text));
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload) values (d.tx_id, d.tranche_id, auth.uid(), 'DISPUTE_ANSWERED', jsonb_build_object('dispute_id', d.id));
  return d;
end $function$;

-- add_dispute_message
CREATE OR REPLACE FUNCTION public.add_dispute_message(p_dispute uuid, p_message text)
 RETURNS disputes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d disputes;
begin
  perform _require_phone();   -- lot B (T5)
  perform _require_user();
  select * into d from disputes where id = p_dispute for update;
  if not found or not is_party(d.tx_id) then perform _err('NO_OPEN_DISPUTE', 'Litige introuvable'); end if;
  if d.status = 'RESOLVED' then perform _err('NO_OPEN_DISPUTE', 'Litige déjà clos'); end if;
  insert into dispute_messages(dispute_id, tx_id, author_id, kind, body) values (d.id, d.tx_id, auth.uid(), 'STATEMENT', _check_message(p_message));
  if d.status = 'AWAITING_RESPONSE' then update disputes set status = 'IN_MEDIATION' where id = p_dispute returning * into d; end if;
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload) values (d.tx_id, d.tranche_id, auth.uid(), 'DISPUTE_MESSAGE', jsonb_build_object('dispute_id', d.id));
  return d;
end $function$;

-- submit_enrolment
CREATE OR REPLACE FUNCTION public.submit_enrolment(p_level text, p_documents jsonb, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid; me profiles; c enrolment_cases; d jsonb; v_kinds text[] := '{}'; v_missing text; v_result text;
begin
  perform _require_phone();   -- lot B (T5)
  v_uid := _require_user();
  select * into me from profiles where id = v_uid for update;
  if p_level not in ('N1','N2','N3') then perform _err('VALIDATION', 'Niveau demandé invalide'); end if;
  if _level_rank(p_level) <= _level_rank(me.enrolment_level) then perform _err('ALREADY_ENROLLED', 'Niveau déjà atteint'); end if;
  if p_level in ('N2','N3') and _level_rank(me.enrolment_level) < 1 then
    perform _err('ENROLMENT_REQUIRED', 'Le niveau N1 du représentant est requis d’abord', json_build_object('required', 'N1', 'current', me.enrolment_level)::text);
  end if;
  if exists (select 1 from enrolment_cases where profile_id = v_uid and status in ('SUBMITTED','IN_REVIEW')) then
    perform _err('ENROLMENT_PENDING', 'Un dossier d’enrôlement est déjà en cours');
  end if;
  if jsonb_typeof(coalesce(p_documents, 'null')) <> 'array' or jsonb_array_length(p_documents) = 0 or jsonb_array_length(p_documents) > 10 then
    perform _err('VALIDATION', 'Pièces du dossier manquantes');
  end if;
  if jsonb_typeof(coalesce(p_data, '{}'::jsonb)) <> 'object' then perform _err('VALIDATION', 'Données du dossier invalides'); end if;
  for d in select * from jsonb_array_elements(p_documents) loop
    if coalesce(d->>'path', '') !~ ('^' || v_uid::text || '/[A-Za-z0-9._/-]{1,200}$') or position('..' in d->>'path') > 0 then
      perform _err('VALIDATION', 'Chemin de pièce invalide');
    end if;
    if d ? 'contentHash' and coalesce(d->>'contentHash', '') !~ '^[0-9a-fA-F]{64}$' then perform _err('HASH_INVALID', 'Empreinte invalide'); end if;
    v_kinds := v_kinds || (d->>'kind');
  end loop;
  select k into v_missing from unnest(_enrolment_required_kinds(p_level)) k where k <> all(v_kinds) limit 1;
  if v_missing is not null then perform _err('DOCUMENT_REQUIRED', 'Pièce obligatoire manquante', v_missing); end if;

  insert into enrolment_cases(profile_id, requested_level, route, data)
  values (v_uid, p_level, case when p_level = 'N3' then 'MANUAL' else 'KYC' end, coalesce(p_data, '{}'::jsonb)) returning * into c;
  begin
    insert into enrolment_documents(case_id, profile_id, kind, storage_path, content_hash, mime_type, size_bytes)
    select c.id, v_uid, x->>'kind', x->>'path', lower(nullif(x->>'contentHash', '')), nullif(x->>'mimeType', ''),
           case when (x->>'sizeBytes') ~ '^[0-9]+$' then (x->>'sizeBytes')::int end
      from jsonb_array_elements(p_documents) x;
  exception when check_violation then perform _err('VALIDATION', 'Type de pièce inconnu');
            when unique_violation then perform _err('VALIDATION', 'Pièce déjà déposée');
  end;
  insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
  values (v_uid, c.id, v_uid, 'CASE_SUBMITTED', jsonb_build_object('level', p_level, 'route', c.route, 'documents', jsonb_array_length(p_documents)));
  -- Adaptateur simulé (mock_mode) : résultat configurable, par le même chemin que l’adaptateur réel.
  if c.route = 'KYC' and _mock_mode() then
    v_result := coalesce((select value from app_config where key = 'kyc_simulated_result'), 'REVIEW');
    c := _apply_kyc(c.id, v_result, 'SIMKYC-' || replace(gen_random_uuid()::text, '-', ''), case when v_result = 'REJECTED' then 'Refus simulé' end, 'SIMULATED');
  end if;
  return _enrolment_json(c);
end $function$;

