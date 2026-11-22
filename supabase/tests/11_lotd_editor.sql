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
                             'REQUEST_CANCELLED','REQUEST_EXPIRED','TOKEN_REVOKED','TOKEN_REISSUED','DISPUTE_OPENED','DISPUTE_RESOLVED','OPERATION_SUSPENDED','OPERATION_RESUMED',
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

-- ===================== T4 : réponse à une question, pièce facultative (0050) =====================
-- a1 : question en cours (posée en T2). Empreinte et liste des pièces avant la réponse.
create table t.before as select id, storage_path, content_hash, mime_type, size_bytes, kind from documents where tx_id = 'fdd10000-0000-4000-8000-000000000001';
grant select on t.before to authenticated;
create function t.info_doc(p_key text, p_hash text, p_name text default 'quittance.pdf') returns jsonb language sql as $$
  select add_info_document(t.tr(p_key), (select tx_id from tranches where id = t.tr(p_key))::text || '/INFO_ANSWER/' || gen_random_uuid() || '.pdf',
                           p_name, 'application/pdf', 2000, p_hash)
$$;
grant execute on function t.info_doc(text, text, text) to authenticated;
-- Insertion directe dans documents : plus aucune règle ne la permet (refus silencieux de la RLS ou erreur).
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.fails($$insert into documents(tx_id, tranche_id, kind, storage_path, mime_type, size_bytes, uploaded_by)
                 values ('fdd10000-0000-4000-8000-000000000001', t.tr('a1'), 'INFO_ANSWER', 'fdd10000-0000-4000-8000-000000000001/INFO_ANSWER/x.pdf',
                         'application/pdf', 100, auth.uid())$$, 'T4 : insertion directe d’une pièce refusée (docs_insert_info retirée)');
select t.admin();
select t.check(not exists (select 1 from pg_policies where tablename = 'documents' and policyname = 'docs_insert_info')
           and not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'dossiers_insert_info'),
  'T4 : règles d’insertion directe retirées (documents et stockage)');
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.hint($$select t.info_doc('a1', null)$$, 'HASH_REQUIRED', 'T4 : pièce sans empreinte refusée');
select t.hint($$select t.info_doc('a1', 'pas-une-empreinte')$$, 'HASH_INVALID', 'T4 : empreinte mal formée refusée');
select t.hint($$select add_info_document(t.tr('a1'), 'fdd10000-0000-4000-8000-000000000001/QUOTE/x.pdf', 'x.pdf', 'application/pdf', 2000, repeat('b', 64))$$,
  'VALIDATION', 'T4 : chemin hors INFO_ANSWER refusé');
select t.hint($$select add_info_document(t.tr('a1'), 'fdd10000-0000-4000-8000-000000000001/INFO_ANSWER/x.exe', 'x.exe', 'application/x-msdownload', 2000, repeat('b', 64))$$,
  'FILE_TYPE', 'T4 : format refusé');
insert into t.res select 'd1', t.info_doc('a1', repeat('a', 64));
select t.check((select v->>'kind' = 'INFO_ANSWER' and v->>'trancheId' = t.tr('a1')::text and (v->>'reuseCount')::int = 2 from t.res where k = 'd1'),
  'T4 : pièce ajoutée pendant « Informations demandées » ; réutilisation signalée par un nombre, sans blocage [S-03, D-05]');
select t.info_doc('a1', repeat('c', 64)); select t.info_doc('a1', repeat('d', 64));
select t.hint($$select t.info_doc('a1', repeat('e', 64))$$, 'TOO_MANY_FILES', 'T4 : 3 pièces au plus par réponse');
select t.admin();
select t.check((select count(*) from documents d join t.before b using (id)
                 where d.storage_path = b.storage_path and d.content_hash is not distinct from b.content_hash and d.mime_type = b.mime_type
                   and d.size_bytes = b.size_bytes and d.kind = b.kind) = (select count(*) from t.before)
           and (select count(*) from documents where tx_id = 'fdd10000-0000-4000-8000-000000000001' and kind = 'INFO_ANSWER') = 3,
  'T4 : pièces existantes inchangées, trois pièces nouvelles');
