-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 14_finition.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test de la finition avant le pilote : migrations 0055 et 0056. Même format que 13_lotf.sql : utilisateurs fictifs, rôles
-- réels (authenticated, anon), tout est annulé à la fin (ROLLBACK), le résumé échoue au moindre FAIL. Empreintes tirées au
-- hasard à chaque exécution : aucune donnée existante du projet ne crée ni ne masque un signalement de ce test.
-- Prérequis : 0001 à 0056 appliquées, app_config.mock_mode = 'true' (projet de développement).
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
create function t.denied(sql text) returns boolean language plpgsql as $$
begin
  begin execute sql; exception when insufficient_privilege then return true; end;
  return false;
end $$;
create function t.fails(sql text) returns boolean language plpgsql as $$
begin
  begin execute sql; exception when others then return true; end;
  return false;
end $$;
create table t.ids (k text primary key, v uuid);
create table t.txt (k text primary key, v text);
grant usage on schema t to anon, authenticated;
grant all on all tables in schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

insert into auth.users(id, phone) values
 ('fff40000-0000-4000-8000-000000000001','33625840001'),   -- payeur
 ('fff40000-0000-4000-8000-000000000002','33625840002'),   -- demandeuse A (N1)
 ('fff40000-0000-4000-8000-000000000003','33625840003'),   -- demandeur B (N1), autre initiateur
 ('fff40000-0000-4000-8000-000000000004','33625840004'),   -- validateur
 ('fff40000-0000-4000-8000-000000000005','33625840005'),   -- validateur partie (payeur de l’opération de B)
 ('fff40000-0000-4000-8000-000000000006','33625840006'),   -- utilisateur ordinaire (compte signalé)
 ('fff40000-0000-4000-8000-000000000007','33625840007');   -- utilisateur ordinaire étranger
update profiles p set full_name = v.n, platform_role = v.r::platform_role, primary_role = v.pr, enrolment_level = v.l
from (values ('fff40000-0000-4000-8000-000000000001'::uuid, 'Paul Test FIN', 'USER', 'PAYER', 'N0'),
             ('fff40000-0000-4000-8000-000000000002'::uuid, 'Awa Test FIN', 'USER', 'REQUESTER', 'N1'),
             ('fff40000-0000-4000-8000-000000000003'::uuid, 'Bruno Test FIN', 'USER', 'REQUESTER', 'N1'),
             ('fff40000-0000-4000-8000-000000000004'::uuid, 'Validateur FIN (test)', 'VALIDATOR', null, 'N0'),
             ('fff40000-0000-4000-8000-000000000005'::uuid, 'Validateur partie FIN (test)', 'VALIDATOR', null, 'N0'),
             ('fff40000-0000-4000-8000-000000000006'::uuid, 'Compte signalé FIN (test)', 'USER', 'PAYER', 'N0'),
             ('fff40000-0000-4000-8000-000000000007'::uuid, 'Étranger FIN (test)', 'USER', 'PAYER', 'N0')) v(id, n, r, pr, l)
where p.id = v.id;
select t.check((select value from app_config where key = 'mock_mode') = 'true', 'prérequis : mock_mode = true');

-- ---------- T4 : empreinte obligatoire (0055) ----------
select t.check((select value from app_config where key = 'require_content_hash') = 'true', 'T4 : require_content_hash = true [point 76]');

