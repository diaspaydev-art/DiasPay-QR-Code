-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 13_lotf.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test du lot F (témoins) : migrations 0054 et suivantes. Même format que 12_lote.sql : utilisateurs fictifs, rôles réels
-- (authenticated, anon), tout est annulé à la fin (ROLLBACK), le résumé échoue au moindre FAIL. La RLS filtre en silence :
-- un refus est vérifié par la valeur relue. Identifiants des critères du livrable 13 entre crochets (W-01…, T-01…).
-- Prérequis : 0001 à 0054 appliquées, app_config.mock_mode = 'true' (projet de développement).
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
create function t.j(sql text) returns jsonb language plpgsql as $$
declare r jsonb; begin execute sql into r; return r; end $$;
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
create function t.denied(sql text) returns boolean language plpgsql as $$
begin
  begin execute sql; exception when insufficient_privilege then return true; end;
  return false;
end $$;
create table t.ids (k text primary key, v uuid);
create table t.res (k text primary key, v jsonb);
grant usage on schema t to anon, authenticated;
grant all on all tables in schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;
insert into auth.users(id, phone) values
 ('fff00000-0000-4000-8000-000000000001','33625800001'),   -- payeur
 ('fff00000-0000-4000-8000-000000000002','33625800002'),   -- demandeur N1 (initiateur)
 ('fff00000-0000-4000-8000-000000000003','237625800003'),  -- prestataire N2 (établissement)
 ('fff00000-0000-4000-8000-000000000004','33625800004'),   -- témoin N1
 ('fff00000-0000-4000-8000-000000000005','33625800005'),   -- témoin N0 (identité non vérifiée)
 ('fff00000-0000-4000-8000-000000000006','33625800006'),   -- étranger
 ('fff00000-0000-4000-8000-000000000008','33625800008');   -- second témoin N1
update profiles set primary_role = 'PAYER', full_name = 'Paul Test F', country = 'FR' where id = 'fff00000-0000-4000-8000-000000000001';
update profiles set primary_role = 'REQUESTER', enrolment_level = 'N1', full_name = 'Awa Test F' where id = 'fff00000-0000-4000-8000-000000000002';
update profiles set primary_role = 'PROVIDER', enrolment_level = 'N2', full_name = 'École F (test)' where id = 'fff00000-0000-4000-8000-000000000003';
update profiles set primary_role = 'PAYER', enrolment_level = 'N1', full_name = 'Témoin F (test)' where id = 'fff00000-0000-4000-8000-000000000004';
update profiles set primary_role = 'PAYER', enrolment_level = 'N0', full_name = 'Témoin N0 (test)' where id = 'fff00000-0000-4000-8000-000000000005';
update profiles set primary_role = 'PAYER', enrolment_level = 'N1', full_name = 'Second témoin F (test)' where id = 'fff00000-0000-4000-8000-000000000008';
select t.check((select value from app_config where key = 'mock_mode') = 'true', 'prérequis : mock_mode = true');

-- Demande d’Awa (initiatrice) à Paul (payeur), établissement invité par son numéro, une pièce ; garde la tranche sous p_key.
create function t.submit(p_tx uuid, p_key text, p_module text default 'EDUCATION') returns void language plpgsql as $$
declare v_kind text := case when p_module = 'HEALTH' then 'QUOTE' else 'ENROLMENT_CERTIFICATE' end;
begin
  perform t.login('fff00000-0000-4000-8000-000000000002');
  perform save_draft(jsonb_build_object('id', p_tx, 'vertical', p_module, 'creatorRole', 'REQUESTER', 'counterpartyPhone', '+33625800001',
    'amountMinor', '150000', 'currency', 'XAF', 'purpose', 'Scolarité (test F)', 'planType', 'SINGLE',
    'beneficiaryName', case when p_module = 'HEALTH' then null else 'Inès (test)' end,
    'beneficiaryReference', case when p_module = 'HEALTH' then 'RM-12' end,
    'desiredDate', to_char(current_date + 10, 'YYYY-MM-DD'),
    'provider', jsonb_build_object('name', 'École F (test)', 'invitedPhone', '+237625800003'),
    'tranches', jsonb_build_array(jsonb_build_object('label', 'Scolarité', 'amountMinor', '150000'))));
  perform add_document(p_tx, v_kind, p_tx::text || '/' || v_kind || '/c.pdf', 'certificat.pdf', 'application/pdf', 1000, repeat('c', 64));
  perform submit_operation(p_tx);
  perform t.admin();
  insert into t.ids select p_key, id from tranches where tx_id = p_tx;
