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
 ('fdb00000-0000-4000-8000-000000000012','lotb-mail-2@example.test');   -- compte e-mail, numéro ajouté après coup
update profiles set primary_role = 'REQUESTER', enrolment_level = 'N1', full_name = 'Demandeur B (test)' where id = 'fdb00000-0000-4000-8000-000000000006';
update profiles set platform_role = 'VALIDATOR', full_name = 'Validateur B (test)' where id = 'fdb00000-0000-4000-8000-000000000007';
update profiles set full_name = 'Payeur B (test)' where id = 'fdb00000-0000-4000-8000-000000000001';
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
