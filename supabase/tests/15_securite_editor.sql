-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 15_securite.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test de la sécurité des droits : migration 0058 (décision SEC-1). Même format que 14_finition.sql : rôles réels (anon,
-- authenticated), tout est annulé à la fin (ROLLBACK), le résumé échoue au moindre FAIL. Aucune donnée n’est créée hors de la
-- transaction ; une table témoin est créée puis annulée.
-- Prérequis : 0001 à 0058 appliquées.
begin;
create schema t;
create table t.results (n serial primary key, ok boolean not null, label text not null);
create function t.check(ok boolean, label text) returns void language plpgsql security definer as $$
begin
  insert into t.results(ok, label) values (coalesce(ok,false), label);
  raise notice '% : %', case when coalesce(ok,false) then 'PASS' else 'FAIL' end, label;
end $$;
create function t.login() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function t.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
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
create function t.denied(sql text) returns boolean language plpgsql as $$
begin
  begin execute sql; exception when insufficient_privilege then return true; end;
  return false;
end $$;
-- Tables et vues du schéma public où anon ou authenticated a encore TRUNCATE, TRIGGER ou REFERENCES.
create function t.dangerous() returns text language sql as $$
  select string_agg(r.rolname || ':' || c.relname, ', ' order by c.relname, r.rolname)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join pg_roles r
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and r.rolname in ('anon', 'authenticated')
     and has_table_privilege(r.rolname, c.oid, 'TRUNCATE,TRIGGER,REFERENCES')
$$;
grant usage on schema t to anon, authenticated;
grant all on all tables in schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

-- ---------- Droits sur les tables existantes ----------
do $$ begin if t.dangerous() is not null then raise notice '   droits restants : %', t.dangerous(); end if; end $$;
select t.check(t.dangerous() is null, 'aucune table ni vue publique : ni TRUNCATE, ni TRIGGER, ni REFERENCES pour anon et authenticated');
select t.check(has_table_privilege('authenticated', 'public.tranches', 'SELECT'),
  'les autres droits restent (tranches lisible par authenticated, sous RLS)');

-- ---------- Futures tables (privilèges par défaut) ----------
create table public._t_securite_probe (id int);
select t.check(not has_table_privilege('anon', 'public._t_securite_probe', 'TRUNCATE,TRIGGER,REFERENCES')
           and not has_table_privilege('authenticated', 'public._t_securite_probe', 'TRUNCATE,TRIGGER,REFERENCES'),
  'nouvelle table : ni TRUNCATE, ni TRIGGER, ni REFERENCES par défaut pour anon et authenticated');
drop table public._t_securite_probe;

-- ---------- Purge refusée ----------
select t.anon();
select t.check(t.denied($$truncate audit_log$$) and t.denied($$truncate ledger_entries$$), 'anon : TRUNCATE refusé (droit)');
select t.admin();
select t.login();
select t.check(t.denied($$truncate audit_log$$), 'authenticated : TRUNCATE de audit_log refusé (droit)');
select t.check(t.denied($$truncate ledger_entries$$), 'authenticated : TRUNCATE de ledger_entries refusé (droit)');
select t.check(t.denied($$truncate transactions cascade$$), 'authenticated : TRUNCATE d’une autre table refusé (droit)');
select t.admin();
-- Propriétaire de la base : le droit existe, le déclencheur refuse quand même.
select t.hint($$truncate audit_log$$, 'AUDIT_IMMUTABLE', 'propriétaire : TRUNCATE de audit_log refusé par le déclencheur');
select t.hint($$truncate ledger_entries$$, 'LEDGER_IMMUTABLE', 'propriétaire : TRUNCATE de ledger_entries refusé par le déclencheur');
select t.hint($$truncate ledger_journals cascade$$, 'LEDGER_IMMUTABLE', 'propriétaire : purge en cascade qui atteint ledger_entries refusée');
select t.check((select count(*) from pg_trigger where not tgisinternal and (tgtype & 32) <> 0
                  and tgrelid in ('public.audit_log'::regclass, 'public.ledger_entries'::regclass)) = 2,
  'un déclencheur BEFORE TRUNCATE sur audit_log et sur ledger_entries');
select t.check(not has_function_privilege('authenticated', '_refuse_truncate()', 'execute')
           and not has_function_privilege('anon', '_refuse_truncate()', 'execute'),
  '_refuse_truncate non exécutable par anon ni authenticated');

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
