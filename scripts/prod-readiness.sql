-- Lot X-C (T9) : réglages dangereux pour une production. LECTURE SEULE (transaction en lecture seule, annulée).
-- Usage : scripts/db.sh psql -f scripts/prod-readiness.sql   (ou coller dans l’éditeur SQL de Supabase)
-- Chaque ligne renvoyée est un point à corriger, ou à accepter par écrit (docs/release-checklist.md, points 44 et 50).
-- Les réglages d’authentification (modèles d’e-mail, fournisseurs) ne sont pas en base : points 51 à 54 de la liste.
-- Aucune ligne : rien de dangereux parmi ces contrôles (ils ne remplacent pas la liste de contrôle complète).
begin transaction read only;

select 'mock_mode' as controle, coalesce((select value from app_config where key = 'mock_mode'), '(absent)') as valeur,
       'doit valoir false en production (fonctions demo_* et simulations actives sinon)' as attendu
 where coalesce((select value from app_config where key = 'mock_mode'), 'true') = 'true'
union all
select 'simulateur du partenaire (tâche planifiée)', j.jobname || ' (' || j.schedule || ')',
       'aucune tâche du simulateur en production (lot A, T3) : select cron.unschedule(''diaspay-payment-simulator'')'
  from cron.job j where j.jobname = 'diaspay-payment-simulator'
union all
select 'simulateur du partenaire (clé)', k.provider || case when k.dev_only then ' (dev_only)' else '' end,
       'aucune clé du simulateur en production (lot A, T3) : delete from payment_partner_keys where provider = ''SIMULATED'''
  from payment_partner_keys k where k.provider = 'SIMULATED' or k.dev_only
union all
select 'simulateur du partenaire (réglages)', string_agg(key || ' = ' || value, ', ' order by key),
       'aucun réglage sim_payment_* en production (valeurs dev_only, lot A, T3)'
  from app_config where key like 'sim\_payment\_%' having count(*) > 0
union all
select 'draft_data lisible', r.rolname,
       'aucune lecture de transactions.draft_data par l’application (lot A, T8b, 0035 ; décision A-6)'
  from pg_roles r where r.rolname in ('anon', 'authenticated')
   and has_column_privilege(r.rolname, 'public.transactions', 'draft_data', 'SELECT')
union all
select 'require_staff_mfa', coalesce((select value from app_config where key = 'require_staff_mfa'), '(absent)'),
       'doit valoir true en production (second facteur du personnel, D7)'
 where coalesce((select value from app_config where key = 'require_staff_mfa'), '') <> 'true'
union all
select 'require_phone', coalesce((select value from app_config where key = 'require_phone'), '(absent)'),
       'doit valoir true (lot B, T2) : sinon un utilisateur sans numéro vérifié agit comme partie ; false seulement sur décision écrite (K3, réponse du Dr)'
 where coalesce((select value from app_config where key = 'require_phone'), '') <> 'true'
union all
select 'require_content_hash', coalesce((select value from app_config where key = 'require_content_hash'), '(absent)'),
       'doit valoir true (finition, 0055 ; décision F-10, point 76) : toute pièce porte son empreinte SHA-256'
 where coalesce((select value from app_config where key = 'require_content_hash'), '') <> 'true'
union all
select 'kyc_simulated_result', (select value from app_config where key = 'kyc_simulated_result'),
       'réglage dev_only du KYC simulé (lot B, T6) : à supprimer en production (l’adaptateur réel appelle apply_kyc_result)'
 where exists (select 1 from app_config where key = 'kyc_simulated_result')
union all
select 'enrolment_limits', 'table vide',
       'plafonds par niveau à saisir (point ouvert 1) : sans ligne, tout paiement est refusé (LIMITS_NOT_CONFIGURED)'
 where not exists (select 1 from enrolment_limits)
union all
select 'enrolment_limits', count(*)::text || ' ligne(s) dev_only',
       'aucune ligne de développement (sans plafond) en production'
  from enrolment_limits where dev_only having count(*) > 0
union all
select 'fee_schedule', '(absent)',
       'barème des frais décidé (point ouvert 9), ou « aucun frais » accepté par écrit'
 where not exists (select 1 from app_config where key = 'fee_schedule')
union all
select 'payment_methods', coalesce((select value from app_config where key = 'payment_methods'), '(absent)'),
       'moyens de paiement réellement ouverts par le partenaire, par devise (lot C, point ouvert 15) : vérifier la liste'
union all
select 'step_up_threshold', (select value from app_config where key = 'step_up_threshold'),
       'seuil posé : risque connu C-9 réexaminé (otp ne distingue pas SMS et e-mail) et fenêtre step_up_window_seconds fixée (points 16, 17)'
 where exists (select 1 from app_config where key = 'step_up_threshold')
union all
select 'reject_request(uuid, text)', 'exécutable',
       'ancienne signature à texte libre : fermée à authenticated (lot C, 0048)'
 where has_function_privilege('authenticated', 'reject_request(uuid, text)', 'execute')
union all
select 'fonction exécutable par anon', p.oid::regprocedure::text,
       'aucune fonction du schéma public exécutable par anon (lot X-C, T8)'
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')
union all
select 'droit dangereux sur une table', r.rolname || ' : ' || c.oid::regclass::text || ' (' || concat_ws(', ',
         case when has_table_privilege(r.rolname, c.oid, 'TRUNCATE') then 'TRUNCATE' end,
         case when has_table_privilege(r.rolname, c.oid, 'TRIGGER') then 'TRIGGER' end,
         case when has_table_privilege(r.rolname, c.oid, 'REFERENCES') then 'REFERENCES' end) || ')',
       'ni TRUNCATE, ni TRIGGER, ni REFERENCES pour anon et authenticated (0058, décision SEC-1) : revoke … from anon, authenticated'
  from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join pg_roles r
 where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and r.rolname in ('anon', 'authenticated')
   and has_table_privilege(r.rolname, c.oid, 'TRUNCATE,TRIGGER,REFERENCES')
union all
select 'purge possible', t.tbl, 'déclencheur BEFORE TRUNCATE absent (0058, décision SEC-1)'
  from (values ('audit_log'), ('ledger_entries')) t(tbl)
 where not exists (select 1 from pg_trigger g where g.tgrelid = ('public.' || t.tbl)::regclass and not g.tgisinternal
                     and (g.tgtype & 32) <> 0)
order by 1, 2;

rollback;