end $$;
grant execute on function t.submit(uuid, text, text) to authenticated;
create function t.tr(p_key text) returns uuid language sql as $$ select v from t.ids where k = p_key $$;
create function t.w(p_key text) returns uuid language sql as $$ select v from t.ids where k = p_key $$;
grant execute on function t.tr(text), t.w(text) to authenticated;
-- Le payeur désigne un témoin ; garde son identifiant sous p_key.
create function t.designate(p_tr text, p_phone text, p_key text, p_blocking boolean default true) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform t.login('fff00000-0000-4000-8000-000000000001');
  r := designate_witness(t.tr(p_tr), p_phone, 'L’inscription d’Inès en classe de 4e', p_blocking);
  perform t.admin();
  insert into t.ids values (p_key, (r->>'id')::uuid);
  return r;
end $$;
grant execute on function t.designate(text, text, text, boolean) to authenticated;
create function t.accept(p_w text, p_link boolean default false, p_detail text default null) returns jsonb language sql as $$
  select accept_witness(t.w(p_w), p_link, p_detail, true, 'temoin-2026-11-22', 'fr')
$$;
grant execute on function t.accept(text, boolean, text) to authenticated;
create function t.file(p_w text, p_hash text default repeat('e', 64), p_name text default 'photo.jpg') returns jsonb language sql security definer as $$
  select jsonb_build_object('path', w.tx_id::text || '/WITNESS/' || w.id::text || '/' || gen_random_uuid()::text || '.jpg', 'name', p_name,
                            'mimeType', 'image/jpeg', 'sizeBytes', 2000, 'contentHash', p_hash)
    from witnesses w where w.id = t.w(p_w)
$$;
create function t.payer_view(p_tr text) returns jsonb language sql as $$ select payer_request_view(t.tr(p_tr)) $$;
create function t.wit(p_tr text, p_w text) returns jsonb language sql as $$
  select e from jsonb_array_elements(payer_request_view(t.tr(p_tr))->'witnesses') e where e->>'id' = t.w(p_w)::text
$$;
create function t.storage_put(p_name text) returns boolean language plpgsql as $$
declare v uuid;
begin
  insert into storage.objects(bucket_id, name) values ('dossiers', p_name) returning id into v;   -- annulé avec tout le test
  return v is not null;
exception when others then return false;
end $$;
grant execute on function t.file(text, text, text), t.payer_view(text), t.wit(text, text), t.storage_put(text) to authenticated;

select t.submit('fff10000-0000-4000-8000-000000000001', 'r1');
select t.submit('fff10000-0000-4000-8000-000000000002', 'r2');
select t.submit('fff10000-0000-4000-8000-000000000003', 'r3', 'HEALTH');
select t.submit('fff10000-0000-4000-8000-000000000004', 'r4');
insert into t.ids select 'd1', id from documents where tx_id = 'fff10000-0000-4000-8000-000000000001';
insert into t.ids select 'd3', id from documents where tx_id = 'fff10000-0000-4000-8000-000000000003';
select t.check((select count(*) from tranches where id in (t.tr('r1'), t.tr('r2'), t.tr('r3'), t.tr('r4')) and status = 'SUBMITTED') = 4,
  'prérequis : quatre demandes soumises au payeur');

-- ===================== T2 : schéma, droits, consentement (0054) =====================
select t.check(not has_table_privilege('authenticated', 'witnesses', 'select') and not has_table_privilege('anon', 'witnesses', 'select')
           and not has_table_privilege('authenticated', 'witnesses', 'insert') and not has_table_privilege('authenticated', 'witnesses', 'update'),
  'T2 : témoins : aucune lecture ni écriture directe (connecté ou visiteur) [T-01]');
select t.check(not has_function_privilege('anon', 'designate_witness(uuid, text, text, boolean)', 'execute')
           and not has_function_privilege('anon', 'witness_request_view(uuid)', 'execute')
           and not has_function_privilege('anon', 'accept_witness(uuid, boolean, text, boolean, text, text)', 'execute')
           and not has_function_privilege('anon', 'submit_witness_statement(uuid, text, text, jsonb)', 'execute')
           and not has_function_privilege('authenticated', '_witness_json(witnesses)', 'execute')
           and not has_function_privilege('authenticated', '_witness_pending(uuid)', 'execute'),
  'T2 : fonctions des témoins fermées au visiteur, aides internes fermées à tous [T-01]');
select t.check((select count(*) from consent_texts where purpose = 'WITNESS_DECLARATION' and version = 'temoin-2026-11-22' and locale in ('fr','en')) = 2,
  'T2 : texte du consentement du témoin publié en français et en anglais (temoin-2026-11-22) [W-02, T-09]');

