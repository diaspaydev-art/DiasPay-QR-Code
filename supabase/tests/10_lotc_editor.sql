-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 10_lotc.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test du lot C (espace de vérification du payeur, décisions, devis, paiement, authentification renforcée) : migrations
-- 0041 et suivantes. Même format que 09_lotb.sql : utilisateurs fictifs, rôles réels (authenticated, anon), tout est
-- annulé à la fin (ROLLBACK), le résumé échoue au moindre FAIL. La RLS filtre en silence : un refus est vérifié par la
-- valeur relue. Identifiants des critères du livrable 13 entre crochets (P-01, D-05…).
-- Prérequis : 0001 à 0041 appliquées, app_config.mock_mode = 'true' (projet de développement).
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
 ('fdc00000-0000-4000-8000-000000000001','33625590001'),   -- payeur
 ('fdc00000-0000-4000-8000-000000000002','237625590002'),  -- établissement (compte rattaché au prestataire)
 ('fdc00000-0000-4000-8000-000000000006','33625590006'),   -- demandeur N1 (initiateur)
 ('fdc00000-0000-4000-8000-000000000007','33625590007'),   -- validateur non partie
 ('fdc00000-0000-4000-8000-000000000008','33625590008');   -- étranger au dossier
update profiles set primary_role = 'REQUESTER', enrolment_level = 'N1', full_name = 'Awa Test C' where id = 'fdc00000-0000-4000-8000-000000000006';
update profiles set primary_role = 'PROVIDER', enrolment_level = 'N3', full_name = 'Collège C (test)' where id = 'fdc00000-0000-4000-8000-000000000002';
update profiles set platform_role = 'VALIDATOR', full_name = 'Validateur C (test)' where id = 'fdc00000-0000-4000-8000-000000000007';
update profiles set full_name = 'Payeur C (test)', country = 'FR' where id = 'fdc00000-0000-4000-8000-000000000001';
select t.check((select value from app_config where key = 'mock_mode') = 'true', 'prérequis : mock_mode = true');

-- Demande santé (DIRECT) du demandeur N1, payeur désigné par son numéro, une pièce avec empreinte.
create function t.health_request(p_id uuid, p_amount bigint default 180000) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'vertical', 'HEALTH', 'creatorRole', 'REQUESTER', 'counterpartyPhone', '+33625590001',
    'amountMinor', p_amount::text, 'currency', 'XAF', 'purpose', 'Soins (test C)', 'beneficiaryReference', 'RM-12',
    'desiredDate', to_char(current_date + 10, 'YYYY-MM-DD'), 'planType', 'SINGLE',
    'provider', jsonb_build_object('name', 'Collège C (test)', 'invitedPhone', '+237625590002'),
    'tranches', jsonb_build_array(jsonb_build_object('label', 'Soins', 'amountMinor', p_amount::text)))
$$;
grant execute on function t.health_request(uuid, bigint) to authenticated;
create function t.submit_health(p_tx uuid, p_key text, p_amount bigint default 180000) returns void language plpgsql as $$
begin
  perform t.login('fdc00000-0000-4000-8000-000000000006');
  perform save_draft(t.health_request(p_tx, p_amount));
  perform add_document(p_tx, 'QUOTE', p_tx::text || '/QUOTE/q.pdf', 'devis.pdf', 'application/pdf', 1000, repeat('c', 64));
  perform submit_operation(p_tx);
  perform t.admin();
  insert into t.ids select p_key, id from tranches where tx_id = p_tx;
end $$;
grant execute on function t.submit_health(uuid, text, bigint) to authenticated;
-- Liste blanche attendue (décision 8 du lot C ; TOKEN_ISSUED, revue de T8 ; DOCUMENT_ADDED, lot D 0050 ; REQUEST_CANCELLED, 0051), écrite ici pour contrôler celle du serveur.
create function t.whitelist() returns text[] language sql immutable as $$
  select array['REQUEST_SUBMITTED','TOKEN_ISSUED','REQUEST_VIEWED','DOCUMENT_VIEWED','DOCUMENT_ADDED','INFO_REQUESTED','INFO_ANSWERED','PLAN_ACCEPTED',
               'REQUEST_ACCEPTED','PAYMENT_STARTED','PAYMENT_SUCCEEDED','PAYMENT_FAILED','REQUEST_PAID','REQUEST_REJECTED',
               'REQUEST_CANCELLED','REQUEST_EXPIRED','TOKEN_REVOKED','TOKEN_REISSUED','DISPUTE_OPENED','DISPUTE_RESOLVED','OPERATION_SUSPENDED',
               'OPERATION_RESUMED','TX_VALIDATED','TX_CLOSED',
               -- Lot F (0054) : événements de témoin, sans contenu (le demandeur ne lit pas la déclaration, décision F).
               'WITNESS_INVITED','WITNESS_ACCEPTED','WITNESS_DECLINED','WITNESS_DECLARED','WITNESS_REMOVED','WITNESS_WAIVED']
