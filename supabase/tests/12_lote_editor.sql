-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 12_lote.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test du lot E (vente d’un commerçant, QR de présentation, lecteur du client) : migrations 0053 et suivantes. Même
-- format que 11_lotd.sql : utilisateurs fictifs, rôles réels (authenticated, anon), tout est annulé à la fin (ROLLBACK), le
-- résumé échoue au moindre FAIL. La RLS filtre en silence : un refus est vérifié par la valeur relue. Identifiants des
-- critères du lot E entre crochets (M-01…, T-01…).
-- Prérequis : 0001 à 0053 appliquées, app_config.mock_mode = 'true' (projet de développement).
begin;
create schema t;
create table t.results (n serial primary key, ok boolean not null, label text not null);
create function t.check(ok boolean, label text) returns void language plpgsql security definer as $$
begin
  insert into t.results(ok, label) values (coalesce(ok,false), label);
  raise notice '% : %', case when coalesce(ok,false) then 'PASS' else 'FAIL' end, label;
end $$;
create function t.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $$;
create function t.admin() returns void language plpgsql as $$ begin execute 'reset role'; end $$;
create function t.fails(sql text, label text) returns void language plpgsql as $$
declare ok boolean := false;
begin
  begin execute sql; exception when others then ok := true; end;
  perform t.check(ok, label);
end $$;
create function t.hint(sql text, expected text, label text) returns void language plpgsql as $$
declare h text; m text;
begin
  begin execute sql; exception when others then get stacked diagnostics h = pg_exception_hint, m = message_text; end;
  if h is distinct from expected then raise notice '   attendu %, obtenu % (%)', expected, coalesce(h, 'aucune erreur'), m; end if;
  perform t.check(h is not distinct from expected, label || ' [' || expected || ']');
end $$;
create function t.j(sql text) returns jsonb language plpgsql as $$
declare r jsonb; begin execute sql into r; return r; end $$;
create function t.n_updated(sql text) returns int language plpgsql as $$
declare n int; begin execute sql; get diagnostics n = row_count; return n; end $$;
create function t.ok(sql text, label text) returns void language plpgsql as $$
declare m text;
begin
  begin execute sql; exception when others then get stacked diagnostics m = message_text; end;
  if m is not null then raise notice '   erreur inattendue : %', m; end if;
  perform t.check(m is null, label);
end $$;
create function t.detail(sql text) returns jsonb language plpgsql as $$
declare d text; begin
  begin execute sql; exception when others then get stacked diagnostics d = pg_exception_detail; end;
  return nullif(d, '')::jsonb;
end $$;
create table t.ids (k text primary key, v uuid);
create table t.res (k text primary key, v jsonb);
grant usage on schema t to anon, authenticated;
grant all on all tables in schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;
insert into auth.users(id, phone) values
 ('fee00000-0000-4000-8000-000000000001','33625700001'),   -- client (payeur au comptoir)
 ('fee00000-0000-4000-8000-000000000002','237625700002'),  -- commerçant N2
 ('fee00000-0000-4000-8000-000000000003','237625700003'),  -- commerçant N1 (sous le niveau requis)
 ('fee00000-0000-4000-8000-000000000005','237625700005'),  -- client désigné par son numéro
 ('fee00000-0000-4000-8000-000000000006','33625700006'),   -- étranger
 ('fee00000-0000-4000-8000-000000000007','33625700007');   -- client qui essaie des QR (limite des tentatives)
update profiles set primary_role = 'PAYER', full_name = 'Paul Test E', country = 'FR' where id = 'fee00000-0000-4000-8000-000000000001';
update profiles set primary_role = 'PROVIDER', enrolment_level = 'N2', full_name = 'Boutique E (test)' where id = 'fee00000-0000-4000-8000-000000000002';
update profiles set primary_role = 'PROVIDER', enrolment_level = 'N1', full_name = 'Échoppe N1 (test)' where id = 'fee00000-0000-4000-8000-000000000003';
update profiles set primary_role = 'PAYER', full_name = 'Client désigné E' where id = 'fee00000-0000-4000-8000-000000000005';
select t.check((select value from app_config where key = 'mock_mode') = 'true', 'prérequis : mock_mode = true');
select t.check((select value from app_config where key = 'presentation_token_ttl_seconds') = '90',
  'prérequis : durée de vie du QR = 90 s (développement, paramètre ouvert 2)');