select t.check(exists (select 1 from audit_log where tranche_id = t.tr('a1') and event = 'DOCUMENT_ADDED' and payload->>'document_id' = (select v->>'id' from t.res where k = 'd1')),
  'T4 : ajout journalisé (DOCUMENT_ADDED)');
-- Le payeur ne peut pas ajouter de pièce (réservé à l’initiateur) ; un étranger ne voit pas la demande.
select t.login('fdd00000-0000-4000-8000-000000000001');
select t.hint($$select t.info_doc('a1', repeat('f', 64))$$, 'INITIATOR_ONLY', 'T4 : le payeur n’ajoute pas de pièce');
select t.check(exists (select 1 from jsonb_array_elements(request_timeline('fdd10000-0000-4000-8000-000000000001')) e where e->>'event' = 'DOCUMENT_ADDED' and e->>'actor' = 'REQUESTER'),
  'T4 : le payeur voit « pièce ajoutée par le demandeur » dans la chronologie');
select t.login('fdd00000-0000-4000-8000-000000000008');
select t.hint($$select t.info_doc('a1', repeat('f', 64))$$, 'TRANCHE_NOT_FOUND', 'T4 : étranger : demande introuvable [T-02]');
-- Stockage (0050, 0052) : le service crée l’objet par INSERT … RETURNING ; l’envoi est accepté pour l’initiateur pendant
-- la question, refusé pour un autre utilisateur et hors question.
select t.admin();
create function t.storage_put(p_name text) returns boolean language plpgsql as $$
declare v uuid;
begin
  insert into storage.objects(bucket_id, name) values ('dossiers', p_name) returning id into v;   -- annulé avec tout le test
  return v is not null;
exception when others then return false;
end $$;
grant execute on function t.storage_put(text) to authenticated;
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check(t.storage_put('fdd10000-0000-4000-8000-000000000001/INFO_ANSWER/' || gen_random_uuid() || '.pdf'),
  'T4 : stockage : l’initiateur envoie le fichier de sa réponse pendant la question (INSERT … RETURNING) [S-03]');
select t.check(not t.storage_put('fdd10000-0000-4000-8000-000000000001/QUOTE/' || gen_random_uuid() || '.pdf'),
  'T4 : stockage : hors du sous-dossier INFO_ANSWER : refusé');
select t.login('fdd00000-0000-4000-8000-000000000001');
select t.check(not t.storage_put('fdd10000-0000-4000-8000-000000000001/INFO_ANSWER/' || gen_random_uuid() || '.pdf'),
  'T4 : stockage : le payeur (autre utilisateur) ne dépose rien');
select t.login('fdd00000-0000-4000-8000-000000000008');
select t.check(not t.storage_put('fdd10000-0000-4000-8000-000000000001/INFO_ANSWER/' || gen_random_uuid() || '.pdf'),
  'T4 : stockage : un étranger ne dépose rien');
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check(not t.storage_put('fdd10000-0000-4000-8000-000000000002/INFO_ANSWER/' || gen_random_uuid() || '.pdf'),
  'T4 : stockage : demande sans question en cours : refusé');
-- Réponse : texte obligatoire ; la demande redevient « Soumise » ; ensuite plus aucune pièce.
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.hint($$select answer_info(t.tr('a1'), '  ')$$, 'REASON_REQUIRED', 'T4 : réponse sans texte refusée [S-03]');
select t.check((select status from answer_info(t.tr('a1'), 'Voici la quittance signée.')) = 'SUBMITTED', 'T4 : réponse : la demande redevient « Soumise » [S-03]');
select t.hint($$select t.info_doc('a1', repeat('9', 64))$$, 'DOCUMENT_LOCKED', 'T4 : hors « Informations demandées » : pièce refusée');
select t.check(not t.storage_put('fdd10000-0000-4000-8000-000000000001/INFO_ANSWER/' || gen_random_uuid() || '.pdf'),
  'T4 : stockage : après la réponse (plus de question) : refusé');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000001')->>'group' = 'IN_PROGRESS' and not (t.mine('fdd10000-0000-4000-8000-000000000001') ? 'question'),
  'T4 : après la réponse : plus de question en cours, « En cours »');
