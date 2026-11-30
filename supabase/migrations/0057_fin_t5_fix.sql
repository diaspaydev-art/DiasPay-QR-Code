-- Finition, T5 (correctif après le passage de Jean-Baptiste sur le projet de développement, 30 novembre 2026).
--
-- 1. signal_decisions n’est lisible que par les fonctions. Sur un projet Supabase, toute nouvelle table reçoit par défaut
--    tous les droits pour anon et authenticated (y compris TRUNCATE, REFERENCES et TRIGGER) ; 0056 n’avait retiré à
--    authenticated que l’écriture, et TRUNCATE contourne le déclencheur d’ajout seul. Tous les droits sont retirés (table et
--    séquence), la règle de lecture directe disparaît ; le personnel lit les décisions par signal_queue(), decide_signal()
--    et signal_history() (nouvelle, validateurs seulement).
-- 2. Clé étrangère tx_id retirée : une décision garde l’identifiant de l’opération, comme le journal d’audit, et reste en
--    ajout seul quand demo_reset efface les dossiers de test (signal_decisions_tx_id_fkey bloquait l’effacement).
--
-- Tables créées depuis le lot D (0049 à 0056) : witnesses (0054, déjà « revoke all » pour anon et authenticated, rappelé
-- ici) et signal_decisions. 0055 ne crée aucun objet.

revoke all on table signal_decisions from public, anon, authenticated;
revoke all on sequence signal_decisions_id_seq from public, anon, authenticated;
drop policy if exists signal_decisions_staff_read on signal_decisions;
alter table signal_decisions drop constraint if exists signal_decisions_tx_id_fkey;

revoke all on table witnesses from public, anon, authenticated;

-- Historique d’un signalement (décisions, état), y compris classé ou levé : même contenu que la file, pour le personnel.
create or replace function signal_history(p_signal text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_tx uuid;
begin
  perform _require_validator();
  select tx_id into v_tx from signal_decisions where signal = p_signal order by id desc limit 1;
  return jsonb_build_object('signal', p_signal, 'txId', v_tx, 'state', _signal_state(p_signal, v_tx),
                            'decisions', _signal_decisions_json(p_signal));
end $$;

revoke all on function signal_history(text) from public, anon;
grant execute on function signal_history(text) to authenticated;
