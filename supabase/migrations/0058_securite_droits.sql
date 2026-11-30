-- Sécurité des droits (branche securite-droits, 30 novembre 2026 ; constat de la finition, décision SEC-1).
--
-- Un projet Supabase accorde par défaut tous les droits sur toute nouvelle table du schéma public à anon et authenticated,
-- y compris TRUNCATE, TRIGGER et REFERENCES. TRUNCATE ignore la RLS et les déclencheurs ligne à ligne (ajout seul) : un
-- utilisateur connecté pouvait vider audit_log ou ledger_entries. Aucun écran, aucune fonction ni aucun script n’en a besoin.
--
-- 1. Ces trois droits sont retirés à anon et authenticated sur toutes les tables (et vues) existantes du schéma public.
-- 2. Les privilèges par défaut ne les accordent plus aux futures tables créées par le rôle qui applique les migrations.
-- 3. Un déclencheur BEFORE TRUNCATE refuse toute purge de audit_log et de ledger_entries, quel que soit le rôle (même le
--    propriétaire). demo_reset n’est pas concerné : il efface ligne à ligne (DELETE), autorisé par les déclencheurs
--    existants sous app.demo_reset en mock_mode.

revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

create or replace function _refuse_truncate() returns trigger language plpgsql as $$
begin
  raise exception using errcode = 'P0001',
    message = tg_table_name || ' est en ajout seul : aucune purge',
    hint = case tg_table_name when 'ledger_entries' then 'LEDGER_IMMUTABLE' else 'AUDIT_IMMUTABLE' end;
end $$;
revoke all on function _refuse_truncate() from public, anon, authenticated;

drop trigger if exists audit_log_no_truncate on audit_log;
create trigger audit_log_no_truncate before truncate on audit_log
  for each statement execute function _refuse_truncate();
drop trigger if exists ledger_entries_no_truncate on ledger_entries;
create trigger ledger_entries_no_truncate before truncate on ledger_entries
  for each statement execute function _refuse_truncate();