-- Vente du commerçant N2 : renvoie le résultat de create_sale, garde la demande sous p_key.
create function t.sale(p_key text, p_amount bigint default 12500, p_detail text default 'Sac de riz 25 kg', p_payer text default null)
returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform t.login('fee00000-0000-4000-8000-000000000002');
  r := create_sale(p_amount, p_detail, p_payer);
  perform t.admin();
  insert into t.ids values (p_key, (r->>'trancheId')::uuid);
  insert into t.res values (p_key, r);
  return r;
end $$;
grant execute on function t.sale(text, bigint, text, text) to authenticated;
create function t.tr(p_key text) returns uuid language sql as $$ select v from t.ids where k = p_key $$;
create function t.ref(p_key text) returns text language sql as $$ select v->'qr'->>'reference' from t.res where k = p_key $$;
grant execute on function t.tr(text), t.ref(text) to authenticated;

-- ===================== T2 : module RETAIL (0053) =====================
select t.check((select not enabled and settlement_mode = 'DIRECT' and beneficiary_mode = 'NONE' and required_documents = '[]'::jsonb
                  and not multiple_payers from request_modules where code = 'RETAIL'),
  'T2 : module RETAIL : fermé à l’assistant, règlement direct, sans bénéficiaire ni pièce [M-01]');
select t.check(not exists (select 1 from required_documents where vertical = 'RETAIL'), 'T2 : aucune pièce exigée pour une vente');
-- L’assistant « Nouvelle demande » ne peut pas soumettre une vente.
select t.login('fee00000-0000-4000-8000-000000000002');
select save_draft(jsonb_build_object('id', 'fee10000-0000-4000-8000-000000000001', 'vertical', 'RETAIL', 'creatorRole', 'PROVIDER',
  'counterpartyPhone', '+33625700001', 'amountMinor', '5000', 'currency', 'XAF', 'purpose', 'Vente par l’assistant', 'planType', 'SINGLE',
  'tranches', jsonb_build_array(jsonb_build_object('label', 'Vente', 'amountMinor', '5000'))));
select t.hint($$select submit_operation('fee10000-0000-4000-8000-000000000001')$$, 'VERTICAL_UNAVAILABLE',
  'T2 : l’assistant ne soumet pas une vente (module fermé)');
select t.admin();

-- ===================== T2 : create_sale (0053) =====================
select t.check(not has_function_privilege('anon', 'create_sale(bigint,text,text)', 'EXECUTE')
           and has_function_privilege('authenticated', 'create_sale(bigint,text,text)', 'EXECUTE'),
  'T2 : create_sale : aucun droit pour anon');
select t.login('fee00000-0000-4000-8000-000000000003');
select t.hint($$select create_sale(12500, 'Sac de riz 25 kg')$$, 'ENROLMENT_REQUIRED', 'T2 : commerçant N1 : vente refusée (N2 au moins) [M-01]');
select t.login('fee00000-0000-4000-8000-000000000001');
select t.hint($$select create_sale(12500, 'Sac de riz 25 kg')$$, 'ENROLMENT_REQUIRED', 'T2 : compte sans niveau : vente refusée');
select t.login('fee00000-0000-4000-8000-000000000002');
select t.hint($$select create_sale(0, 'Sac de riz 25 kg')$$, 'VALIDATION', 'T2 : montant nul refusé');
select t.hint($$select create_sale(null, 'Sac de riz 25 kg')$$, 'VALIDATION', 'T2 : montant absent refusé');
select t.hint($$select create_sale(12500, '  a ')$$, 'VALIDATION', 'T2 : détail trop court refusé');
select t.hint($$select create_sale(12500, repeat('x', 201))$$, 'VALIDATION', 'T2 : détail trop long refusé');
select t.hint($$select create_sale(12500, 'Sac de riz 25 kg', '+237625700002')$$, 'SELF_PAYER', 'T2 : le commerçant n’est pas son propre client');
select t.hint($$select create_sale(12500, 'Sac de riz 25 kg', '12')$$, 'PHONE_INVALID', 'T2 : numéro du client invalide refusé');
select t.admin();
select t.check(not exists (select 1 from transactions where vertical = 'RETAIL' and created_by = 'fee00000-0000-4000-8000-000000000003'),
  'T2 : aucune vente enregistrée après un refus');

