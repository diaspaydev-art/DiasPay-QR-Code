-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 11_lotd.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test du lot D (suivi du demandeur, réponse avec pièce, annulation, échéancier, demande d’un prestataire) : migrations
-- 0049 et suivantes. Même format que 10_lotc.sql : utilisateurs fictifs, rôles réels (authenticated, anon), tout est annulé
-- à la fin (ROLLBACK), le résumé échoue au moindre FAIL. La RLS filtre en silence : un refus est vérifié par la valeur
-- relue. Identifiants des critères du livrable 13 entre crochets (S-01…).
-- Prérequis : 0001 à 0049 appliquées, app_config.mock_mode = 'true' (projet de développement).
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
 ('fdd00000-0000-4000-8000-000000000001','33625600001'),   -- payeur
 ('fdd00000-0000-4000-8000-000000000002','237625600002'),  -- prestataire N2
 ('fdd00000-0000-4000-8000-000000000003','237625600003'),  -- prestataire N1 (sous le niveau requis)
 ('fdd00000-0000-4000-8000-000000000006','33625600006'),   -- demandeur N1 (initiateur)
 ('fdd00000-0000-4000-8000-000000000007','33625600007'),   -- validateur non partie
 ('fdd00000-0000-4000-8000-000000000008','33625600008');   -- étranger
update profiles set primary_role = 'REQUESTER', enrolment_level = 'N1', full_name = 'Awa Test D' where id = 'fdd00000-0000-4000-8000-000000000006';
update profiles set primary_role = 'PAYER', full_name = 'Paul Test D', country = 'FR' where id = 'fdd00000-0000-4000-8000-000000000001';
update profiles set primary_role = 'PROVIDER', enrolment_level = 'N2', full_name = 'Clinique D (test)' where id = 'fdd00000-0000-4000-8000-000000000002';
update profiles set primary_role = 'PROVIDER', enrolment_level = 'N1', full_name = 'Cabinet N1 (test)' where id = 'fdd00000-0000-4000-8000-000000000003';
update profiles set platform_role = 'VALIDATOR', full_name = 'Validateur D (test)' where id = 'fdd00000-0000-4000-8000-000000000007';
select t.check((select value from app_config where key = 'mock_mode') = 'true', 'prérequis : mock_mode = true');

create function t.health_request(p_id uuid, p_payer text default '+33625600001', p_due date default current_date + 10) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'vertical', 'HEALTH', 'creatorRole', 'REQUESTER', 'counterpartyPhone', p_payer,
    'amountMinor', '180000', 'currency', 'XAF', 'purpose', 'Soins (test D)', 'beneficiaryReference', 'RM-12',
    'desiredDate', to_char(p_due, 'YYYY-MM-DD'), 'planType', 'SINGLE',
    'provider', jsonb_build_object('name', 'Clinique D (test)', 'invitedPhone', '+237625600002'),
    'tranches', jsonb_build_array(jsonb_build_object('label', 'Soins', 'amountMinor', '180000')))
$$;
grant execute on function t.health_request(uuid, text, date) to authenticated;
create function t.submit_health(p_tx uuid, p_key text, p_payer text default '+33625600001') returns void language plpgsql as $$
begin
  perform t.login('fdd00000-0000-4000-8000-000000000006');
  perform save_draft(t.health_request(p_tx, p_payer));
  perform add_document(p_tx, 'QUOTE', p_tx::text || '/QUOTE/q.pdf', 'devis.pdf', 'application/pdf', 1000, repeat('a', 64));
  perform submit_operation(p_tx);
  perform t.admin();
  insert into t.ids select p_key, id from tranches where tx_id = p_tx;
end $$;
grant execute on function t.submit_health(uuid, text, text) to authenticated;
create function t.tr(p_key text) returns uuid language sql as $$ select v from t.ids where k = p_key $$;
grant execute on function t.tr(text) to authenticated;
-- Entrée de la lecture du demandeur pour une opération.
create function t.mine(p_tx uuid) returns jsonb language sql as $$
  select e from jsonb_array_elements(requester_requests()) e where e->>'txId' = p_tx::text
$$;
grant execute on function t.mine(uuid) to authenticated;