-- ===================== T2 : désignation par le payeur [W-01] =====================
select t.check(t.designate('r1', '+33 6 25 80 00 04', 'w4')->>'status' = 'INVITED', 'T2 : le payeur désigne un témoin par son numéro (bloquant) [W-01]');
select t.check((select user_id from witnesses where id = t.w('w4')) = 'fff00000-0000-4000-8000-000000000004'
           and (select blocking from witnesses where id = t.w('w4')),
  'T2 : numéro déjà inscrit : témoin rattaché à son compte, « attendre sa déclaration » enregistré [W-01, W-06]');
select t.check(exists (select 1 from notifications where user_id = 'fff00000-0000-4000-8000-000000000004' and event = 'WITNESS_INVITED'
                         and payload->>'witnessId' = t.w('w4')::text),
  'T2 : le témoin est notifié de l’invitation (dans l’application, sans lien)');
select t.check(exists (select 1 from audit_log where tranche_id = t.tr('r1') and event = 'WITNESS_INVITED'
                         and actor_id = 'fff00000-0000-4000-8000-000000000001' and payload->>'witness_id' = t.w('w4')::text),
  'T2 : désignation journalisée avec son auteur [T-04]');
select t.login('fff00000-0000-4000-8000-000000000002');
select t.hint($$select designate_witness(t.tr('r1'), '+33625800008', 'Inscription', true)$$, 'PAYER_ONLY',
  'T2 : le demandeur ne désigne pas de témoin (sollicitation reportée, décision G) [W-01]');
select t.login('fff00000-0000-4000-8000-000000000006');
select t.hint($$select designate_witness(t.tr('r1'), '+33625800008', 'Inscription', true)$$, 'TRANCHE_NOT_FOUND',
  'T2 : étranger : même réponse qu’une demande inexistante [T-02]');
select t.login('fff00000-0000-4000-8000-000000000001');
select t.hint($$select designate_witness(t.tr('r1'), '+33625800002', 'Inscription', true)$$, 'WITNESS_NOT_ALLOWED', 'T2 : le demandeur ne peut pas être témoin');
select t.hint($$select designate_witness(t.tr('r1'), '+237625800003', 'Inscription', true)$$, 'WITNESS_NOT_ALLOWED', 'T2 : le prestataire invité ne peut pas être témoin');
select t.hint($$select designate_witness(t.tr('r1'), '+33625800001', 'Inscription', true)$$, 'WITNESS_NOT_ALLOWED', 'T2 : le payeur ne peut pas être son propre témoin');
select t.hint($$select designate_witness(t.tr('r1'), '+33625800004', 'Inscription', false)$$, 'WITNESS_DUPLICATE', 'T2 : même témoin deux fois sur une demande');
select t.hint($$select designate_witness(t.tr('r1'), '12', 'Inscription', true)$$, 'PHONE_INVALID', 'T2 : numéro invalide');
select t.hint($$select designate_witness(t.tr('r1'), '+33625800008', ' ', true)$$, 'REASON_REQUIRED', 'T2 : « ce qu’il doit confirmer » obligatoire');
select t.admin();
-- Plusieurs témoins par demande ; invité sans compte, rattaché à l’inscription de son numéro.
select t.designate('r1', '+33625800008', 'w8', false);
select t.designate('r1', '+33625800005', 'w5', false);
select t.check(t.designate('r1', '+33625800009', 'w9', false)->>'invitedPhone' = '+33625800009',
  'T2 : témoin sans compte : invité par son numéro (montré au seul payeur qui l’a saisi) [W-01]');
select t.check((select count(*) from witnesses where tranche_id = t.tr('r1')) = 4, 'T2 : plusieurs témoins par demande');
insert into auth.users(id, phone) values ('fff00000-0000-4000-8000-000000000009', '33625800009');
select t.check((select user_id from witnesses where id = t.w('w9')) = 'fff00000-0000-4000-8000-000000000009'
           and exists (select 1 from notifications where user_id = 'fff00000-0000-4000-8000-000000000009' and event = 'WITNESS_INVITED'),
  'T2 : à l’inscription de son numéro, l’invité retrouve l’invitation et en est notifié [W-01]');