$$;
grant execute on function t.whitelist() to authenticated;
create function t.tr(p_key text) returns uuid language sql as $$ select v from t.ids where k = p_key $$;
grant execute on function t.tr(text) to authenticated;
create function t.view(p_key text) returns jsonb language sql as $$ select payer_request_view(t.tr(p_key)) $$;
grant execute on function t.view(text) to authenticated;

-- ===================== T2 : espace de vérification du payeur (0041) =====================
select t.submit_health('fdc10000-0000-4000-8000-000000000001', 'v1');
-- Établissement rattaché à un compte (niveau affiché), pour la lecture qui suit.
insert into providers(id, name, city, verticals, verified, user_id)
values ('fdc20000-0000-4000-8000-000000000001', 'Collège C (test)', 'Yaoundé', array['HEALTH'], true, 'fdc00000-0000-4000-8000-000000000002');
update transactions set provider_id = 'fdc20000-0000-4000-8000-000000000001' where id = 'fdc10000-0000-4000-8000-000000000001';

select t.login('fdc00000-0000-4000-8000-000000000001');
insert into t.res select 'view1', t.view('v1');
select t.check((select v->>'trancheId' from t.res where k = 'view1') = t.tr('v1')::text
           and (select v->>'amountMinor' from t.res where k = 'view1') = '180000' and (select v->>'currency' from t.res where k = 'view1') = 'XAF'
           and (select v->>'purpose' from t.res where k = 'view1') = 'Soins (test C)' and (select v->>'beneficiaryReference' from t.res where k = 'view1') = 'RM-12',
  'T2 : le payeur lit montant, devise, objet et bénéficiaire [P-01]');
select t.check((select v->'requester' from t.res where k = 'view1') = '{"name":"Awa Test C","level":"N1","role":"REQUESTER"}'::jsonb,
  'T2 : identité vérifiée du demandeur : nom, niveau et place, sans identifiant [P-01]');
select t.check((select v->'provider' from t.res where k = 'view1') = '{"name":"Collège C (test)","verified":true,"level":"N3"}'::jsonb,
  'T2 : établissement rattaché à un compte : son niveau (N3)');
select t.check((select v->'token'->>'state' from t.res where k = 'view1') = 'ACTIVE'
           and (select v->'token'->>'reference' from t.res where k = 'view1') ~ '^[0-9a-f]{18}$', 'T2 : référence du TrustToken et son état');
select t.check(jsonb_array_length((select v->'documents' from t.res where k = 'view1')) = 1
           and (select v->'documents'->0->>'kind' from t.res where k = 'view1') = 'QUOTE'
           and (select v->'documents'->0->>'uploadedBy' from t.res where k = 'view1') = 'REQUESTER'
           and (select v->'documents'->0 ? 'viewedAt' from t.res where k = 'view1') = false,
  'T2 : pièce listée (type, déposée par le demandeur), pas encore consultée');
select t.check((select v->'plan'->'tranches'->0->>'id' from t.res where k = 'view1') = t.tr('v1')::text
           and (select v->>'trancheCount' from t.res where k = 'view1') = '1', 'T2 : échéancier (une échéance)');
-- Aucun numéro ni identifiant d’une autre partie dans toute la réponse.
select t.check((select v::text from t.res where k = 'view1') !~ '(33625590006|237625590002|fdc00000-0000-4000-8000-000000000006|fdc00000-0000-4000-8000-000000000002)',
  'T2 : aucun numéro ni identifiant du demandeur ou de l’établissement [P-01]');
select t.admin();

-- Établissement non rattaché : badge « vérifié » seulement, aucun niveau.
update providers set user_id = null where id = 'fdc20000-0000-4000-8000-000000000001';
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check(t.view('v1')->'provider' = '{"name":"Collège C (test)","verified":true}'::jsonb, 'T2 : établissement sans compte : vérifié, sans niveau');
select t.admin();

-- Pièce réutilisée ailleurs : signalée par un nombre, sans rien révéler de l’autre demande [D-05].
select t.submit_health('fdc10000-0000-4000-8000-000000000002', 'v2');
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check((t.view('v1')->'documents'->0->>'reuseCount')::int = 1 and (t.view('v2')->'documents'->0->>'reuseCount')::int = 1,
  'T2 : même empreinte dans une autre demande : nombre de réutilisations = 1 [D-05]');
select t.check(t.view('v1')::text !~ 'fdc10000-0000-4000-8000-000000000002', 'T2 : rien de l’autre demande n’est révélé [D-05]');

-- Consultation journalisée : « consultée » pour ce payeur, libellé « en cours de vérification » [P-02].
select get_document_access((t.view('v1')->'documents'->0->>'id')::uuid);
select t.check(t.view('v1')->'documents'->0 ? 'viewedAt' and t.view('v1') ? 'payerDocumentsViewedAt',
  'T2 : après ouverture : pièce consultée par le payeur, consultation des pièces relevée [P-02]');
