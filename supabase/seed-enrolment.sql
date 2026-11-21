-- Lot B (T7) : demande N2 en revue interne pour les tests du bureau de contrôle (apps/web/e2e/enrolements.spec.ts).
-- JAMAIS en production : refusé si app_config.mock_mode n’est pas 'true'. Variables psql : legal_name (raison sociale),
-- owner (adresse du compte demandeur : lotb.bureau@diaspay.test, créé ici au besoin, ou un compte existant).
--   scripts/db.sh seed-enrolment "Pharmacie (e2e)" [owner]
-- Le compte demandeur est remis au niveau N1, ses dossiers ouverts sont clos, puis un dossier N2 (trois pièces factices,
-- sans fichier dans le stockage) est déposé comme par submit_enrolment. Affiche l’identifiant du dossier.
select set_config('seed.legal_name', :'legal_name', false), set_config('seed.owner', :'owner', false);
begin;
do $$
declare v_uid uuid; v_case uuid; k text;
begin
  if coalesce((select value from app_config where key = 'mock_mode'), 'false') <> 'true' then
    raise exception 'seed-enrolment.sql refusé : app_config.mock_mode n’est pas ''true'' (projet de production ?)';
  end if;
  select id into v_uid from auth.users where email = current_setting('seed.owner');
  if v_uid is null and current_setting('seed.owner') = 'lotb.bureau@diaspay.test' then
    v_uid := 'd5000000-0000-4000-8000-000000000021';
    insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', 'lotb.bureau@diaspay.test', now(),
            '{"provider":"email","providers":["email"]}', '{"full_name":"Représentant N2 (test)"}', now(), now(), '', '', '', '');
  end if;
  if v_uid is null then raise exception 'Compte demandeur introuvable : %', current_setting('seed.owner'); end if;
  update profiles set enrolment_level = 'N1', full_name = coalesce(nullif(full_name, ''), 'Représentant N2 (test)') where id = v_uid;
  update enrolment_cases set status = 'REJECTED', rejection_reason = 'Clos par seed-enrolment (test)', reviewed_at = now()
   where profile_id = v_uid and status in ('SUBMITTED','IN_REVIEW','RESUBMIT_REQUESTED');
  insert into enrolment_cases(profile_id, requested_level, route, data)
  values (v_uid, 'N2', 'MANUAL', jsonb_build_object('legalName', current_setting('seed.legal_name'), 'businessType', 'COMMERCE',
          'rccm', 'RC/DLA/2026/B/0042', 'niu', 'M042026000042A')) returning id into v_case;
  foreach k in array array['BUSINESS_REGISTRATION','NIU_CERTIFICATE','ACTIVITY_PROOF'] loop
    insert into enrolment_documents(case_id, profile_id, kind, storage_path, content_hash, mime_type, size_bytes)
    values (v_case, v_uid, k, v_uid::text || '/seed-' || lower(k) || '-' || substr(md5(random()::text), 1, 8) || '.pdf',
            encode(extensions.digest(k || random()::text, 'sha256'), 'hex'), 'application/pdf', 90000);
  end loop;
  insert into enrolment_events(profile_id, case_id, actor_id, event, payload)
  values (v_uid, v_case, v_uid, 'CASE_SUBMITTED', jsonb_build_object('level', 'N2', 'route', 'MANUAL', 'documents', 3, 'seed', true));
  perform set_config('seed.case_id', v_case::text, false);
end $$;
commit;
select current_setting('seed.case_id') as case_id;