-- Opération soumise par un initiateur, une pièce d’empreinte donnée ; garde l’opération et la pièce sous p_key.
create function t.submit(p_tx uuid, p_key text, p_by uuid, p_payer text, p_hash text, p_submit boolean default true) returns void language plpgsql as $$
declare d jsonb;
begin
  perform t.login(p_by);
  perform save_draft(jsonb_build_object('id', p_tx, 'vertical', 'EDUCATION', 'creatorRole', 'REQUESTER', 'counterpartyPhone', p_payer,
    'amountMinor', '150000', 'currency', 'XAF', 'purpose', 'Scolarité (test FIN)', 'planType', 'SINGLE', 'beneficiaryName', 'Inès (test)',
    'desiredDate', to_char(current_date + 10, 'YYYY-MM-DD'),
    'provider', jsonb_build_object('name', 'École FIN (test)', 'invitedPhone', '+237625840009'),
    'tranches', jsonb_build_array(jsonb_build_object('label', 'Scolarité', 'amountMinor', '150000'))));
  d := add_document(p_tx, 'ENROLMENT_CERTIFICATE', p_tx::text || '/ENROLMENT_CERTIFICATE/a.pdf', 'attestation.pdf', 'application/pdf', 1000, p_hash);
  -- Tout le test tient dans une transaction (now() constant) : date d’envoi croissante, pour un ordre des pièces indépendant
  -- des identifiants tirés au hasard (la pièce signalée est la plus récente). Brouillon : pièce encore modifiable.
  perform t.admin();
  update documents set created_at = clock_timestamp() where id = (d->>'id')::uuid;
  perform t.login(p_by);
  if p_submit then perform submit_operation(p_tx); end if;
  perform t.admin();
  insert into t.ids values (p_key, p_tx), (p_key || '_doc', (d->>'id')::uuid);
end $$;
grant execute on function t.submit(uuid, text, uuid, text, text, boolean) to authenticated;
create function t.id(p_key text) returns uuid language sql as $$ select v from t.ids where k = p_key $$;
create function t.sig(p_key text) returns text language sql as $$ select 'DOC-' || t.id(p_key || '_doc') $$;
create function t.acc(p_key text) returns text language sql as $$ select v from t.txt where k = p_key $$;
create function t.row(p_signal text) returns jsonb language sql as $$
  select e from jsonb_array_elements(signal_queue()) e where e->>'id' = p_signal
$$;
grant execute on function t.id(text), t.sig(text), t.acc(text), t.row(text) to authenticated;

-- Empreintes du test : H (réutilisée), H2 (unique), H3 (réutilisée une seconde fois).
insert into t.txt values ('H', encode(extensions.digest(random()::text, 'sha256'), 'hex')),
                         ('H2', encode(extensions.digest(random()::text, 'sha256'), 'hex')),
                         ('H3', encode(extensions.digest(random()::text, 'sha256'), 'hex'));
-- A soumet op1 (H) ; B soumet op2 (H), payée par le validateur partie ; A soumet op3 (H : même initiatrice qu’op1, mais
-- op2 de B la précède) ; A soumet op5 (H2, unique) ; B garde un brouillon (H) jamais soumis ; B soumet op6 et A op7 (H3).
select t.submit('fff41000-0000-4000-8000-000000000001', 'op1', 'fff40000-0000-4000-8000-000000000002', '+33625840001', (select v from t.txt where k = 'H'));
select t.submit('fff41000-0000-4000-8000-000000000002', 'op2', 'fff40000-0000-4000-8000-000000000003', '+33625840005', (select v from t.txt where k = 'H'));
select t.submit('fff41000-0000-4000-8000-000000000005', 'op5', 'fff40000-0000-4000-8000-000000000002', '+33625840001', (select v from t.txt where k = 'H2'));
select t.submit('fff41000-0000-4000-8000-000000000004', 'draft', 'fff40000-0000-4000-8000-000000000003', '+33625840001', (select v from t.txt where k = 'H'), false);
select t.submit('fff41000-0000-4000-8000-000000000006', 'op6', 'fff40000-0000-4000-8000-000000000003', '+33625840001', (select v from t.txt where k = 'H3'));
select t.submit('fff41000-0000-4000-8000-000000000007', 'op7', 'fff40000-0000-4000-8000-000000000002', '+33625840001', (select v from t.txt where k = 'H3'));
select t.check((select count(*) from transactions where id in (t.id('op1'), t.id('op2'), t.id('op6'), t.id('op7')) and status = 'ACTIVE') = 4,
  'prérequis : quatre opérations actives dès la soumission');