select t.check(exists (select 1 from jsonb_array_elements(t.view('v1')->'timeline') e
                       where e->>'event' = 'DOCUMENT_VIEWED' and e->>'actor' = 'YOU' and e->>'documentKind' = 'QUOTE'),
  'T2 : chronologie du payeur : « vous avez consulté le devis »');
-- Chronologie : liste blanche seulement, clés connues, acteur = rôle, jamais un identifiant.
select t.check(not exists (select 1 from jsonb_array_elements(t.view('v1')->'timeline') e where not (e->>'event' = any(t.whitelist()))),
  'T2 : chronologie : uniquement des événements de la liste blanche');
select t.check(not exists (select 1 from jsonb_array_elements(t.view('v1')->'timeline') e, jsonb_object_keys(e) k
                           where k not in ('at','event','trancheId','seq','actor','documentKind'))
           and not exists (select 1 from jsonb_array_elements(t.view('v1')->'timeline') e
                           where e->>'actor' not in ('YOU','PAYER','REQUESTER','PROVIDER','STAFF','SYSTEM')),
  'T2 : chronologie : aucun champ hors liste, acteur toujours un rôle');
select t.check(t.view('v1')->'timeline' = request_timeline('fdc10000-0000-4000-8000-000000000001'), 'T2 : request_timeline = chronologie de la lecture du payeur');
select t.admin();
select t.check(_timeline_events() = t.whitelist(), 'T2 : liste blanche du serveur = liste validée (décision 8)');
create table t.offlist as select distinct event from audit_log where tx_id = 'fdc10000-0000-4000-8000-000000000001' and not (event = any(t.whitelist()));
grant select on t.offlist to authenticated;
select t.check(exists (select 1 from t.offlist), 'T2 : (cadre) le journal du dossier contient des événements hors liste');
select t.login('fdc00000-0000-4000-8000-000000000006');
select t.check(exists (select 1 from jsonb_array_elements(request_timeline('fdc10000-0000-4000-8000-000000000001')) e
                       where e->>'event' = 'DOCUMENT_VIEWED' and e->>'actor' = 'PAYER'),
  'T2 : chronologie du demandeur : la consultation est attribuée au payeur (rôle)');
select t.check(not exists (select 1 from jsonb_array_elements(request_timeline('fdc10000-0000-4000-8000-000000000001')) e where e->>'event' in (select event from t.offlist)),
  'T2 : événements hors liste écartés');
select t.check(exists (select 1 from jsonb_array_elements(request_timeline('fdc10000-0000-4000-8000-000000000001')) e where e->>'event' = 'TOKEN_ISSUED'),
  'T2 : « TrustToken généré » (TOKEN_ISSUED) dans la chronologie (0048)');
select t.hint($$select payer_request_view(t.tr('v1'))$$, 'PAYER_ONLY', 'T2 : autre partie (demandeur) : réservé au payeur');

-- Étranger : même réponse qu’une demande inexistante [T-02].
select t.login('fdc00000-0000-4000-8000-000000000008');
select t.hint($$select payer_request_view(t.tr('v1'))$$, 'TRANCHE_NOT_FOUND', 'T2 : étranger au dossier : introuvable [T-02]');
select t.hint($$select payer_request_view(gen_random_uuid())$$, 'TRANCHE_NOT_FOUND', 'T2 : demande inexistante : même réponse [T-02]');
select t.hint($$select request_timeline('fdc10000-0000-4000-8000-000000000001')$$, 'TX_NOT_FOUND', 'T2 : chronologie d’un dossier étranger : introuvable');

-- audit_log : plus de lecture directe pour les parties ; le personnel la garde.
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check((select count(*) from audit_log where tx_id = 'fdc10000-0000-4000-8000-000000000001') = 0, 'T2 : le payeur ne lit plus audit_log directement');
select t.login('fdc00000-0000-4000-8000-000000000006');
select t.check((select count(*) from audit_log where tx_id = 'fdc10000-0000-4000-8000-000000000001') = 0, 'T2 : le demandeur ne lit plus audit_log directement');
select t.login('fdc00000-0000-4000-8000-000000000007');
select t.check((select count(*) from audit_log where tx_id = 'fdc10000-0000-4000-8000-000000000001') > 0, 'T2 : le personnel lit toujours audit_log');
select t.admin();
select t.check(not has_function_privilege('anon', 'payer_request_view(uuid)', 'execute') and not has_function_privilege('anon', 'request_timeline(uuid)', 'execute')
           and not has_function_privilege('authenticated', '_party_timeline(uuid)', 'execute')
           and not has_function_privilege('authenticated', '_timeline_actor(uuid, uuid)', 'execute'),
  'T2 : droits : rien pour anon ; fonctions internes non exécutables');

