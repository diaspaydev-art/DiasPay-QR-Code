-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 16_v2_tableau.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test du tableau de bord du bureau (refonte v2, T8) : migration 0059. Même format que 15_securite.sql : rôles réels (anon,
-- authenticated), tout est annulé à la fin (ROLLBACK), le résumé échoue au moindre FAIL.
-- Indépendant des données déjà présentes : les comptes sont mesurés avant puis après les données du test, et seul l’écart
-- est vérifié (valeur attendue et valeur obtenue affichées en cas d’échec).
-- Prérequis : 0001 à 0059 appliquées ; mock_mode = true (projet de développement).
begin;
create schema t;
create table t.results (n serial primary key, ok boolean not null, label text not null);
create table t.ids (k text primary key, v uuid not null);
create table t.base (k text primary key, v jsonb not null);   -- mesures prises avant les données du test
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
create function t.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end $$;
create function t.admin() returns void language plpgsql as $$ begin execute 'reset role'; end $$;
create function t.hint(sql text, expected text, label text) returns void language plpgsql as $$
declare h text; m text;
begin
  begin execute sql; exception when others then get stacked diagnostics h = pg_exception_hint, m = message_text; end;
  if h is distinct from expected then raise notice '   attendu %, obtenu % (%)', expected, coalesce(h, 'aucune erreur'), m; end if;
  perform t.check(h is not distinct from expected, label || ' [' || expected || ']');
end $$;
create function t.eq(got jsonb, expected jsonb, label text) returns void language plpgsql as $$
begin
  if got is distinct from expected then raise notice '   attendu %, obtenu %', coalesce(expected::text, 'null'), coalesce(got::text, 'null'); end if;
  perform t.check(got is not distinct from expected, label);