-- ===================== T2 : ce que voit le témoin [W-07] =====================
insert into t.res select 'tok1', jsonb_build_object('ref', reference) from tranche_tokens where tranche_id = t.tr('r1') order by created_at desc limit 1;
select t.check((select v->>'ref' from t.res where k = 'tok1') is not null, 'prérequis : TrustToken de la demande');
select t.login('fff00000-0000-4000-8000-000000000004');
select t.check(jsonb_array_length(witness_invitations()) = 1, 'T2 : le témoin voit son invitation, et seulement la sienne');
select t.check((select x->'payer'->>'name' = 'Paul Test F' and x->'request'->>'amountMinor' = '150000' and x->'request'->>'vertical' = 'EDUCATION'
                       and x->'request'->>'providerName' = 'École F (test)' and x->'request'->>'requesterName' = 'Awa Test F'
                       and x->>'subject' = 'L’inscription d’Inès en classe de 4e' and (x->>'open')::boolean
                  from (select witness_request_view(t.w('w4')) x) s),
  'T2 : invitation : payeur, type, montant, établissement, demandeur, ce qu’il faut confirmer [W-07]');
select t.check((select not (x ? 'documents') and not (x ? 'token') and not (x ? 'timeline') and not (x ? 'invitedPhone')
                       and x::text !~ '33625800001' and x::text !~ '237625800003' and x::text !~ (select v->>'ref' from t.res where k = 'tok1')
                  from (select witness_request_view(t.w('w4')) x) s),
  'T2 : avant acceptation : aucune pièce, ni numéro, ni TrustToken, ni chronologie [W-07]');
select t.hint($$select get_document_access(t.w('d1'))$$, 'NOT_FOUND',
  'T2 : avant acceptation, le témoin n’ouvre aucune pièce de la demande [W-07]');
select t.hint($$select payer_request_view(t.tr('r1'))$$, 'TRANCHE_NOT_FOUND', 'T2 : le témoin ne lit pas l’espace du payeur [W-07, T-02]');
select t.hint($$select witness_request_view(t.w('w8'))$$, 'WITNESS_NOT_FOUND', 'T2 : le témoin ne lit pas l’invitation d’un autre témoin [W-07]');
select t.login('fff00000-0000-4000-8000-000000000006');
select t.hint($$select witness_request_view(t.w('w4'))$$, 'WITNESS_NOT_FOUND', 'T2 : étranger : invitation introuvable [T-02]');
select t.check(jsonb_array_length(witness_invitations()) = 0, 'T2 : étranger : aucune invitation');
select t.login('fff00000-0000-4000-8000-000000000002');
select t.hint($$select witness_request_view(t.w('w4'))$$, 'WITNESS_NOT_FOUND', 'T2 : le demandeur ne lit pas l’invitation du témoin [W-07]');

-- ===================== T2 : acceptation, identité, consentement, lien [W-02, W-03] =====================
select t.login('fff00000-0000-4000-8000-000000000005');
select t.hint($$select t.accept('w5')$$, 'ENROLMENT_REQUIRED', 'T2 : identité non vérifiée (N0) : acceptation refusée (décision E) [W-02]');
select t.check(t.detail($$select t.accept('w5')$$)->>'required' = 'N1', 'T2 : niveau requis indiqué : N1 [W-02]');
select t.login('fff00000-0000-4000-8000-000000000004');
select t.hint($$select accept_witness(t.w('w4'), false, null, false, 'temoin-2026-11-22', 'fr')$$, 'CONSENT_REQUIRED',
  'T2 : « pas une certification » non reconnu : refusé [W-02, W-05]');
select t.hint($$select accept_witness(t.w('w4'), false, null, true, 'temoin-2020-01-01', 'fr')$$, 'CONSENT_REQUIRED',
  'T2 : version de consentement inconnue : refusée [W-02]');
select t.hint($$select accept_witness(t.w('w4'), null, null, true, 'temoin-2026-11-22', 'fr')$$, 'VALIDATION',
  'T2 : ni « aucun lien » ni « lien déclaré » : refusé [W-03]');
select t.hint($$select accept_witness(t.w('w4'), false, 'cousin', true, 'temoin-2026-11-22', 'fr')$$, 'VALIDATION',
  'T2 : « aucun lien » avec une précision : refusé (cases exclusives) [W-03]');
select t.hint($$select submit_witness_statement(t.w('w4'), 'CONFIRMED', 'Vu sur place', '[]')$$, 'WITNESS_CLOSED',
  'T2 : déclaration avant acceptation : refusée');
select t.check(t.accept('w4')->>'status' = 'ACCEPTED', 'T2 : le témoin N1 accepte : aucun lien d’intérêt [W-02, W-03]');
select t.admin();
select t.check(exists (select 1 from witnesses w join consents c on c.id = w.consent_id
                        where w.id = t.w('w4') and c.profile_id = 'fff00000-0000-4000-8000-000000000004' and c.purpose = 'WITNESS_DECLARATION'
                          and c.text_version = 'temoin-2026-11-22' and c.locale = 'fr' and c.accepted_at is not null),
  'T2 : consentement enregistré : objet, version, langue, date [W-02]');