-- ===================== T4 : décisions sans paiement (0042) =====================
select t.submit_health('fdc10000-0000-4000-8000-000000000003', 'd1');
select t.login('fdc00000-0000-4000-8000-000000000001');
-- Demander des informations : texte obligatoire [P-09].
select t.hint($$select request_info(t.tr('d1'), '  ')$$, 'REASON_REQUIRED', 'T4 : question vide refusée [P-09]');
select t.check((select status from request_info(t.tr('d1'), 'Pouvez-vous joindre le devis signé ?')) = 'INFO_REQUESTED',
  'T4 : question envoyée : « Informations demandées » [P-09]');
select t.login('fdc00000-0000-4000-8000-000000000006');
select t.check((select body from request_messages where tranche_id = t.tr('d1') and kind = 'INFO_REQUEST') = 'Pouvez-vous joindre le devis signé ?',
  'T4 : le demandeur lit la question [P-09]');
select answer_info(t.tr('d1'), 'Devis signé ajouté.');
select t.hint($$select reject_request(t.tr('d1'), 'OTHER', null)$$, 'PAYER_ONLY', 'T4 : le demandeur ne refuse pas sa propre demande');
-- Refuser : motif stable obligatoire, précision facultative [P-09].
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.hint($$select reject_request(t.tr('d1'), '', null)$$, 'REASON_REQUIRED', 'T4 : refus sans motif refusé [P-09]');
select t.hint($$select reject_request(t.tr('d1'), 'JE_VEUX_PAS', null)$$, 'VALIDATION', 'T4 : motif inconnu refusé');
select t.hint($$select reject_request(t.tr('d1'), 'OTHER', 'ab')$$, 'REASON_REQUIRED', 'T4 : précision trop courte refusée');
select t.check((select status from reject_request(t.tr('d1'), 'amount_mismatch', '')) = 'REJECTED', 'T4 : refus avec motif, sans précision : REJECTED (définitif)');
select t.check(not exists (select 1 from tranche_tokens where tranche_id = t.tr('d1') and revoked_at is null), 'T4 : refus : référence révoquée');
select t.hint($$select reject_request(t.tr('d1'), 'OTHER', null)$$, 'TX_NOT_ACTIVE', 'T4 : refus définitif : aucune seconde décision');
select t.login('fdc00000-0000-4000-8000-000000000006');
select t.check((select reason_code || '|' || body from request_messages where tranche_id = t.tr('d1') and kind = 'NOTE') = 'AMOUNT_MISMATCH|AMOUNT_MISMATCH',
  'T4 : le demandeur lit le motif du refus (code stable) [P-09]');
select t.admin();
select t.check((select payload->>'reason_code' from audit_log where tranche_id = t.tr('d1') and event = 'REQUEST_REJECTED') = 'AMOUNT_MISMATCH',
  'T4 : motif journalisé');
-- Refus avec précision.
select t.submit_health('fdc10000-0000-4000-8000-000000000004', 'd2');
select t.login('fdc00000-0000-4000-8000-000000000001');
select reject_request(t.tr('d2'), 'NOT_RECOGNISED', 'Je ne connais pas cette clinique.');
select t.check((select reason_code || '|' || body from request_messages where tranche_id = t.tr('d2') and kind = 'NOTE') = 'NOT_RECOGNISED|Je ne connais pas cette clinique.',
  'T4 : refus avec précision : code et texte conservés');
select t.check(exists (select 1 from jsonb_array_elements(request_timeline('fdc10000-0000-4000-8000-000000000004')) e where e->>'event' = 'REQUEST_REJECTED' and e->>'actor' = 'YOU'),
  'T4 : historique : « demande refusée par vous »');
select t.admin();

-- Principe d’un échéancier : accepté une fois, n’autorise aucun paiement à l’avance [P-10].
create function t.plan_request(p_id uuid) returns jsonb language sql as $$
  select t.health_request(p_id, 300000) || jsonb_build_object('planType', 'INSTALLMENTS', 'tranches', jsonb_build_array(
    jsonb_build_object('label', 'Échéance 1', 'amountMinor', '100000', 'dueDate', to_char(current_date + 3, 'YYYY-MM-DD')),
    jsonb_build_object('label', 'Échéance 2', 'amountMinor', '100000', 'dueDate', to_char(current_date + 60, 'YYYY-MM-DD')),
    jsonb_build_object('label', 'Échéance 3', 'amountMinor', '100000', 'dueDate', to_char(current_date + 120, 'YYYY-MM-DD'))))
