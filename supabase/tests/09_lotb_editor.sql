-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 09_lotb.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test du lot B (connexion complète, téléphone obligatoire, enrôlement N1 et N2) : migrations 0036 et suivantes.
-- Même format que 08_lota.sql : utilisateurs fictifs, rôles réels (authenticated, anon), tout est annulé à la fin
-- (ROLLBACK), le résumé échoue au moindre FAIL. La RLS filtre en silence : un refus est vérifié par la valeur relue.
-- Identifiants des critères du livrable 13 entre crochets (C-06, V-03…).
-- Prérequis : 0001 à 0036 appliquées, app_config.mock_mode = 'true' (projet de développement).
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
create table t.ids (k text primary key, v uuid);
create table t.res (k text primary key, v jsonb);
grant usage on schema t to anon, authenticated;
grant all on all tables in schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

-- Comptes : un compte par numéro (comme une connexion par SMS) et un compte par e-mail, sans numéro.
insert into auth.users(id, phone) values
 ('fdb00000-0000-4000-8000-000000000001','33625580001'),   -- payeur, numéro vérifié
 ('fdb00000-0000-4000-8000-000000000006','33625580006'),   -- demandeur N1 (initiateur)
 ('fdb00000-0000-4000-8000-000000000007','33625580007');   -- validateur non partie
insert into auth.users(id, email) values
 ('fdb00000-0000-4000-8000-000000000011','lotb-mail-1@example.test'),   -- compte e-mail sans numéro
 ('fdb00000-0000-4000-8000-000000000012','lotb-mail-2@example.test'),   -- compte e-mail, numéro ajouté après coup
 ('fdb00000-0000-4000-8000-000000000013','lotb-staff@example.test');    -- validateur connecté par e-mail, sans numéro
update profiles set primary_role = 'REQUESTER', enrolment_level = 'N1', full_name = 'Demandeur B (test)' where id = 'fdb00000-0000-4000-8000-000000000006';
update profiles set platform_role = 'VALIDATOR', full_name = 'Validateur B (test)' where id = 'fdb00000-0000-4000-8000-000000000007';
update profiles set full_name = 'Payeur B (test)' where id = 'fdb00000-0000-4000-8000-000000000001';
update profiles set platform_role = 'VALIDATOR', full_name = 'Validateur e-mail (test)' where id = 'fdb00000-0000-4000-8000-000000000013';
-- Demande santé d’un demandeur N1, payeur désigné par son numéro (p_payer).
create function t.health_request(p_id uuid, p_payer text) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'vertical', 'HEALTH', 'creatorRole', 'REQUESTER', 'counterpartyPhone', p_payer,
    'amountMinor', '180000', 'currency', 'XAF', 'purpose', 'Soins (test B)', 'beneficiaryReference', 'RM-12',
    'desiredDate', to_char(current_date + 10, 'YYYY-MM-DD'), 'planType', 'SINGLE',
    'provider', jsonb_build_object('name', 'Clinique B (test)', 'invitedPhone', '+237625580002'),
    'tranches', jsonb_build_array(jsonb_build_object('label', 'Soins', 'amountMinor', '180000')))
$$;
grant execute on function t.health_request(uuid, text) to authenticated;
select t.check((select value from app_config where key = 'mock_mode') = 'true', 'prérequis : mock_mode = true');

-- ===================== T2 : réglages (0036) =====================
select t.check((select value from app_config where key = 'require_phone') = 'true', 'T2 : require_phone vaut true par défaut');
select t.check((select value from app_config where key = 'password_min_length') = '10', 'T2 : password_min_length = 10');
select t.login('fdb00000-0000-4000-8000-000000000011');
select t.check((select value from app_config where key = 'require_phone') = 'true', 'T2 : require_phone lisible par un utilisateur connecté');
select t.check(t.n_updated($$update app_config set value = 'false' where key = 'require_phone'$$) = 0
           or (select value from app_config where key = 'require_phone') = 'true', 'T2 : require_phone non modifiable par un utilisateur');
select t.admin();
select t.check((select value from app_config where key = 'require_phone') = 'true', 'T2 : require_phone relu inchangé');

-- ===================== T5 : numéro vérifié exigé pour agir comme partie (0037) =====================
-- Compte e-mail sans numéro : il consulte, il n’agit pas [C-06].
select t.login('fdb00000-0000-4000-8000-000000000011');
select t.hint($$select save_draft(jsonb_build_object('id', 'fdb10000-0000-4000-8000-000000000001', 'vertical', 'HEALTH', 'creatorRole', 'PAYER'))$$,
  'PHONE_REQUIRED', 'T5 : sans numéro, créer un brouillon est refusé');
select t.hint($$select claim_presentation_token('REF-INCONNUE-0000')$$, 'PHONE_REQUIRED', 'T5 : sans numéro, prendre un QR de présentation est refusé');
select t.hint($$select submit_enrolment('N1', '[{"kind":"ID_DOCUMENT","path":"fdb00000-0000-4000-8000-000000000011/a.jpg"}]'::jsonb)$$,
  'PHONE_REQUIRED', 'T5 : sans numéro, déposer un dossier d’enrôlement est refusé');
select t.hint($$select accept_and_pay(gen_random_uuid(), 'cle-idempotence-1', gen_random_uuid())$$, 'PHONE_REQUIRED', 'T5 : sans numéro, accepter et payer est refusé');
select t.hint($$select open_dispute(gen_random_uuid(), 'Prestation non réalisée', 'NOT_DELIVERED')$$, 'PHONE_REQUIRED', 'T5 : sans numéro, contester est refusé');
select t.ok($$select get_drafts()$$, 'T5 : sans numéro, consulter ses brouillons reste possible');
select t.ok($$select my_enrolment()$$, 'T5 : sans numéro, consulter son niveau reste possible');
select t.hint($$update profiles set phone = '33625580099' where id = 'fdb00000-0000-4000-8000-000000000011'$$,
  'PROFILE_PROTECTED', 'T5 : le titulaire ne peut pas s’attribuer un numéro');