select t.login('fff00000-0000-4000-8000-000000000004');
select t.hint($$select t.accept('w4')$$, 'WITNESS_CLOSED', 'T2 : une seule réponse à l’invitation');
select t.login('fff00000-0000-4000-8000-000000000008');
select t.check(t.accept('w8', true, 'Cousin du demandeur')->>'hasLink' = 'true', 'T2 : un témoin peut déclarer son lien, avec une précision [W-03]');
select t.admin();
select t.check(exists (select 1 from notifications where user_id = 'fff00000-0000-4000-8000-000000000001' and event = 'WITNESS_ACCEPTED'),
  'T2 : le payeur est notifié de l’acceptation');

-- ===================== T2 : pièces de la demande pour le témoin (décision A) [W-07] =====================
select t.login('fff00000-0000-4000-8000-000000000004');
select t.check(jsonb_array_length(witness_request_view(t.w('w4'))->'documents') = 1
           and witness_request_view(t.w('w4'))->'documents'->0->>'kind' = 'ENROLMENT_CERTIFICATE',
  'T2 : après acceptation : les pièces non sensibles de la demande [W-07]');
select t.ok($$select get_document_access(t.w('d1'))$$,
  'T2 : le témoin ouvre une pièce de la demande [W-07]');
select t.admin();
select t.check(exists (select 1 from audit_log where tx_id = 'fff10000-0000-4000-8000-000000000001' and event = 'DOCUMENT_VIEWED'
                         and actor_id = 'fff00000-0000-4000-8000-000000000004' and payload->>'role' = 'WITNESS'),
  'T2 : ouverture journalisée avec l’acteur « témoin » [W-07, T-04]');
select t.login('fff00000-0000-4000-8000-000000000001');
select t.check(exists (select 1 from jsonb_array_elements(t.payer_view('r1')->'timeline') e where e->>'event' = 'DOCUMENT_VIEWED' and e->>'actor' = 'WITNESS'),
  'T2 : le payeur voit dans sa chronologie que le témoin a consulté une pièce [W-07]');
-- Module Santé : aucune pièce, jamais.
select t.designate('r3', '+33625800004', 'w4h');
select t.login('fff00000-0000-4000-8000-000000000004');
select t.accept('w4h');
select t.check(jsonb_array_length(witness_request_view(t.w('w4h'))->'documents') = 0, 'T2 : module Santé : aucune pièce pour le témoin (décision A) [W-07]');
select t.hint($$select get_document_access(t.w('d3'))$$, 'NOT_FOUND',
  'T2 : module Santé : le témoin n’ouvre pas la pièce [W-07]');
-- Stockage : le témoin dépose sous son propre dossier, tant qu’il n’a pas déclaré.
select t.check(t.storage_put('fff10000-0000-4000-8000-000000000001/WITNESS/' || t.w('w4') || '/' || gen_random_uuid() || '.jpg'),
  'T2 : stockage : le témoin envoie une pièce dans son dossier (INSERT … RETURNING)');
select t.check(not t.storage_put('fff10000-0000-4000-8000-000000000001/WITNESS/' || t.w('w8') || '/' || gen_random_uuid() || '.jpg'),
  'T2 : stockage : pas dans le dossier d’un autre témoin');
select t.check(not t.storage_put('fff10000-0000-4000-8000-000000000001/ENROLMENT_CERTIFICATE/' || gen_random_uuid() || '.pdf'),
  'T2 : stockage : pas dans les pièces de la demande');
select t.login('fff00000-0000-4000-8000-000000000001');
select t.check(not t.storage_put('fff10000-0000-4000-8000-000000000001/WITNESS/' || t.w('w4') || '/' || gen_random_uuid() || '.jpg'),
  'T2 : stockage : le payeur ne dépose rien dans le dossier du témoin');

-- ===================== T2 : paiement en attente du témoin bloquant [W-06] =====================
select t.check((t.payer_view('r1')->>'witnessPending')::int = 1, 'T2 : lecture du payeur : un témoin bloquant attendu [W-06]');
select t.hint($$select start_payment(t.tr('r1'), 'lotf-t2-pay-0001')$$, 'WITNESS_PENDING', 'T2 : paiement refusé tant que le témoin bloquant n’a pas déclaré [W-06]');
select t.check(t.detail($$select start_payment(t.tr('r1'), 'lotf-t2-pay-0002')$$)->>'count' = '1', 'T2 : nombre de témoins attendus indiqué');
select t.admin();
select t.check((select status from tranches where id = t.tr('r1')) = 'SUBMITTED', 'T2 : la demande reste à payer [W-06]');