$$;
grant execute on function t.plan_request(uuid) to authenticated;
select t.login('fdc00000-0000-4000-8000-000000000006');
select save_draft(t.plan_request('fdc10000-0000-4000-8000-000000000005'));
select add_document('fdc10000-0000-4000-8000-000000000005', 'QUOTE', 'fdc10000-0000-4000-8000-000000000005/QUOTE/q.pdf', 'devis.pdf', 'application/pdf', 1000, repeat('d', 64));
select submit_operation('fdc10000-0000-4000-8000-000000000005');
select t.admin();
insert into t.ids select 'p' || seq, id from tranches where tx_id = 'fdc10000-0000-4000-8000-000000000005';
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check((t.view('p1')->'plan' ? 'acceptedAt') = false and jsonb_array_length(t.view('p1')->'plan'->'tranches') = 3,
  'T4 : échéancier de 3 échéances, principe pas encore accepté');
select accept_plan('fdc10000-0000-4000-8000-000000000005');
select t.check(t.view('p1')->'plan' ? 'acceptedAt', 'T4 : principe accepté [P-10]');
select t.check((select array_agg(status::text order by seq) from tranches where tx_id = 'fdc10000-0000-4000-8000-000000000005') = array['SUBMITTED','DRAFT','DRAFT']
           and not exists (select 1 from payment_attempts where tx_id = 'fdc10000-0000-4000-8000-000000000005'),
  'T4 : aucun paiement autorisé à l’avance : échéances 2 et 3 non soumises, aucune tentative [P-10]');
select t.hint($$select get_quote(t.tr('p2'))$$, 'NOT_PAYABLE', 'T4 : échéance future non payable malgré le principe accepté [P-10]');
select t.admin();

-- Revue T8 (0048) : l’ancienne signature (texte libre) n’est plus exécutable ; tout refus porte un code de motif.
select t.check(not has_function_privilege('authenticated', 'reject_request(uuid, text)', 'execute')
           and has_function_privilege('authenticated', 'reject_request(uuid, text, text)', 'execute'),
  'T4 : reject_request(uuid, text) fermée à authenticated, la signature à motif reste ouverte');
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.fails($$select reject_request(t.tr('v1'), 'Texte libre sans code')$$, 'T4 : refus par l’ancienne signature impossible pour le payeur');
select t.admin();

-- ===================== T5 : devis et moyens de paiement (0043) =====================
select t.submit_health('fdc10000-0000-4000-8000-000000000006', 'q1');
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check(payment_methods('EUR') = array['CARD','BANK_TRANSFER','MOBILE_MONEY'] and payment_methods('XYZ') = array[]::text[],
  'T5 : moyens déclarés par le serveur pour la devise débitée (liste dev_only) ; devise inconnue : aucun');
insert into t.res select 'q1', get_quote(t.tr('q1'), 'EUR', 'CARD');
select t.check((select v->'fees' = '{"serviceMinor":null,"fxMinor":null,"methodMinor":null}'::jsonb and v->'totalDebitMinor' = 'null'::jsonb
                       and (v->>'feesConfigured')::boolean = false and (v->>'devOnlyTotalMinor')::bigint = (v->>'debitAmountMinor')::bigint
                       and v->>'method' = 'CARD' from t.res where k = 'q1'),
  'T5 : sans barème : chaque frais et le total « à fixer » (null), jamais 0 ; débit sans frais marqué dev_only [P-03]');
select t.check((select (v->>'rate')::numeric > 0 and v->>'source' = 'SIMULATED' and (v->>'expiresAt')::timestamptz > now() from t.res where k = 'q1'),
  'T5 : taux, source et échéance du devis [P-03]');
select t.admin();
-- Barème partiel : le poste absent reste « à fixer » ; barème complet : total calculé.
insert into app_config(key, value) values ('fee_schedule', '{"serviceBps": 100, "methodBps": {"CARD": 200}}')
  on conflict (key) do update set value = excluded.value;
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check((select q->'fees'->'fxMinor' = 'null'::jsonb and (q->'fees'->>'serviceMinor')::bigint > 0 and q->'totalDebitMinor' = 'null'::jsonb
                from (select get_quote(t.tr('q1'), 'EUR', 'CARD') q) x),
  'T5 : barème partiel : le frais de change absent reste « à fixer », total « à fixer »');
select t.admin();
update app_config set value = '{"serviceBps": 100, "fxBps": 50, "methodBps": {"CARD": 200}}' where key = 'fee_schedule';
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check((select (q->>'feesConfigured')::boolean and (q->>'totalDebitMinor')::bigint = (q->>'debitAmountMinor')::bigint
                  + (q->'fees'->>'serviceMinor')::bigint + (q->'fees'->>'fxMinor')::bigint + (q->'fees'->>'methodMinor')::bigint
                  and not q ? 'devOnlyTotalMinor'
                from (select get_quote(t.tr('q1'), 'EUR', 'CARD') q) x),
  'T5 : barème complet : total débité = montant + chaque frais');