select t.admin();
select t.check(not has_function_privilege('anon', 'add_info_document(uuid, text, text, text, integer, text)', 'execute'), 'T4 : droits : rien pour anon');

-- ===================== T5 : annulation par le demandeur (0051) =====================
select t.submit_health('fdd10000-0000-4000-8000-000000000005', 'c1');
-- Le payeur n’annule pas la demande d’un autre.
select t.login('fdd00000-0000-4000-8000-000000000001');
select t.hint($$select transition_tx('fdd10000-0000-4000-8000-000000000005', 'CANCELLED')$$, 'TRANSITION_FORBIDDEN', 'T5 : le payeur n’annule pas [S-07]');
-- Avant tout paiement : opération et demande annulées, référence révoquée [S-04].
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check((select status from transition_tx('fdd10000-0000-4000-8000-000000000005', 'CANCELLED')) = 'CANCELLED', 'T5 : annulation avant tout paiement [S-04]');
select t.admin();
select t.check((select status from tranches where id = t.tr('c1')) = 'CANCELLED'
           and not exists (select 1 from tranche_tokens where tranche_id = t.tr('c1') and revoked_at is null), 'T5 : demande annulée, référence révoquée [S-04]');
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000005')->>'group' = 'DONE'
           and exists (select 1 from jsonb_array_elements(t.mine('fdd10000-0000-4000-8000-000000000005')->'timeline') e where e->>'event' = 'REQUEST_CANCELLED' and e->>'actor' = 'YOU'),
  'T5 : « Terminées » ; chronologie : « demande annulée par vous »');
select t.login('fdd00000-0000-4000-8000-000000000001');
select t.hint($$select get_quote(t.tr('c1'), null, 'CARD')$$, 'TX_NOT_ACTIVE', 'T5 : le payeur ne peut plus payer une demande annulée');
select t.admin();
-- Pendant un paiement : refus explicite (plus de retour sans effet).
select t.submit_health('fdd10000-0000-4000-8000-000000000006', 'c2');
select t.login('fdd00000-0000-4000-8000-000000000001');
select start_payment(t.tr('c2'), 'lotd-t5-pay-0001');
select t.login('fdd00000-0000-4000-8000-000000000006');
select t.hint($$select transition_tx('fdd10000-0000-4000-8000-000000000006', 'CANCELLED')$$, 'PAYMENT_IN_PROGRESS', 'T5 : paiement en cours : annulation refusée');
select t.check((select status from tranches where id = t.tr('c2')) = 'ACCEPTED', 'T5 : la demande en paiement est intacte');
select t.admin();
-- Échéancier : « Annuler les échéances restantes » (décision 2) : la payée reste, les autres sont annulées, opération close.
create function t.plan_request(p_id uuid) returns jsonb language sql as $$
  select t.health_request(p_id) || jsonb_build_object('amountMinor', '300000', 'planType', 'INSTALLMENTS', 'tranches', jsonb_build_array(
    jsonb_build_object('label', 'Échéance 1', 'amountMinor', '100000', 'dueDate', to_char(current_date + 3, 'YYYY-MM-DD')),
    jsonb_build_object('label', 'Échéance 2', 'amountMinor', '100000', 'dueDate', to_char(current_date + 60, 'YYYY-MM-DD')),
    jsonb_build_object('label', 'Échéance 3', 'amountMinor', '100000', 'dueDate', to_char(current_date + 120, 'YYYY-MM-DD'))))