select t.sale('s1');
select t.check((select status = 'ACTIVE' and vertical = 'RETAIL' and settlement_mode = 'DIRECT' and currency = 'XAF' and amount_minor = 12500
                       and plan_type = 'SINGLE' and purpose = 'Sac de riz 25 kg' and provider_name = 'Boutique E (test)'
                       and coalesce(initiator_id, created_by) = 'fee00000-0000-4000-8000-000000000002'
                  from transactions where id = (select tx_id from tranches where id = t.tr('s1'))),
  'T2 : vente soumise aussitôt : opération active, règlement direct, en francs CFA [M-01]');
select t.check((select count(*) = 1 and bool_and(status = 'SUBMITTED' and amount_minor = 12500) from tranches
                 where tx_id = (select tx_id from tranches where id = t.tr('s1'))), 'T2 : une seule demande, soumise');
select t.check((select array_agg(role::text order by role) = array['PROVIDER'] from transaction_parties
                 where tx_id = (select tx_id from tranches where id = t.tr('s1'))), 'T2 : sans payeur désigné : seul le commerçant est partie');
select t.check(exists (select 1 from audit_log where tx_id = (select tx_id from tranches where id = t.tr('s1')) and event = 'SALE_CREATED'),
  'T2 : création journalisée (SALE_CREATED)');
select t.check(t.ref('s1') ~ '^[0-9a-f]{32}$', 'T2 : premier QR émis avec la vente (référence opaque) [M-01]');
select t.check((select (v->'qr'->>'expiresAt')::timestamptz between now() + interval '85 seconds' and now() + interval '95 seconds' from t.res where k = 's1'),
  'T2 : QR valable 90 s (paramètre ouvert 2)');
select t.check((select count(*) = 1 and bool_and(token_hash = _token_hash(t.ref('s1')) and token_hash <> t.ref('s1'))
                  from presentation_tokens where tranche_id = t.tr('s1')),
  'T2 : seule l’empreinte du QR est gardée [M-06]');
select t.check(not exists (select 1 from presentation_tokens p where p.tranche_id = t.tr('s1') and p.token_hash = t.ref('s1')),
  'T2 : la référence en clair n’est jamais stockée');
select t.login('fee00000-0000-4000-8000-000000000002');
select t.check((select e->>'myRole' = 'PROVIDER' from jsonb_array_elements(requester_requests()) e
                 where e->>'txId' = (select v->>'txId' from t.res where k = 's1')), 'T2 : le commerçant suit sa vente (place PROVIDER)');
select t.admin();

-- Prise en charge par le client : nom et montant viennent du serveur.
select t.login('fee00000-0000-4000-8000-000000000002');
select t.check(claim_presentation_token(t.ref('s1')) is null, 'T2 : le commerçant ne prend pas en charge sa propre vente');
select t.login('fee00000-0000-4000-8000-000000000001');
insert into t.res values ('c1', claim_presentation_token(t.ref('s1')));
select t.check((select v->>'initiatorName' = 'Boutique E (test)' and (v->>'amountMinor')::bigint = 12500 and v->>'currency' = 'XAF'
                       and (v->>'trancheId')::uuid = t.tr('s1') from t.res where k = 'c1'),
  'T2 : le client lit le nom du commerçant et le montant venant du serveur [M-02]');
select t.admin();
select t.check(exists (select 1 from transaction_parties where tx_id = (select tx_id from tranches where id = t.tr('s1'))
                         and role = 'PAYER' and user_id = 'fee00000-0000-4000-8000-000000000001'), 'T2 : le client devient payeur de la vente');
select t.login('fee00000-0000-4000-8000-000000000001');
select t.check(payer_request_view(t.tr('s1')) is not null, 'T2 : le client ouvre la demande dans son espace de vérification (lot C)');
select t.hint($$select claim_presentation_token(t.ref('s1'))$$, 'TOKEN_USED', 'T2 : QR déjà utilisé refusé [M-06]');
select t.login('fee00000-0000-4000-8000-000000000006');
select t.check(claim_presentation_token(t.ref('s1')) is null, 'T2 : un tiers ne reprend pas une vente prise en charge');
select t.admin();