select t.admin();
delete from app_config where key = 'fee_schedule';
-- Moyen non déclaré, liste vide.
update app_config set value = '{"EUR": ["CARD"]}' where key = 'payment_methods';
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.hint($$select get_quote(t.tr('q1'), 'EUR', 'MOBILE_MONEY')$$, 'PAYMENT_METHOD_UNAVAILABLE', 'T5 : moyen non déclaré pour la devise : refusé');
select t.check(payment_methods('XAF') = array[]::text[], 'T5 : aucun moyen déclaré pour XAF : liste vide');
select t.hint($$select get_quote(t.tr('q1'), null, 'CARD')$$, 'PAYMENT_METHOD_UNAVAILABLE', 'T5 : liste vide : aucun moyen, refus');
-- Devis expiré refusé, nouveau devis accepté ; le moyen choisi arrive jusqu’à la tentative.
insert into t.res select 'q2', get_quote(t.tr('q1'), 'EUR', 'CARD');
select t.admin();
alter table fx_quotes disable trigger fx_quotes_frozen;
update fx_quotes set quoted_at = now() - interval '10 minutes', expires_at = now() - interval '5 minutes' where id = (select (v->>'id')::uuid from t.res where k = 'q2');
alter table fx_quotes enable trigger fx_quotes_frozen;
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.hint($$select accept_and_pay(t.tr('q1'), 'lotc-t5-exp-0001', (select (v->>'id')::uuid from t.res where k = 'q2'))$$, 'QUOTE_EXPIRED', 'T5 : devis expiré refusé [P-05]');
insert into t.res select 'q3', get_quote(t.tr('q1'), 'EUR', 'CARD');
insert into t.res select 'a3', accept_and_pay(t.tr('q1'), 'lotc-t5-pay-0001', (select (v->>'id')::uuid from t.res where k = 'q3'));
select t.admin();
select t.check((select method || '|' || debit_currency || '|' || fees_minor from payment_attempts where idempotency_key = 'lotc-t5-pay-0001') = 'CARD|EUR|0',
  'T5 : nouveau devis accepté ; le moyen choisi (CARD) et la devise arrivent jusqu’à la tentative ; frais dev_only 0');
-- Hors développement : frais non fixés = refus ; moyen SIMULATED refusé.
update app_config set value = '{"EUR": ["CARD"], "XAF": ["CARD"]}' where key = 'payment_methods';
select t.submit_health('fdc10000-0000-4000-8000-000000000007', 'q4');
select t.login('fdc00000-0000-4000-8000-000000000001');
insert into t.res select 'q4', get_quote(t.tr('q4'), null, 'CARD');
select t.admin();
update app_config set value = 'false' where key = 'mock_mode';
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.hint($$select accept_and_pay(t.tr('q4'), 'lotc-t5-prod-0001', (select (v->>'id')::uuid from t.res where k = 'q4'))$$, 'FEES_NOT_CONFIGURED',
  'T5 : hors développement, frais « à fixer » : paiement refusé (aucun total inventé)');
select t.hint($$select get_quote(t.tr('q4'), null, 'SIMULATED')$$, 'PAYMENT_METHOD_UNAVAILABLE', 'T5 : hors développement, moyen SIMULATED refusé');
select t.admin();
update app_config set value = 'true' where key = 'mock_mode';
update app_config set value = '{"XAF": ["CARD", "BANK_TRANSFER", "MOBILE_MONEY"], "EUR": ["CARD", "BANK_TRANSFER", "MOBILE_MONEY"], "USD": ["CARD", "BANK_TRANSFER", "MOBILE_MONEY"]}' where key = 'payment_methods';
select t.check(not has_function_privilege('anon', 'payment_methods(text)', 'execute') and not has_function_privilege('authenticated', '_payment_methods(text)', 'execute')
           and not has_function_privilege('authenticated', '_quote_fees(bigint, text, boolean)', 'execute'), 'T5 : droits : rien pour anon ; fonctions internes non exécutables');

-- ===================== T6 : confirmation, paiement, échec, refus avant paiement (0044, 0045) =====================
-- Opération suspendue : code dédié pour une demande qui n’est pas elle-même en litige [P-05].
select t.login('fdc00000-0000-4000-8000-000000000007');
select suspend_operation('fdc10000-0000-4000-8000-000000000005', 'Vérification du bureau (test C)');
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.hint($$select get_quote(t.tr('p1'), null, 'CARD')$$, 'OPERATION_SUSPENDED', 'T6 : opération suspendue : devis refusé avec sa raison [P-05]');
select t.admin();
-- Demande déjà payée : NOT_PAYABLE avec le statut (la raison précise) [P-05].
select simulate_payment_attempt((select id from payment_attempts where idempotency_key = 'lotc-t5-pay-0001'));
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check((select status from tranches where id = t.tr('q1')) = 'PAID', 'T6 : payée par l’événement signé du simulateur [P-07]');
select t.admin();
select t.login('fdc00000-0000-4000-8000-000000000006');
select save_draft(t.plan_request('fdc10000-0000-4000-8000-00000000000a'));
select add_document('fdc10000-0000-4000-8000-00000000000a', 'QUOTE', 'fdc10000-0000-4000-8000-00000000000a/QUOTE/q.pdf', 'devis.pdf', 'application/pdf', 1000, repeat('e', 64));
select submit_operation('fdc10000-0000-4000-8000-00000000000a');
select t.admin();
insert into t.ids select 'n' || seq, id from tranches where tx_id = 'fdc10000-0000-4000-8000-00000000000a';
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check(t.detail($$select get_quote(t.tr('n2'), null, 'CARD')$$)->>'status' = 'DRAFT',
  'T6 : NOT_PAYABLE porte le statut de la demande (raison précise) [P-05]');