$$;
grant execute on function t.plan_request(uuid) to authenticated;
select t.login('fdd00000-0000-4000-8000-000000000006');
select save_draft(t.plan_request('fdd10000-0000-4000-8000-000000000007'));
select add_document('fdd10000-0000-4000-8000-000000000007', 'QUOTE', 'fdd10000-0000-4000-8000-000000000007/QUOTE/q.pdf', 'devis.pdf', 'application/pdf', 1000, repeat('a', 64));
select submit_operation('fdd10000-0000-4000-8000-000000000007');
select t.admin();
insert into t.ids select 'p' || seq, id from tranches where tx_id = 'fdd10000-0000-4000-8000-000000000007';
select t.login('fdd00000-0000-4000-8000-000000000001');
insert into t.res select 'pp', start_payment(t.tr('p1'), 'lotd-t5-plan-0001');
select t.admin();
select demo_settle_payment((select (v->>'id')::uuid from t.res where k = 'pp'));
select t.login('fdd00000-0000-4000-8000-000000000006');
select transition_tx('fdd10000-0000-4000-8000-000000000007', 'CANCELLED');
select t.admin();
select t.check((select array_agg(status::text order by seq) from tranches where tx_id = 'fdd10000-0000-4000-8000-000000000007') = array['PAID','CANCELLED','CANCELLED']
           and (select status from transactions where id = 'fdd10000-0000-4000-8000-000000000007') = 'CLOSED',
  'T5 : échéances restantes annulées, échéance payée conservée, opération close (RG-01 respectée)');

-- ===================== T7 : demande d’un prestataire (X3, lecture du lot D) =====================
create function t.provider_request(p_id uuid) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'vertical', 'EDUCATION', 'creatorRole', 'PROVIDER', 'counterpartyPhone', '+33625600001',
    'amountMinor', '35000', 'currency', 'XAF', 'purpose', 'Frais d’examen (test D)', 'beneficiaryName', 'Inès (test)', 'planType', 'SINGLE',
    'tranches', jsonb_build_array(jsonb_build_object('label', 'Frais d’examen', 'amountMinor', '35000')))
$$;
grant execute on function t.provider_request(uuid) to authenticated;
-- Sous N2 : refusé dès le brouillon [S-06].
select t.login('fdd00000-0000-4000-8000-000000000003');
select t.hint($$select save_draft(t.provider_request('fdd10000-0000-4000-8000-000000000008'))$$, 'ENROLMENT_REQUIRED', 'T7 : prestataire N1 : demande refusée (N2 au moins) [S-06]');
-- N2 : créée, adressée au payeur par son numéro.
select t.login('fdd00000-0000-4000-8000-000000000002');
select save_draft(t.provider_request('fdd10000-0000-4000-8000-000000000009'));
select add_document('fdd10000-0000-4000-8000-000000000009', 'ENROLMENT_CERTIFICATE', 'fdd10000-0000-4000-8000-000000000009/ENROLMENT_CERTIFICATE/f.pdf', 'facture.pdf', 'application/pdf', 1000, repeat('7', 64));
select t.check((select status from submit_operation('fdd10000-0000-4000-8000-000000000009')) = 'ACTIVE', 'T7 : prestataire N2 : demande envoyée au payeur [S-06]');
select t.check(t.mine('fdd10000-0000-4000-8000-000000000009')->>'myRole' = 'PROVIDER'
           and t.mine('fdd10000-0000-4000-8000-000000000009')->'payer' = '{"name":"Paul Test D","invited":false}'::jsonb,
  'T7 : le prestataire suit sa demande (place PROVIDER, payeur par son nom)');
select t.admin();
insert into t.ids select 'v9', id from tranches where tx_id = 'fdd10000-0000-4000-8000-000000000009';
select t.login('fdd00000-0000-4000-8000-000000000001');
select t.check(payer_request_view(t.tr('v9'))->'requester' = '{"name":"Clinique D (test)","level":"N2","role":"PROVIDER"}'::jsonb,
  'T7 : le payeur la voit avec l’identité vérifiée du prestataire [S-06]');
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