-- ===================== T2 : lecture du demandeur (0049) =====================
select t.submit_health('fdd10000-0000-4000-8000-000000000001', 'a1');
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000001') is not null, 'T2 : l’initiateur voit sa demande');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000001')->>'group' = 'IN_PROGRESS'
           and (t.mine('fdd10000-0000-4000-8000-000000000001')->>'overdue')::boolean = false, 'T2 : soumise, à l’heure : « En cours » [S-01]');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000001')->'payer' = '{"name":"Paul Test D","invited":false}'::jsonb,
  'T2 : payeur par son nom affiché [S-07]');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000001')::text !~ '(33625600001|fdd00000-0000-4000-8000-000000000001)',
  'T2 : ni le numéro ni l’identifiant du payeur');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000001')->'documents'->0->>'kind' = 'QUOTE'
           and t.mine('fdd10000-0000-4000-8000-000000000001')->>'myRole' = 'REQUESTER'
           and exists (select 1 from jsonb_array_elements(t.mine('fdd10000-0000-4000-8000-000000000001')->'timeline') e where e->>'event' = 'REQUEST_SUBMITTED'),
  'T2 : pièces, place dans l’opération, chronologie');
select t.check(not exists (select 1 from jsonb_array_elements(t.mine('fdd10000-0000-4000-8000-000000000001')->'timeline') e
                           where e->>'event' not in ('REQUEST_SUBMITTED','TOKEN_ISSUED','REQUEST_VIEWED','DOCUMENT_VIEWED','INFO_REQUESTED','INFO_ANSWERED',
                             'PLAN_ACCEPTED','REQUEST_ACCEPTED','PAYMENT_STARTED','PAYMENT_SUCCEEDED','PAYMENT_FAILED','REQUEST_PAID','REQUEST_REJECTED',
                             'REQUEST_EXPIRED','TOKEN_REVOKED','TOKEN_REISSUED','DISPUTE_OPENED','DISPUTE_RESOLVED','OPERATION_SUSPENDED','OPERATION_RESUMED',
                             'TX_VALIDATED','TX_CLOSED','DOCUMENT_ADDED')),
  'T2 : chronologie par la liste blanche');
-- La place vient de l’opération : le payeur ne voit pas cette demande dans sa lecture de demandeur ; un étranger rien.
select t.login('fdd00000-0000-4000-8000-000000000001');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000001') is null, 'T2 : le payeur (non initiateur) ne la voit pas ici [S-07]');
select request_info(t.tr('a1'), 'Pouvez-vous joindre le devis signé ?');
select t.login('fdd00000-0000-4000-8000-000000000008');
select t.check(jsonb_array_length(requester_requests()) = 0, 'T2 : un étranger ne voit rien [T-02]');
-- Question en cours : « À traiter ».
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000001')->>'group' = 'TO_DO'
           and t.mine('fdd10000-0000-4000-8000-000000000001')->'question'->>'body' = 'Pouvez-vous joindre le devis signé ?'
           and (t.mine('fdd10000-0000-4000-8000-000000000001')->'question'->>'seq')::int = 1,
  'T2 : question en cours : « À traiter », question visible [S-01]');
select t.admin();
-- Échéance impayée après sa date : « En retard », « À traiter ».
select t.submit_health('fdd10000-0000-4000-8000-000000000002', 'a2');
update tranches set due_date = current_date - 2 where id = t.tr('a2');
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check((t.mine('fdd10000-0000-4000-8000-000000000002')->>'overdue')::boolean
           and (t.mine('fdd10000-0000-4000-8000-000000000002')->'tranches'->0->>'overdue')::boolean
           and t.mine('fdd10000-0000-4000-8000-000000000002')->>'group' = 'TO_DO', 'T2 : échéance en retard : « En retard » et « À traiter » [S-02]');
select t.admin();
-- Payeur invité (numéro sans compte) : « invité », sans nom ni numéro.
select t.submit_health('fdd10000-0000-4000-8000-000000000003', 'a3', '+33625609999');
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000003')->'payer' = '{"invited":true}'::jsonb
           and t.mine('fdd10000-0000-4000-8000-000000000003')::text !~ '33625609999', 'T2 : payeur invité : ni nom ni numéro');
select t.admin();
-- Opération rejetée par la revue du bureau (annulée) : « Terminées », motif visible.
update transactions set status = 'CANCELLED', reject_reason = 'Pièce illisible (test D)' where id = 'fdd10000-0000-4000-8000-000000000003';
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000003')->>'group' = 'DONE'
           and t.mine('fdd10000-0000-4000-8000-000000000003')->>'rejectionReason' = 'Pièce illisible (test D)', 'T2 : rejetée par le bureau : « Terminées », motif visible');
select t.admin();
select t.check(not has_function_privilege('anon', 'requester_requests()', 'execute')
           and not has_function_privilege('authenticated', '_tranche_overdue(tranche_status, date)', 'execute'), 'T2 : droits : rien pour anon ; fonction interne fermée');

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