select t.hint($$select get_quote(t.tr('d1'), null, 'CARD')$$, 'TX_NOT_ACTIVE', 'T6 : demande refusée (opération close) : TX_NOT_ACTIVE');
-- Référence révoquée par le demandeur : TOKEN_REVOKED, avec le motif connu du serveur [P-05].
select t.submit_health('fdc10000-0000-4000-8000-000000000008', 'r1');
select t.login('fdc00000-0000-4000-8000-000000000001');
insert into t.res select 'r1q', get_quote(t.tr('r1'), null, 'CARD');
select t.login('fdc00000-0000-4000-8000-000000000006');
select revoke_token(t.tr('r1'), 'Erreur de montant');
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.hint($$select accept_and_pay(t.tr('r1'), 'lotc-t6-rev-0001', (select (v->>'id')::uuid from t.res where k = 'r1q'))$$, 'TOKEN_REVOKED',
  'T6 : référence révoquée : paiement refusé [P-05]');
select t.check(t.detail($$select accept_and_pay(t.tr('r1'), 'lotc-t6-rev-0001', (select (v->>'id')::uuid from t.res where k = 'r1q'))$$)->>'reason' = 'Erreur de montant',
  'T6 : la raison de la révocation accompagne le refus');
-- Personne ne déclare une demande payée [P-07].
select t.check(t.n_updated($$update tranches set status = 'PAID' where id = t.tr('r1')$$) = 0 or (select status from tranches where id = t.tr('r1')) <> 'PAID',
  'T6 : le payeur ne peut pas déclarer la demande payée [P-07]');
select t.admin();
select t.check((select status from tranches where id = t.tr('r1')) = 'SUBMITTED', 'T6 : demande toujours soumise après la tentative de déclaration');

-- Double appui : même clé, même tentative ; seconde clé pendant le paiement : refusée [P-06].
select t.submit_health('fdc10000-0000-4000-8000-000000000009', 'f1');
select t.login('fdc00000-0000-4000-8000-000000000001');
insert into t.res select 'f1q', get_quote(t.tr('f1'), 'EUR', 'MOBILE_MONEY');
insert into t.res select 'f1a', accept_and_pay(t.tr('f1'), 'lotc-t6-fail-0001', (select (v->>'id')::uuid from t.res where k = 'f1q'));
select t.check(accept_and_pay(t.tr('f1'), 'lotc-t6-fail-0001', (select (v->>'id')::uuid from t.res where k = 'f1q'))->>'id' = (select v->>'id' from t.res where k = 'f1a'),
  'T6 : double appui (même clé) : même tentative, aucun second paiement [P-06]');
select t.hint($$select get_quote(t.tr('f1'), 'EUR', 'MOBILE_MONEY')$$, 'PAYMENT_IN_PROGRESS', 'T6 : paiement en cours : aucun nouveau devis [P-06]');
select t.check((select status from tranches where id = t.tr('f1')) = 'ACCEPTED', 'T6 : « Paiement en cours » (ACCEPTED) en attendant le partenaire');
-- Échec du partenaire : demande de nouveau soumise, aucun débit, nouvel essai avec un nouveau devis [P-08].
select t.admin();
update app_config set value = 'FAILURE' where key = 'sim_payment_scenario';
select t.check(simulate_payment_attempt((select (v->>'id')::uuid from t.res where k = 'f1a'))->>'step' = 'FAILED',
  'T6 : le partenaire simulé refuse (événement signé appliqué)');
update app_config set value = 'SUCCESS' where key = 'sim_payment_scenario';
select t.check((select status from tranches where id = t.tr('f1')) = 'SUBMITTED'
           and not exists (select 1 from ledger_journals where attempt_id = (select (v->>'id')::uuid from t.res where k = 'f1a')),
  'T6 : échec : demande de nouveau soumise, aucune écriture financière (aucun débit) [P-08]');
select t.login('fdc00000-0000-4000-8000-000000000001');
select t.check(exists (select 1 from jsonb_array_elements(t.view('f1')->'timeline') e where e->>'event' = 'PAYMENT_FAILED'),
  'T6 : historique du payeur : « paiement refusé par le partenaire »');
insert into t.res select 'f2q', get_quote(t.tr('f1'), 'EUR', 'MOBILE_MONEY');
select t.check(accept_and_pay(t.tr('f1'), 'lotc-t6-fail-0002', (select (v->>'id')::uuid from t.res where k = 'f2q'))->>'status' = 'INITIATED',
  'T6 : réessayer avec un nouveau devis [P-08]');