select t.admin();
select t.check((select phone from profiles where id = 'fdb00000-0000-4000-8000-000000000011') is null, 'T5 : numéro du profil relu : toujours vide');

-- Réglage désactivé : la garde ne s’applique plus, sans retoucher le code [C-06].
update app_config set value = 'false' where key = 'require_phone';
select t.login('fdb00000-0000-4000-8000-000000000011');
select t.ok($$select save_draft(jsonb_build_object('id', 'fdb10000-0000-4000-8000-000000000002', 'vertical', 'HEALTH', 'creatorRole', 'PAYER'))$$,
  'T5 : require_phone = false : le brouillon est accepté sans numéro');
select t.admin();
update app_config set value = 'true' where key = 'require_phone';
select t.login('fdb00000-0000-4000-8000-000000000011');
select t.hint($$select save_draft(jsonb_build_object('id', 'fdb10000-0000-4000-8000-000000000003', 'vertical', 'HEALTH', 'creatorRole', 'PAYER'))$$,
  'PHONE_REQUIRED', 'T5 : require_phone remis à true : refusé de nouveau');
select t.ok($$select delete_draft('fdb10000-0000-4000-8000-000000000002')$$, 'T5 : retirer son propre brouillon reste possible sans numéro');
select t.admin();

-- Personnel connecté par e-mail, sans numéro : ses fonctions ne sont pas gardées.
select t.login('fdb00000-0000-4000-8000-000000000013');
select t.hint($$select transition_tx(gen_random_uuid(), 'CANCELLED', 'motif du test')$$, 'TX_NOT_FOUND',
  'T5 : transition_tx par le personnel sans numéro : pas de PHONE_REQUIRED (dossier inconnu)');
select t.admin();

-- Numéro ajouté après coup : profil recopié, invitation en attente rattachée [C-08].
select t.login('fdb00000-0000-4000-8000-000000000006');
select save_draft(t.health_request('fdb10000-0000-4000-8000-000000000010', '+33625580912'));
select t.admin();
select t.check((select user_id from transaction_parties where tx_id = 'fdb10000-0000-4000-8000-000000000010' and role = 'PAYER') is null,
  'T5 : invitation par un numéro sans compte : en attente');
update auth.users set phone = '33625580912', phone_confirmed_at = now() where id = 'fdb00000-0000-4000-8000-000000000012';   -- vérification (phone_change)
select t.check((select phone from profiles where id = 'fdb00000-0000-4000-8000-000000000012') = '33625580912', 'T5 : numéro vérifié recopié dans le profil');
select t.check((select user_id from transaction_parties where tx_id = 'fdb10000-0000-4000-8000-000000000010' and role = 'PAYER')
             = 'fdb00000-0000-4000-8000-000000000012', 'T5 : l’invitation en attente est rattachée au compte [C-08]');
select t.login('fdb00000-0000-4000-8000-000000000012');
select t.check(is_party('fdb10000-0000-4000-8000-000000000010'), 'T5 : le compte voit la demande qui l’attendait');
select t.ok($$select save_draft(jsonb_build_object('id', 'fdb10000-0000-4000-8000-000000000011', 'vertical', 'HEALTH', 'creatorRole', 'PAYER'))$$,
  'T5 : avec son numéro vérifié, le compte agit comme partie');
select t.admin();

-- Numéro déjà vérifié sur un autre compte : refusé, sans rien révéler de l’autre compte [C-07].
select t.fails($$update auth.users set phone = '33625580001' where id = 'fdb00000-0000-4000-8000-000000000011'$$,
  'T5 : numéro identique d’un autre compte refusé (unicité d’auth.users : Supabase répond phone_exists, traduit en PHONE_UNAVAILABLE)');
select t.hint($$update auth.users set phone = '+33 6 25 58 00 01' where id = 'fdb00000-0000-4000-8000-000000000011'$$,
  'PHONE_UNAVAILABLE', 'T5 : même numéro écrit autrement : refusé aussi');
select t.check((select phone from profiles where id = 'fdb00000-0000-4000-8000-000000000011') is null
           and (select phone from auth.users where id = 'fdb00000-0000-4000-8000-000000000011') is null,
  'T5 : relu : aucun numéro posé sur le compte');
do $$
declare m text;
begin
  begin update auth.users set phone = '+33 6 25 58 00 01' where id = 'fdb00000-0000-4000-8000-000000000011';
  exception when others then get stacked diagnostics m = message_text; end;
  perform t.check(m is not null and m not like '%Payeur%' and m not like '%fdb00000%' and m not like '%25 58 00 01%',
    'T5 : le message ne nomme ni l’autre compte ni le numéro');
end $$;

-- Droits : rien pour anon ni pour authenticated sur les fonctions internes.
select t.check(not has_function_privilege('anon', '_require_phone(boolean)', 'EXECUTE')
           and not has_function_privilege('authenticated', '_require_phone(boolean)', 'EXECUTE')
           and not has_function_privilege('authenticated', '_attach_phone(uuid, text)', 'EXECUTE')
           and not has_function_privilege('authenticated', '_phone_verified(uuid)', 'EXECUTE'),
  'T5 : fonctions internes non exécutables par anon ni authenticated');
select t.check(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')),
  'T5 : aucune fonction du schéma public exécutable par anon');

-- ===================== Fin =====================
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
