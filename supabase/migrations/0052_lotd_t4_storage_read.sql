-- Lot D (T4), correctif de 0050 (appliquée, non modifiée) : l’envoi d’une pièce de réponse était refusé par le stockage.
--
-- Cause : le service de stockage crée l’objet par INSERT … RETURNING ; PostgreSQL exige alors que la ligne créée passe aussi
-- une règle de LECTURE (SELECT). La règle d’insertion dossiers_insert_info_answer (0050) était satisfaite, mais aucune
-- règle de lecture ne couvrait un fichier de réponse en cours d’envoi (dossiers_read ne l’autorise ni au créateur d’un
-- dossier soumis, ni avant une consultation journalisée) : « new row violates row-level security policy ».
--
-- Correctif : règle de lecture avec EXACTEMENT les conditions de la règle d’insertion (initiateur de l’opération, demande en
-- « Informations demandées », sous-dossier INFO_ANSWER). Rien d’autre n’est élargi : après la réponse, ce fichier ne se lit
-- plus que par get_document_access (consultation journalisée), comme toute pièce.

create policy dossiers_read_info_answer on storage.objects for select to authenticated using (
  bucket_id = 'dossiers' and (storage.foldername(name))[2] = 'INFO_ANSWER' and _is_initiator(_storage_tx(name))
  and exists (select 1 from tranches tr where tr.tx_id = _storage_tx(name) and tr.status = 'INFO_REQUESTED'));