select t.admin();

-- ===================== T7 : authentification renforcée selon le risque, inactive par défaut (0046, 0047) =====================
-- Connexion avec une revendication amr (méthode, horodatage) comme dans un jeton de Supabase Auth.
create function t.login_amr(uid uuid, p_amr jsonb) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'amr', p_amr)::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function t.login_amr(uuid, jsonb) to authenticated;
create function t.pay(p_key text, p_idem text) returns jsonb language plpgsql as $$
begin
  return accept_and_pay(t.tr(p_key), p_idem, (get_quote(t.tr(p_key), null, 'CARD')->>'id')::uuid);
end $$;
grant execute on function t.pay(text, text) to authenticated;
select t.check((select value from app_config where key = 'step_up_threshold') is null, 'T7 : aucun seuil par défaut (mécanisme inactif)');
-- Sans seuil, même sans fenêtre (projet de production) : aucun changement de comportement.
select t.admin();
delete from app_config where key = 'step_up_window_seconds';
select t.submit_health('fdc10000-0000-4000-8000-00000000000b', 's0');
select t.login_amr('fdc00000-0000-4000-8000-000000000001', ('[{"method":"password","timestamp":1}]')::jsonb);
select t.check(t.pay('s0', 'lotc-t7-s0-0001')->>'status' = 'INITIATED', 'T7 : sans seuil (et sans fenêtre) : paiement accepté sans code récent');
select t.admin();
-- Seuil défini sans fenêtre : réglage incomplet, refus explicite.
insert into app_config(key, value) values ('step_up_threshold', '{"XAF": 150000}');
select t.submit_health('fdc10000-0000-4000-8000-00000000000c', 's1');
select t.login_amr('fdc00000-0000-4000-8000-000000000001', '[]');
select t.hint($$select t.pay('s1', 'lotc-t7-s1-0001')$$, 'NOT_CONFIGURED', 'T7 : seuil sans fenêtre : NOT_CONFIGURED');
select t.admin();
insert into app_config(key, value) values ('step_up_window_seconds', '300');
-- Seuil atteint : code récent exigé.
select t.login_amr('fdc00000-0000-4000-8000-000000000001', ('[{"method":"password","timestamp":' || extract(epoch from now())::bigint || '}]')::jsonb);
select t.hint($$select t.pay('s1', 'lotc-t7-s1-0002')$$, 'STEP_UP_REQUIRED', 'T7 : seuil atteint, connexion par mot de passe : STEP_UP_REQUIRED [exigence 5.2]');
select t.login_amr('fdc00000-0000-4000-8000-000000000001', ('[{"method":"otp","timestamp":' || (extract(epoch from now())::bigint - 600) || '}]')::jsonb);
select t.hint($$select t.pay('s1', 'lotc-t7-s1-0003')$$, 'STEP_UP_REQUIRED', 'T7 : code trop ancien (hors fenêtre) : STEP_UP_REQUIRED');
select t.check((select status from tranches where id = t.tr('s1')) = 'SUBMITTED' and not exists (select 1 from payment_attempts where tranche_id = t.tr('s1')),
  'T7 : refus : aucune tentative, demande toujours soumise');
select t.login_amr('fdc00000-0000-4000-8000-000000000001', ('[{"method":"password","timestamp":1},{"method":"otp","timestamp":' || (extract(epoch from now())::bigint - 30) || '}]')::jsonb);
select t.check(t.pay('s1', 'lotc-t7-s1-0004')->>'status' = 'INITIATED', 'T7 : code SMS récent (dans la fenêtre) : paiement repris');
-- Sous le seuil, ou seuil d’une autre devise : aucun code exigé.
select t.admin();
select t.submit_health('fdc10000-0000-4000-8000-00000000000d', 's2', 100000);
select t.login_amr('fdc00000-0000-4000-8000-000000000001', '[]');
select t.check(t.pay('s2', 'lotc-t7-s2-0001')->>'status' = 'INITIATED', 'T7 : montant sous le seuil : aucun code exigé');
select t.admin();
update app_config set value = '{"EUR": 1000}' where key = 'step_up_threshold';
select t.submit_health('fdc10000-0000-4000-8000-00000000000e', 's3');
select t.login_amr('fdc00000-0000-4000-8000-000000000001', '[]');
select t.check(t.pay('s3', 'lotc-t7-s3-0001')->>'status' = 'INITIATED', 'T7 : seuil défini pour une autre devise : aucun code exigé');
select t.admin();
delete from app_config where key = 'step_up_threshold';
select t.check(not has_function_privilege('authenticated', '_step_up_required(text, bigint)', 'execute')
           and not has_function_privilege('authenticated', '_recent_sms_otp()', 'execute'), 'T7 : fonctions internes non exécutables');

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