-- Renouvellement : l’ancien QR est révoqué, le nouveau est valable.
select t.sale('s2', 8000, 'Pagne wax');
select t.login('fee00000-0000-4000-8000-000000000002');
insert into t.res values ('r2', issue_presentation_token(t.tr('s2')));
select t.admin();
select t.login('fee00000-0000-4000-8000-000000000001');
select t.hint($$select claim_presentation_token(t.ref('s2'))$$, 'TOKEN_REVOKED', 'T2 : ancien QR refusé après renouvellement [M-06]');
select t.check(claim_presentation_token((select v->>'reference' from t.res where k = 'r2'))->>'initiatorName' = 'Boutique E (test)',
  'T2 : QR renouvelé accepté');
select t.admin();

-- QR expiré.
select t.sale('s3', 3000, 'Savon');
update presentation_tokens set expires_at = now() - interval '1 second' where tranche_id = t.tr('s3');
select t.login('fee00000-0000-4000-8000-000000000001');
select t.hint($$select claim_presentation_token(t.ref('s3'))$$, 'TOKEN_EXPIRED', 'T2 : QR expiré refusé [M-06]');
select t.admin();
select t.check(not exists (select 1 from transaction_parties where tx_id = (select tx_id from tranches where id = t.tr('s3')) and role = 'PAYER'),
  'T2 : un QR refusé n’inscrit aucun payeur');

-- Client désigné par son numéro : seul ce client prend la vente en charge.
select t.sale('s4', 4500, 'Huile 5 L', '+237625700005');
select t.check((select user_id = 'fee00000-0000-4000-8000-000000000005' and invited_phone is null from transaction_parties
                 where tx_id = (select tx_id from tranches where id = t.tr('s4')) and role = 'PAYER'),
  'T2 : client désigné : inscrit par son compte, pas par son numéro');
select t.login('fee00000-0000-4000-8000-000000000001');
select t.check(claim_presentation_token(t.ref('s4')) is null, 'T2 : vente désignée : un autre client ne la prend pas en charge');
select t.login('fee00000-0000-4000-8000-000000000005');
select t.check(claim_presentation_token(t.ref('s4'))->>'amountMinor' = '4500', 'T2 : vente désignée : le client désigné la prend en charge');
select t.admin();

-- Client invité (numéro sans compte) : la partie garde le numéro normalisé.
select t.sale('s5', 2000, 'Pain', '+237 6 99 00 00 99');
select t.check((select user_id is null and invited_phone = '+237699000099' from transaction_parties
                 where tx_id = (select tx_id from tranches where id = t.tr('s5')) and role = 'PAYER'),
  'T2 : client sans compte : invité par son numéro normalisé');

-- Refus par le client (motif OTHER, sans précision) : la vente refusée ferme l’opération ; plus aucun QR (TX_NOT_ACTIVE).
select t.sale('s8', 7000, 'Riz 5 kg');
select t.login('fee00000-0000-4000-8000-000000000001');
select claim_presentation_token(t.ref('s8'));
select reject_request(t.tr('s8'), 'OTHER', null);
select t.login('fee00000-0000-4000-8000-000000000002');
insert into t.res select 'm8', e from jsonb_array_elements(requester_requests()) e where e->>'txId' = (select v->>'txId' from t.res where k = 's8');
select t.check((select v->'tranches'->0->>'status' = 'REJECTED' and v->'refusal'->>'reasonCode' = 'OTHER' and v->'refusal'->>'note' is null
                       and v->>'status' <> 'ACTIVE' and v->>'group' = 'DONE' from t.res where k = 'm8'),
  'T4 : vente refusée par le client : vue refusée par le commerçant (OTHER, sans précision), opération fermée [M-05]');
select t.hint($$select issue_presentation_token(t.tr('s8'))$$, 'TX_NOT_ACTIVE', 'T4 : vente refusée : plus aucun QR');
select t.admin();

-- ===================== T5 : sécurité de la prise en charge =====================
create function t.count(sql text) returns int language plpgsql as $$
declare n int; begin begin execute sql into n; exception when others then n := -1; end; return n; end $$;
grant execute on function t.count(text) to authenticated;
select t.sale('s6', 6000, 'Lait en poudre');
-- Avant une prise en charge valide, le client ne lit rien de la vente.
select t.login('fee00000-0000-4000-8000-000000000001');
select t.fails($$select payer_request_view(t.tr('s6'))$$, 'T5 : avant la prise en charge, aucun espace de vérification [M-06]');
select t.check(t.count($$select count(*)::int from tranches where id = t.tr('s6')$$) <= 0
           and t.count($$select count(*)::int from transactions where id = (select v::uuid from (select (r.v->>'txId') v from t.res r where r.k = 's6') x)$$) <= 0,
  'T5 : avant la prise en charge, la vente est invisible (RLS)');