-- ===================== T2 : déclaration [W-04, W-05] =====================
select t.login('fff00000-0000-4000-8000-000000000004');
select t.hint($$select submit_witness_statement(t.w('w4'), 'CERTIFIED', 'Vu sur place', '[]')$$, 'VALIDATION', 'T2 : nature inconnue (« certifié » n’existe pas) [W-05]');
select t.hint($$select submit_witness_statement(t.w('w4'), 'CONFIRMED', ' ', '[]')$$, 'REASON_REQUIRED', 'T2 : texte de la déclaration obligatoire [W-04]');
select t.hint($$select submit_witness_statement(t.w('w4'), 'CONFIRMED', 'Vu sur place', jsonb_build_array(t.file('w4') - 'contentHash'))$$, 'HASH_REQUIRED',
  'T2 : pièce du témoin sans empreinte : refusée (TrustVault) [W-04]');
select t.hint($$select submit_witness_statement(t.w('w4'), 'CONFIRMED', 'Vu sur place', jsonb_build_array(t.file('w4', 'xyz')))$$, 'HASH_INVALID',
  'T2 : empreinte invalide : refusée');
select t.hint($$select submit_witness_statement(t.w('w4'), 'CONFIRMED', 'Vu sur place',
                 jsonb_build_array(t.file('w4') || jsonb_build_object('path', 'fff10000-0000-4000-8000-000000000001/ENROLMENT_CERTIFICATE/x.jpg')))$$, 'VALIDATION',
  'T2 : pièce hors du dossier du témoin : refusée');
select t.hint($$select submit_witness_statement(t.w('w4'), 'CONFIRMED', 'Vu sur place', jsonb_build_array(t.file('w4'), t.file('w4'), t.file('w4'), t.file('w4')))$$,
  'TOO_MANY_FILES', 'T2 : au plus 3 pièces');
select t.check(t.j($$select submit_witness_statement(t.w('w4'), 'CONFIRMED', 'Inès est bien inscrite, j’ai vu la liste de classe.',
                     jsonb_build_array(t.file('w4')))$$)->>'status' = 'CONFIRMED',
  'T2 : le témoin confirme, avec une pièce [W-04]');
select t.hint($$select submit_witness_statement(t.w('w4'), 'ANOMALY', 'Autre chose', '[]')$$, 'WITNESS_CLOSED', 'T2 : une seule déclaration [W-04]');
select t.admin();
select t.check((select count(*) from documents where witness_id = t.w('w4') and kind = 'WITNESS_EVIDENCE' and content_hash = repeat('e', 64)
                  and hash_algo = 'SHA-256' and tranche_id = t.tr('r1')) = 1,
  'T2 : pièce du témoin enregistrée avec son empreinte, rattachée à sa déclaration [W-04]');
insert into t.ids select 'dw', id from documents where witness_id = t.w('w4');
select t.hint($$update witnesses set statement = 'Modifié' where id = t.w('w4')$$, 'WITNESS_CLOSED', 'T2 : déclaration immuable (même pour le serveur) [W-04]');
select t.hint($$update witnesses set status = 'ANOMALY' where id = t.w('w4')$$, 'WITNESS_CLOSED', 'T2 : nature de la déclaration immuable');
select t.hint($$delete from witnesses where id = t.w('w4')$$, 'WITNESS_CLOSED', 'T2 : un témoin ne se supprime pas');
select t.hint($$delete from documents where witness_id = t.w('w4')$$, 'DOCUMENT_LOCKED', 'T2 : pièce du témoin : ni suppression');
select t.hint($$update documents set file_name = 'x' where witness_id = t.w('w4')$$, 'DOCUMENT_LOCKED', 'T2 : pièce du témoin : ni modification');
select t.check(exists (select 1 from notifications where user_id = 'fff00000-0000-4000-8000-000000000001' and event = 'WITNESS_DECLARED'),
  'T2 : le payeur est notifié de la déclaration');
select t.check(exists (select 1 from audit_log where tranche_id = t.tr('r1') and event = 'WITNESS_DECLARED' and actor_id = 'fff00000-0000-4000-8000-000000000004')
           and exists (select 1 from audit_log where tranche_id = t.tr('r1') and event = 'WITNESS_ACCEPTED' and payload->>'consent_version' = 'temoin-2026-11-22'),
  'T2 : acceptation et déclaration journalisées avec leur auteur [T-04]');