end $$;
-- Écart d’un compte entre la mesure de départ `k` et maintenant (chemin jsonb, valeur absente ou nulle comptée 0).
create function t.delta(k text, now_v jsonb, path text[]) returns jsonb language sql as $$
  select to_jsonb(coalesce((now_v #>> path)::numeric, 0) - coalesce(((select v from t.base where base.k = delta.k) #>> path)::numeric, 0));
$$;
-- Ligne d’une devise dans « settled » (nombre et montant), 0 si absente.
create function t.settled(d jsonb, cur text) returns jsonb language sql as $$
  select coalesce((select jsonb_build_object('count', (e ->> 'count')::numeric, 'amountMinor', (e ->> 'amountMinor')::numeric)
                     from jsonb_array_elements(d -> 'settled') e where e ->> 'currency' = cur),
                  jsonb_build_object('count', 0, 'amountMinor', 0));
$$;
create function t.settled_delta(k text, now_v jsonb, cur text) returns jsonb language sql as $$
  select jsonb_build_object(
    'count', (t.settled(now_v, cur) ->> 'count')::numeric - (t.settled((select v from t.base where base.k = settled_delta.k), cur) ->> 'count')::numeric,
    'amountMinor', (t.settled(now_v, cur) ->> 'amountMinor')::numeric
                   - (t.settled((select v from t.base where base.k = settled_delta.k), cur) ->> 'amountMinor')::numeric);
$$;
create function t.queue(q jsonb, name text) returns jsonb language sql as $$
  select (select e -> 'count' from jsonb_array_elements(q) e where e ->> 'queue' = name);
$$;
create function t.denied(sql text) returns boolean language plpgsql as $$
begin
  begin execute sql; exception when insufficient_privilege then return true; end;
  return false;
end $$;
grant usage on schema t to anon, authenticated;
grant all on all tables in schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

-- Comptes : utilisateur ordinaire (payeur), demandeuse N1, validateur, administrateur.
insert into auth.users(id, phone) values
 ('fff59000-0000-4000-8000-000000000001','33625859001'),
 ('fff59000-0000-4000-8000-000000000002','33625859002'),
 ('fff59000-0000-4000-8000-000000000003','33625859003'),
 ('fff59000-0000-4000-8000-000000000004','33625859004');
update profiles p set full_name = v.n, platform_role = v.r::platform_role, primary_role = v.pr, enrolment_level = v.l
from (values ('fff59000-0000-4000-8000-000000000001'::uuid, 'Paul Test V2', 'USER', 'PAYER', 'N0'),
             ('fff59000-0000-4000-8000-000000000002'::uuid, 'Awa Test V2', 'USER', 'REQUESTER', 'N1'),
             ('fff59000-0000-4000-8000-000000000003'::uuid, 'Validateur V2 (test)', 'VALIDATOR', null, 'N0'),
             ('fff59000-0000-4000-8000-000000000004'::uuid, 'Administrateur V2 (test)', 'ADMIN', null, 'N0')) as v(id, n, r, pr, l)
where p.id = v.id;
-- Second facteur non exigé pendant le test (le jeton de test n’a pas aal2) ; réglage remis par le ROLLBACK.
update app_config set value = 'false' where key = 'require_staff_mfa';

-- ---------- Mesures de départ (avant les données du test) ----------
select t.login('fff59000-0000-4000-8000-000000000003');
insert into t.base values ('val', bo_dashboard()), ('val_health', bo_dashboard(null, null, 'HEALTH'));
select t.admin();
select t.login('fff59000-0000-4000-8000-000000000004');
insert into t.base values ('adm', bo_dashboard()), ('adm_queues', jsonb_build_object('litiges', t.queue(bo_dashboard_queues(), 'litiges')));
select t.admin();

-- Une opération soumise par la demandeuse (scolarité), deux paiements confirmés (XAF et EUR) et un litige ouvert après paiement.
create function t.submit(p_tx uuid, p_by uuid, p_payer text) returns void language plpgsql as $$
declare d jsonb;
begin
  perform t.login(p_by);
  perform save_draft(jsonb_build_object('id', p_tx, 'vertical', 'EDUCATION', 'creatorRole', 'REQUESTER', 'counterpartyPhone', p_payer,
    'amountMinor', '150000', 'currency', 'XAF', 'purpose', 'Scolarité (test V2)', 'planType', 'SINGLE', 'beneficiaryName', 'Inès (test)',
    'desiredDate', to_char(current_date + 3, 'YYYY-MM-DD'),
    'provider', jsonb_build_object('name', 'École V2 (test)', 'invitedPhone', '+237625859009'),
    'tranches', jsonb_build_array(jsonb_build_object('label', 'Scolarité', 'amountMinor', '150000'))));
  d := add_document(p_tx, 'ENROLMENT_CERTIFICATE', p_tx::text || '/ENROLMENT_CERTIFICATE/a.pdf', 'attestation.pdf', 'application/pdf', 1000,
                    encode(extensions.digest(random()::text, 'sha256'), 'hex'));
  perform submit_operation(p_tx);
  perform t.admin();
end $$;
grant execute on function t.submit(uuid, uuid, text) to authenticated;
select t.submit('fff59100-0000-4000-8000-000000000001', 'fff59000-0000-4000-8000-000000000002', '+33625859001');
select t.submit('fff59100-0000-4000-8000-000000000002', 'fff59000-0000-4000-8000-000000000002', '+33625859001');
insert into payment_attempts(tx_id, tranche_id, idempotency_key, provider, method, status, amount_minor, currency, completed_at)
select tr.tx_id, tr.id, 'test-v2-' || tr.id, 'SIMULATED', 'SIMULATED', 'CONFIRMED', 150000, c::currency, now()
  from tranches tr join (values ('fff59100-0000-4000-8000-000000000001'::uuid, 'XAF'), ('fff59100-0000-4000-8000-000000000002'::uuid, 'EUR')) v(tx, c)
    on v.tx = tr.tx_id;
insert into disputes(tx_id, tranche_id, opened_by, reason, reason_code, before_payment)
select tr.tx_id, tr.id, 'fff59000-0000-4000-8000-000000000001', 'Contestation de test V2', 'OTHER', false
  from tranches tr where tr.tx_id = 'fff59100-0000-4000-8000-000000000001';

-- ---------- Forme des fonctions ----------
select t.check((select bool_and(p.prosecdef and p.provolatile = 's' and exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))
                  from pg_proc p where p.pronamespace = 'public'::regnamespace
                   and p.proname in ('bo_dashboard', 'bo_dashboard_queues', 'bo_dashboard_activity', 'bo_dashboard_services', '_dashboard_window')),
  'cinq fonctions : security definer, stable, search_path fixé');
select t.check(not has_function_privilege('anon', 'bo_dashboard(date, date, text)', 'execute')
           and not has_function_privilege('anon', 'bo_dashboard_queues()', 'execute')
           and not has_function_privilege('anon', 'bo_dashboard_activity(integer)', 'execute')
           and not has_function_privilege('anon', 'bo_dashboard_services(date, date)', 'execute'),
  'anon : aucun droit d’exécution sur les quatre fonctions');
select t.check(has_function_privilege('authenticated', 'bo_dashboard(date, date, text)', 'execute')
           and not has_function_privilege('authenticated', '_dashboard_window(date, date)', 'execute')
           and not has_function_privilege('anon', '_dashboard_window(date, date)', 'execute'),
  'authenticated : exécution des fonctions publiques ; _dashboard_window réservée aux fonctions');
select t.check((select count(*) from pg_indexes where schemaname = 'public' and indexname in ('audit_log_event_created',
                  'payment_attempts_status_completed', 'payment_attempts_created', 'request_messages_kind_created',
                  'enrolment_events_event_created', 'disputes_status')) = 6, 'six index des filtres par date');
select t.check((select value from app_config where key = 'dashboard_timezone') = 'Africa/Douala'
           and (select value from app_config where key = 'dashboard_max_days') = '92', 'réglages : fuseau Africa/Douala, plafond 92 jours');

-- ---------- anon ----------
select t.anon();
select t.check(t.denied($$select bo_dashboard()$$) and t.denied($$select bo_dashboard_queues()$$)
           and t.denied($$select bo_dashboard_activity()$$) and t.denied($$select bo_dashboard_services()$$), 'anon : les quatre appels refusés (droit)');
select t.admin();

-- ---------- Authentifié non personnel ----------
select t.login('fff59000-0000-4000-8000-000000000001');
select t.hint($$select bo_dashboard()$$, 'VALIDATOR_ONLY', 'utilisateur ordinaire : bo_dashboard refusé');
select t.hint($$select bo_dashboard_queues()$$, 'VALIDATOR_ONLY', 'utilisateur ordinaire : bo_dashboard_queues refusé');
select t.hint($$select bo_dashboard_activity()$$, 'VALIDATOR_ONLY', 'utilisateur ordinaire : bo_dashboard_activity refusé');
select t.hint($$select bo_dashboard_services()$$, 'VALIDATOR_ONLY', 'utilisateur ordinaire : bo_dashboard_services refusé');
select t.admin();

-- ---------- Validateur (sans droit sur les litiges) ----------
select t.login('fff59000-0000-4000-8000-000000000003');
select t.check(bo_dashboard() ->> 'disputes' is null, 'validateur : indicateurs des litiges nuls (comme bo_disputes, réservé aux administrateurs)');
select t.check((select e ->> 'count' from jsonb_array_elements(bo_dashboard_queues()) e where e ->> 'queue' = 'litiges') is null,
  'validateur : file des litiges sans compte');
select t.check(jsonb_array_length(bo_dashboard() -> 'series') = 14 and (bo_dashboard() -> 'period' ->> 'days')::int = 14,
  'période par défaut : 14 jours, une valeur par jour');
select t.eq(t.delta('val', bo_dashboard(), '{submitted}'), '2', 'demandes soumises : +2 (écart avant / après le test)');
select t.eq(t.delta('val', bo_dashboard(), '{paymentsConfirmed}'), '2', 'paiements confirmés : +2 (écart avant / après le test)');
select t.eq(jsonb_build_object('EUR', t.settled_delta('val', bo_dashboard(), 'EUR'), 'XAF', t.settled_delta('val', bo_dashboard(), 'XAF')),
            '{"EUR": {"count": 1, "amountMinor": 150000}, "XAF": {"count": 1, "amountMinor": 150000}}',
            'montant réglé : une ligne par devise, +1 paiement de 150000 en EUR et +1 en XAF, jamais additionnées');
select t.eq(bo_dashboard(null, null, 'HEALTH') -> 'settled', (select v -> 'settled' from t.base where k = 'val_health'),
            'filtre par module : santé, montant réglé inchangé (le test paie en scolarité)');
select t.hint($$select bo_dashboard(current_date, current_date - 1)$$, 'PERIOD_INVALID', 'période inversée refusée');
select t.hint($$select bo_dashboard(current_date - 100, current_date)$$, 'PERIOD_INVALID', 'période au-delà du plafond refusée');
select t.check((bo_dashboard_services() ->> 'mockMode') is not null and (bo_dashboard_services() -> 'auditChain' ->> 'checked')::int >= 2
           and (bo_dashboard_services() -> 'auditChain' ->> 'invalid')::int = 0, 'services : mode simulé, chaîne du journal vérifiée et intacte');
select t.check(jsonb_array_length(bo_dashboard_activity(5)) between 1 and 5
           and not (bo_dashboard_activity(5) -> 0 ? 'payload'), 'activité : 5 lignes au plus, sans contenu détaillé');
select t.admin();

-- ---------- Administrateur ----------
select t.login('fff59000-0000-4000-8000-000000000004');
select t.eq(jsonb_build_object('open', t.delta('adm', bo_dashboard(), '{disputes,open}'),
                                'openAfterPayment', t.delta('adm', bo_dashboard(), '{disputes,openAfterPayment}')),
            '{"open": 1, "openAfterPayment": 1}', 'administrateur : litiges ouverts +1, dont après paiement +1');
select t.eq(t.delta('adm_queues', jsonb_build_object('litiges', t.queue(bo_dashboard_queues(), 'litiges')), '{litiges}'), '1',
            'administrateur : file des litiges comptée, +1');
select t.admin();

-- ---------- Fuseau ----------
update app_config set value = 'Pas/Un_Fuseau' where key = 'dashboard_timezone';
select t.login('fff59000-0000-4000-8000-000000000003');
select t.check(bo_dashboard() -> 'period' ->> 'timezone' = 'Africa/Douala', 'fuseau inconnu : repli sur Africa/Douala');
select t.admin();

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