select t.check(t.count($$select count(*)::int from presentation_tokens$$) <= 0, 'T5 : les jetons de présentation ne se lisent pas');
select t.check(not exists (select 1 from jsonb_array_elements(requester_requests()) e where e->>'txId' = (select v->>'txId' from t.res where k = 's6')),
  'T5 : la vente n’est pas dans la lecture du client');
select t.admin();

-- Référence inconnue : réponse nulle (rien sur la vente), échec enregistré sans la référence en clair.
select t.login('fee00000-0000-4000-8000-000000000007');
select t.check(claim_presentation_token(repeat('ab', 16)) is null, 'T5 : référence inconnue : aucune donnée renvoyée');
select t.admin();
select t.check((select count(*) = 1 and bool_and(detail->>'via' = 'claim_presentation_token' and detail->>'prefix' = 'abab'
                                              and position(repeat('ab', 16) in detail::text) = 0)
                  from security_events where user_id = 'fee00000-0000-4000-8000-000000000007' and kind = 'REFERENCE_FAILED'),
  'T5 : échec enregistré (security_events), 4 premiers caractères seulement');
-- Une vente désignée scannée par un autre client : même réponse nulle, échec enregistré.
select t.sale('s7', 1500, 'Bougies', '+237625700005');
select t.login('fee00000-0000-4000-8000-000000000007');
select t.check(claim_presentation_token(t.ref('s7')) is null, 'T5 : autre porteur d’une vente désignée : aucune donnée renvoyée');
select t.admin();
select t.check((select count(*) from security_events where user_id = 'fee00000-0000-4000-8000-000000000007' and kind = 'REFERENCE_FAILED') = 2,
  'T5 : autre porteur : échec enregistré');
-- Limite : au 10e échec dans l’heure, activité suspecte signalée ; ensuite, même un QR valide est refusé sans être consommé.
select t.login('fee00000-0000-4000-8000-000000000007');
select claim_presentation_token(md5(g::text)) from generate_series(1, 8) g;
select t.hint($$select claim_presentation_token(t.ref('s6'))$$, 'TOO_MANY_ATTEMPTS', 'T5 : trop de tentatives : QR valide refusé [M-06]');
select t.admin();
select t.check(exists (select 1 from security_events where user_id = 'fee00000-0000-4000-8000-000000000007' and kind = 'SUSPICIOUS_ACTIVITY'),
  'T5 : activité suspecte signalée au 10e échec');
select t.check((select claimed_at is null from presentation_tokens where token_hash = _token_hash(t.ref('s6'))), 'T5 : le QR refusé n’est pas consommé');
select t.check(not exists (select 1 from transaction_parties where tx_id = (select tx_id from tranches where id = t.tr('s6')) and role = 'PAYER'),
  'T5 : aucun payeur inscrit par un client bloqué');
-- La limite est propre au compte : un autre client prend la vente en charge.
select t.login('fee00000-0000-4000-8000-000000000001');
select t.check(claim_presentation_token(t.ref('s6'))->>'amountMinor' = '6000', 'T5 : la limite d’un compte ne bloque pas les autres');
select t.admin();

-- ===================== Fin =====================
select t.check(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')),
  'aucune fonction du schéma public exécutable par anon');
-- ---------- Résumé (éditeur SQL) ----------
-- Le résultat est rendu par une erreur, toujours levée : elle s’affiche dans l’éditeur et annule tout le test.
do $$
declare total int; bad int; failed text;
begin
  select count(*), count(*) filter (where not ok), string_agg(n || '. ' || label, ' | ' order by n) filter (where not ok)
    into total, bad, failed from t.results;
  if bad > 0 then raise exception 'ECHEC : % vérification(s) sur % : %', bad, total, failed; end if;
  raise exception 'RESULTAT : % vérifications, toutes réussies (test annulé : rien n’est conservé)', total;
end $$;