-- ===================== T2 : lecture par le payeur, seul lecteur de la déclaration (décision F) =====================
select t.login('fff00000-0000-4000-8000-000000000001');
select t.check((select e->>'status' = 'CONFIRMED' and e->>'statement' like 'Inès est bien inscrite%' and e->>'name' = 'Témoin F (test)'
                       and e->>'level' = 'N1' and e->>'hasLink' = 'false' and jsonb_array_length(e->'documents') = 1
                  from (select t.wit('r1', 'w4') e) s),
  'T2 : le payeur lit la déclaration : nature, texte, témoin vérifié, pièce [W-04]');
select t.check(t.wit('r1', 'w8')->>'hasLink' = 'true' and t.wit('r1', 'w8')->>'linkDetail' = 'Cousin du demandeur',
  'T2 : le lien déclaré est montré au payeur [W-03]');
select t.check(not (t.wit('r1', 'w4') ? 'invitedPhone'), 'T2 : numéro d’un témoin inscrit jamais renvoyé');
select t.check(not exists (select 1 from jsonb_array_elements(t.payer_view('r1')->'documents') d where d->>'kind' = 'WITNESS_EVIDENCE'),
  'T2 : la pièce du témoin n’est pas mêlée aux pièces de la demande');
select t.ok($$select get_document_access(t.w('dw'))$$, 'T2 : le payeur ouvre la pièce du témoin');
select t.check((t.payer_view('r1')->>'witnessPending')::int = 0, 'T2 : déclaration reçue : plus d’attente [W-06]');
select t.login('fff00000-0000-4000-8000-000000000002');
select t.check((select e->'documents' from jsonb_array_elements(requester_requests()) e where e->>'txId' = 'fff10000-0000-4000-8000-000000000001')::text !~ 'WITNESS',
  'T2 : le demandeur ne voit pas la pièce du témoin');
select t.check(requester_requests()::text !~ 'Inès est bien inscrite' and requester_requests()::text !~ 'Cousin du demandeur',
  'T2 : le demandeur ne lit ni la déclaration ni le lien (décision F)');
select t.check(exists (select 1 from jsonb_array_elements(requester_requests()) e, jsonb_array_elements(e->'timeline') x
                        where e->>'txId' = 'fff10000-0000-4000-8000-000000000001' and x->>'event' = 'WITNESS_DECLARED' and x->>'actor' = 'WITNESS'),
  'T2 : le demandeur voit l’événement « le témoin a déclaré » dans sa chronologie (décision F)');
select t.hint($$select get_document_access(t.w('dw'))$$,
  'NOT_FOUND', 'T2 : le demandeur n’ouvre pas la pièce du témoin');
select t.check((select count(*) from documents where tx_id = 'fff10000-0000-4000-8000-000000000001' and kind = 'WITNESS_EVIDENCE') = 0,
  'T2 : lecture directe : la pièce du témoin est invisible au demandeur (règle docs_read)');
select t.check(not exists (select 1 from jsonb_array_elements(requester_requests()) e, jsonb_array_elements(e->'timeline') x
                            where x->>'event' = 'WITNESS_DOCUMENT_ADDED'),
  'T2 : chronologie : l’ajout des pièces du témoin n’y figure pas');

-- ===================== T2 : témoin retiré, attente levée, refus, anomalie (décision C) [W-06] =====================
select t.designate('r2', '+33625800004', 'w4b');
select t.designate('r2', '+33625800008', 'w8b');
select t.login('fff00000-0000-4000-8000-000000000001');
select t.check((t.payer_view('r2')->>'witnessPending')::int = 2, 'T2 : deux témoins bloquants attendus');
select t.check(update_witness(t.w('w4b'), 'STOP_WAITING')->>'blocking' = 'false', 'T2 : le payeur ne veut plus attendre ce témoin (décision C) [W-06]');
select t.check(update_witness(t.w('w8b'), 'REMOVE')->>'removed' = 'true', 'T2 : le payeur retire un témoin sans réponse (décision C)');
select t.hint($$select update_witness(t.w('w8b'), 'STOP_WAITING')$$, 'WITNESS_CLOSED', 'T2 : témoin retiré : plus aucune action');
select t.hint($$select update_witness(t.w('w4'), 'REMOVE')$$, 'WITNESS_CLOSED', 'T2 : témoin ayant déclaré : il ne se retire plus (décision C)');
select t.hint($$select update_witness(t.w('w4b'), 'NOPE')$$, 'VALIDATION', 'T2 : action inconnue');
select t.check((t.payer_view('r2')->>'witnessPending')::int = 0, 'T2 : plus d’attente : la demande est payable [W-06]');
select t.login('fff00000-0000-4000-8000-000000000002');
select t.hint($$select update_witness(t.w('w4b'), 'REMOVE')$$, 'WITNESS_NOT_FOUND', 'T2 : le demandeur ne retire pas un témoin');
select t.login('fff00000-0000-4000-8000-000000000008');
select t.hint($$select witness_request_view(t.w('w8b'))$$, 'WITNESS_NOT_FOUND', 'T2 : témoin retiré : il ne lit plus la demande [W-07]');
select t.hint($$select t.accept('w8b')$$, 'WITNESS_NOT_FOUND', 'T2 : témoin retiré : il ne peut plus accepter');
select t.login('fff00000-0000-4000-8000-000000000004');
select t.check(t.accept('w4b')->>'status' = 'ACCEPTED' and (witness_request_view(t.w('w4b'))->>'blocking')::boolean = false,
  'T2 : le témoin non attendu peut encore déclarer');
