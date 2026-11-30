-- Finition (T5) : activité suspecte d’un compte pour les tests du bureau de contrôle (apps/web/e2e/signalements.spec.ts).
-- JAMAIS en production : refusé si app_config.mock_mode n’est pas 'true'. Variable psql : owner (adresse du compte signalé).
--   scripts/db.sh seed-signal <adresse>
-- Écrit un événement SUSPICIOUS_ACTIVITY comme _reference_failed (0008) au seuil (« trop de références inconnues »), sans
-- toucher au compteur d’échecs du compte (aucune résolution n’est refusée ensuite). Affiche le signalement et la référence
-- du compte, telle que l’écran « Signalements » l’affiche.
select set_config('seed.owner', :'owner', false);
begin;
do $$
declare v_uid uuid; v_id bigint;
begin
  if coalesce((select value from app_config where key = 'mock_mode'), 'false') <> 'true' then
    raise exception 'seed-signal.sql refusé : app_config.mock_mode n’est pas ''true'' (projet de production ?)';
  end if;
  select id into v_uid from auth.users where email = current_setting('seed.owner');
  if v_uid is null then raise exception 'Compte introuvable : %', current_setting('seed.owner'); end if;
  insert into security_events(user_id, kind, detail)
  values (v_uid, 'SUSPICIOUS_ACTIVITY', jsonb_build_object('reason', 'REFERENCE_FAILURES', 'count', 11, 'window', '1 hour', 'seed', true))
  returning id into v_id;
  perform set_config('seed.signal', 'ACC-' || v_id, false);
  perform set_config('seed.account', left(replace(v_uid::text, '-', ''), 8), false);
end $$;
commit;
select current_setting('seed.signal') as signal, current_setting('seed.account') as account;