-- Activité suspecte (0008) : le compte ordinaire, et le validateur lui-même.
insert into security_events(user_id, kind, detail) values
  ('fff40000-0000-4000-8000-000000000006', 'SUSPICIOUS_ACTIVITY', '{"reason":"REFERENCE_FAILURES","count":11,"window":"1 hour"}'),
  ('fff40000-0000-4000-8000-000000000004', 'SUSPICIOUS_ACTIVITY', '{"reason":"REFERENCE_FAILURES","count":10,"window":"1 hour"}');
insert into t.txt select 'accX', 'ACC-' || id from security_events where user_id = 'fff40000-0000-4000-8000-000000000006' order by id desc limit 1;
insert into t.txt select 'accV', 'ACC-' || id from security_events where user_id = 'fff40000-0000-4000-8000-000000000004' order by id desc limit 1;

-- ---------- Droits ----------
-- Droits déclarés (0057) : aucun pour anon ni authenticated, même ceux qu’un projet Supabase accorde par défaut à toute
-- nouvelle table (TRUNCATE contournerait l’ajout seul) ; idem pour witnesses (0054), l’autre table créée depuis le lot D.
select t.check(not has_table_privilege('anon', 'public.signal_decisions', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
           and not has_table_privilege('authenticated', 'public.signal_decisions', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
           and not has_sequence_privilege('anon', 'public.signal_decisions_id_seq', 'USAGE,SELECT,UPDATE')
           and not has_sequence_privilege('authenticated', 'public.signal_decisions_id_seq', 'USAGE,SELECT,UPDATE'),
  'signal_decisions : aucun droit pour anon ni authenticated (accès par les fonctions seulement, 0057)');
select t.check(not has_table_privilege('anon', 'public.witnesses', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
           and not has_table_privilege('authenticated', 'public.witnesses', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'),
  'witnesses : aucun droit pour anon ni authenticated (0054, rappelé par 0057)');
select t.check(not exists (select 1 from pg_constraint where conrelid = 'public.signal_decisions'::regclass and contype = 'f'
                             and confrelid = 'public.transactions'::regclass),
  'signal_decisions : aucune clé étrangère vers transactions (l’identifiant reste, comme le journal d’audit, 0057)');
select t.anon();
select t.check(t.denied($$select 1 from signal_decisions$$), 'table des décisions : rien pour anon (avant connexion)');
select t.check(t.denied($$select signal_history('ACC-1')$$), 'anon : signal_history non exécutable');
select t.check(t.denied($$select signal_queue()$$), 'anon : signal_queue non exécutable');
select t.check(t.denied($$select decide_signal('ACC-1', 'DISMISS', 'motif')$$), 'anon : decide_signal non exécutable');
select t.admin();
select t.login('fff40000-0000-4000-8000-000000000007');
select t.hint($$select signal_queue()$$, 'VALIDATOR_ONLY', 'utilisateur ordinaire : file refusée');
select t.hint($$select decide_signal(t.acc('accX'), 'DISMISS', 'Faux positif')$$, 'VALIDATOR_ONLY', 'utilisateur ordinaire : décision refusée');
select t.check(t.denied($$insert into signal_decisions(signal, action, reason, decided_by) values ('ACC-1', 'DISMISSED', 'motif', auth.uid())$$),
  'aucune écriture directe dans signal_decisions');
select t.check(t.denied($$select 1 from signal_decisions$$), 'utilisateur ordinaire : aucune décision lisible');
select t.hint($$select signal_history(t.acc('accX'))$$, 'VALIDATOR_ONLY', 'utilisateur ordinaire : historique refusé');
select t.admin();

-- ---------- File du validateur ----------
select t.login('fff40000-0000-4000-8000-000000000004');
select t.check((select e->>'source' = 'ACCOUNT' and e->>'kind' = 'REFERENCE_FAILURES' and e->>'state' = 'OPEN' and (e->>'count')::int = 11
                       and e->>'accountRef' = 'fff40000' and e->'actions' = '["DISMISS"]'::jsonb and not (e->>'isParty')::boolean
                  from (select t.row(t.acc('accX')) e) x),
  'compte signalé : trop de références inconnues, 11 échecs, « Classer sans suite » seulement [Q4 a, Q4 b]');
select t.check((select (e->>'isParty')::boolean and e->'actions' = '[]'::jsonb from (select t.row(t.acc('accV')) e) x),
  'son propre compte : visible, aucune action [Q4 d]');
select t.check((select e->>'source' = 'DOCUMENT' and e->>'kind' = 'DOCUMENT_REUSED' and e->>'state' = 'OPEN'
                       and e->>'txId' = t.id('op2')::text and e->>'reference' = _tx_ref(t.id('op2'))
                       and e->>'otherReference' = _tx_ref(t.id('op1')) and (e->>'otherCount')::int = 1 and e->>'documentKind' = 'ENROLMENT_CERTIFICATE'
                       and e->'actions' = '["SUSPEND","DISMISS"]'::jsonb and not (e->>'isParty')::boolean
                  from (select t.row(t.sig('op2')) e) x),
  'pièce réutilisée par un autre demandeur : op2 (B) reprend la pièce d’op1 (A) ; suspendre ou classer [Q4 a]');
select t.check(t.row(t.sig('op1')) is null, 'la première pièce n’est pas signalée (seule la reprise l’est)');
select t.check(t.row(t.sig('op5')) is null, 'pièce unique : aucun signalement');
select t.check(t.row(t.sig('draft')) is null, 'brouillon jamais soumis : aucun signalement');
select t.check((select e->>'otherReference' = _tx_ref(t.id('op6')) from (select t.row(t.sig('op7')) e) x),
  'op7 (A) reprend la pièce d’op6 (B) : signalée, avec la référence de l’opération d’origine');
select t.admin();
select t.login('fff40000-0000-4000-8000-000000000005');
select t.check((select (e->>'isParty')::boolean and e->'actions' = '[]'::jsonb from (select t.row(t.sig('op2')) e) x),
  'validateur partie à op2 : signalement visible, aucune action [Q4 d]');
select t.hint($$select decide_signal(t.sig('op2'), 'SUSPEND', 'Facture identique à une autre opération')$$, 'VALIDATOR_IS_PARTY',
  'validateur partie : suspension refusée [Q4 d]');
select t.hint($$select decide_signal(t.sig('op2'), 'DISMISS', 'Sans suite')$$, 'VALIDATOR_IS_PARTY', 'validateur partie : classement refusé');
select t.admin();

-- ---------- Compte : « Classer sans suite » avec motif ----------
select t.login('fff40000-0000-4000-8000-000000000004');
select t.hint($$select decide_signal(t.acc('accX'), 'SUSPEND', 'Compte suspect')$$, 'VALIDATION', 'compte : pas de suspension (Q4 b)');
select t.hint($$select decide_signal(t.acc('accX'), 'DISMISS', '  ')$$, 'REASON_REQUIRED', 'motif obligatoire');
select t.hint($$select decide_signal(t.acc('accX'), 'DISMISS', 'ok')$$, 'REASON_REQUIRED', 'motif de 3 caractères au moins');
select t.hint($$select decide_signal(t.acc('accV'), 'DISMISS', 'Mes propres essais')$$, 'VALIDATOR_IS_PARTY', 'son propre compte : refusé [Q4 d]');
select t.check((t.j($$select decide_signal(t.acc('accX'), 'DISMISS', '  Erreurs de saisie d’un utilisateur âgé, vérifié par téléphone  ')$$)->>'state') = 'CLOSED',
  'compte classé sans suite');
select t.hint($$select decide_signal(t.acc('accX'), 'DISMISS', 'Encore')$$, 'ALREADY_DECIDED', 'déjà classé : refusé');
select t.check(t.row(t.acc('accX')) is null, 'compte classé : retiré de la file');
select t.admin();   -- lecture de la table : propriétaire de la base (0057 : aucun droit direct pour le personnel)
select t.check((select count(*) = 1 and bool_and(action = 'DISMISSED' and tx_id is null and decided_by = 'fff40000-0000-4000-8000-000000000004'
                       and reason = 'Erreurs de saisie d’un utilisateur âgé, vérifié par téléphone')
                  from signal_decisions where signal = t.acc('accX')),
  'décision journalisée (motif nettoyé, auteur, sans opération)');
select t.login('fff40000-0000-4000-8000-000000000004');

-- ---------- Opération : suspendre, puis lever la suspension ----------
select t.hint($$select decide_signal(t.sig('op2'), 'LIFT', 'Levée prématurée')$$, 'TRANSITION_UNKNOWN', 'lever avant toute suspension : refusé');
select t.hint($$select decide_signal(t.sig('op2'), 'SUSPEND', '')$$, 'REASON_REQUIRED', 'suspension : motif obligatoire');
select t.check((t.j($$select decide_signal(t.sig('op2'), 'SUSPEND', 'Facture identique à celle d’une autre opération')$$)->>'state') = 'SUSPENDED',
  'opération suspendue depuis le signalement');
select t.admin();
select t.check((select status from transactions where id = t.id('op2')) = 'SUSPENDED', 'opération SUSPENDED [B-04]');
select t.check(exists (select 1 from audit_log where tx_id = t.id('op2') and event = 'OPERATION_SUSPENDED' and to_status = 'SUSPENDED'
                         and actor_id = 'fff40000-0000-4000-8000-000000000004' and payload->>'signal' = t.sig('op2')
                         and payload->>'reason' = 'Facture identique à celle d’une autre opération'),
  'suspension au journal d’audit de l’opération, avec le signalement et le motif');
select t.login('fff40000-0000-4000-8000-000000000005');
select t.hint($$select get_quote((select id from tranches where tx_id = t.id('op2') limit 1), null, 'CARD')$$, 'OPERATION_SUSPENDED',
  'opération suspendue : aucun paiement (devis refusé au payeur) [B-04]');
select t.admin();
select t.login('fff40000-0000-4000-8000-000000000004');
select t.check((select e->>'state' = 'SUSPENDED' and e->'actions' = '["LIFT"]'::jsonb from (select t.row(t.sig('op2')) e) x),
  'file : « Lever la suspension » seulement');
select t.hint($$select decide_signal(t.sig('op2'), 'SUSPEND', 'Deuxième fois')$$, 'ALREADY_DECIDED', 'deuxième suspension refusée');
select t.hint($$select decide_signal(t.sig('op2'), 'DISMISS', 'Sans suite')$$, 'ALREADY_DECIDED', 'classer une opération suspendue : refusé (lever d’abord)');
select t.hint($$select decide_signal(t.sig('op2'), 'LIFT', 'no')$$, 'REASON_REQUIRED', 'levée : motif obligatoire [Q4 c]');
select t.check((t.j($$select decide_signal(t.sig('op2'), 'LIFT', 'Facture authentique, confirmée par l’établissement')$$)->>'state') = 'CLOSED',
  'suspension levée [Q4 c]');
select t.admin();
select t.check((select status from transactions where id = t.id('op2')) = 'ACTIVE', 'opération de nouveau active');
select t.check(exists (select 1 from audit_log where tx_id = t.id('op2') and event = 'OPERATION_RESUMED' and to_status = 'ACTIVE'
                         and payload->>'signal' = t.sig('op2')),
  'levée au journal d’audit de l’opération');
select t.check((select string_agg(action, ',' order by id) from signal_decisions where signal = t.sig('op2')) = 'SUSPENDED,LIFTED',
  'décisions du signalement : SUSPENDED puis LIFTED');
select t.login('fff40000-0000-4000-8000-000000000004');
select t.check(t.row(t.sig('op2')) is null, 'suspension levée : signalement retiré de la file');
select t.hint($$select decide_signal(t.sig('op2'), 'LIFT', 'Encore une fois')$$, 'TRANSITION_UNKNOWN', 'deuxième levée refusée');

-- ---------- Opération : « Classer sans suite » ----------
select t.admin();
insert into t.txt select 'notif7', count(*)::text from notifications where tx_id = t.id('op7');
select t.login('fff40000-0000-4000-8000-000000000004');
select t.check((t.j($$select decide_signal(t.sig('op7'), 'DISMISS', 'Même établissement, deux enfants inscrits')$$)->>'state') = 'CLOSED',
  'opération : classée sans suite');
select t.admin();
select t.check((select status from transactions where id = t.id('op7')) = 'ACTIVE', 'classée sans suite : l’opération reste active');
select t.check(exists (select 1 from audit_log where tx_id = t.id('op7') and event = 'SIGNAL_DISMISSED' and payload->>'signal' = t.sig('op7')
                         and payload->>'reason' = 'Même établissement, deux enfants inscrits'),
  'classement au journal d’audit de l’opération');
select t.check((select count(*)::text from notifications where tx_id = t.id('op7')) = (select v from t.txt where k = 'notif7'),
  'aucune alerte aux parties pour un signalement');
select t.login('fff40000-0000-4000-8000-000000000002');
select t.check(not exists (select 1 from jsonb_array_elements(request_timeline(t.id('op7'))) e where e->>'event' in ('SIGNAL_DISMISSED')),
  'la demandeuse ne voit pas le signalement dans sa chronologie');
select t.check(t.denied($$select 1 from signal_decisions$$), 'une partie ne lit aucune décision du bureau');
select t.admin();

-- ---------- Erreurs et journal en ajout seul ----------
select t.login('fff40000-0000-4000-8000-000000000004');
select t.hint($$select decide_signal('DOC-' || gen_random_uuid(), 'DISMISS', 'Inconnu')$$, 'NOT_FOUND', 'pièce inconnue');
select t.hint($$select decide_signal('DOC-' || t.id('op5_doc'), 'DISMISS', 'Pas un signalement')$$, 'NOT_FOUND', 'pièce non réutilisée : pas un signalement');
select t.hint($$select decide_signal('ACC-0', 'DISMISS', 'Inconnu')$$, 'NOT_FOUND', 'événement inconnu');
select t.hint($$select decide_signal('XYZ', 'DISMISS', 'Inconnu')$$, 'NOT_FOUND', 'identifiant mal formé');
select t.hint($$select decide_signal(t.sig('op6'), 'ANNULER', 'Inconnu')$$, 'VALIDATION', 'action inconnue');
select t.admin();
select t.check(t.fails($$update signal_decisions set reason = 'autre' where signal = t.acc('accX')$$), 'décision non modifiable');
select t.check(t.fails($$delete from signal_decisions where signal = t.acc('accX')$$), 'décision non supprimable');

-- ---------- Historique et effacement de démonstration (0057) ----------
select t.login('fff40000-0000-4000-8000-000000000004');
select t.check(t.denied($$select 1 from signal_decisions$$), 'validateur : aucune lecture directe de la table (fonctions seulement)');
select t.check((select string_agg(d->>'action', ',') from jsonb_array_elements(signal_history(t.sig('op2'))->'decisions') d) = 'SUSPENDED,LIFTED'
           and signal_history(t.sig('op2'))->>'state' = 'CLOSED' and signal_history(t.sig('op2'))->>'txId' = t.id('op2')::text,
  'signal_history : décisions, état et opération d’un signalement levé');
select t.admin();
insert into app_config(key, value) values ('mock_mode', 'true') on conflict (key) do update set value = 'true';
-- B a créé op2 (suspendue puis levée par le bureau) : demo_reset efface ses dossiers, les décisions restent.
select t.login('fff40000-0000-4000-8000-000000000003');
select t.check(demo_reset() >= 1, 'demo_reset fonctionne après une décision de signalement');
select t.admin();
select t.check(not exists (select 1 from transactions where id = t.id('op2')), 'demo_reset : opération de test effacée');
select t.check((select string_agg(action, ',' order by id) from signal_decisions where tx_id = t.id('op2')) = 'SUSPENDED,LIFTED',
  'décisions gardées, avec l’identifiant de l’opération effacée (ajout seul)');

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