-- Refus de l’invitation : il ne bloque plus.
select t.designate('r4', '+33625800004', 'w4d');
select t.designate('r4', '+33625800008', 'w8d');
select t.login('fff00000-0000-4000-8000-000000000004');
select t.check(decline_witness(t.w('w4d'))->>'status' = 'DECLINED', 'T2 : le témoin décline l’invitation');
select t.hint($$select t.accept('w4d')$$, 'WITNESS_CLOSED', 'T2 : invitation déclinée : plus d’acceptation');
select t.admin();
select t.check(exists (select 1 from notifications where user_id = 'fff00000-0000-4000-8000-000000000001' and event = 'WITNESS_DECLINED'),
  'T2 : le payeur est notifié du refus');
-- Anomalie signalée : la déclaration lève l’attente, quelle que soit sa nature.
select t.login('fff00000-0000-4000-8000-000000000008');
select t.accept('w8d');
select t.check(submit_witness_statement(t.w('w8d'), 'ANOMALY', 'La classe indiquée n’existe pas dans cet établissement.', '[]')->>'status' = 'ANOMALY',
  'T2 : le témoin signale une anomalie [W-04]');
select t.login('fff00000-0000-4000-8000-000000000001');
select t.check((t.payer_view('r4')->>'witnessPending')::int = 0, 'T2 : anomalie déclarée : l’attente est levée (règle validée) [W-06]');
select t.check(t.wit('r4', 'w8d')->>'status' = 'ANOMALY' and t.wit('r4', 'w4d')->>'status' = 'DECLINED', 'T2 : le payeur voit l’anomalie et le refus');

-- ===================== T2 : paiement après la déclaration [W-06] =====================
select t.check((start_payment(t.tr('r1'), 'lotf-t2-pay-0003')->>'status') in ('INITIATED','PENDING','SUCCEEDED'),
  'T2 : déclaration reçue : le paiement passe [W-06]');
select t.admin();
select t.check((select status from tranches where id = t.tr('r1')) = 'ACCEPTED', 'T2 : demande acceptée après la déclaration du témoin [W-06]');
select t.login('fff00000-0000-4000-8000-000000000008');
select t.hint($$select submit_witness_statement(t.w('w8'), 'CONFIRMED', 'Trop tard', '[]')$$, 'WITNESS_CLOSED',
  'T2 : demande payée : plus de déclaration attendue');
select t.login('fff00000-0000-4000-8000-000000000001');
select t.hint($$select designate_witness(t.tr('r1'), '+33625800006', 'Inscription', true)$$, 'NOT_PAYABLE', 'T2 : demande payée : plus de nouveau témoin');

-- ===================== Remise à zéro de démonstration (développement) =====================
select t.login('fff00000-0000-4000-8000-000000000002');
select t.ok($$select demo_reset()$$, 'demo_reset : les opérations avec témoins et pièces de témoin s’effacent (développement seulement)');
select t.admin();
select t.check(not exists (select 1 from witnesses where tx_id::text like 'fff10000-%')
           and not exists (select 1 from documents where tx_id::text like 'fff10000-%'),
  'demo_reset : témoins et pièces partis avec leurs opérations');

-- ===================== Visiteur [T-01] =====================
select t.anon();
select t.check(t.denied($$select witness_invitations()$$) and t.denied($$select * from witnesses$$), 'Visiteur : ni fonction ni table des témoins [T-01]');
select t.admin();
select t.check(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')),
  'aucune fonction du schéma public exécutable par anon [T-01]');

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
