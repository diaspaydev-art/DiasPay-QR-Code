-- Finition avant le pilote (T4) : empreinte obligatoire pour toutes les pièces (décision F-10 ; liste de contrôle, point 76).
--
-- require_content_hash (0009, défaut 'false' jusqu’ici) passe à 'true' : _documents_guard refuse désormais toute pièce
-- insérée sans empreinte SHA-256 (HASH_REQUIRED), quel que soit le chemin (add_document, add_info_document, pièces du
-- témoin, insertion directe). Les applications mobile et web envoient toujours l’empreinte (lot X, X4) ; les jeux d’essai
-- des suites 00 à 08 et supabase/seed-evidence.sql en joignent une depuis la finition.
--
-- Le contrôle porte sur l’insertion seulement (déclencheur before insert) : les pièces déjà enregistrées sans empreinte
-- restent lisibles et archivables ; elles n’en reçoivent jamais après coup (HASH_IMMUTABLE, 0009).
-- Retour arrière : update app_config set value = 'false' where key = 'require_content_hash'.
insert into app_config(key, value) values ('require_content_hash', 'true')
  on conflict (key) do update set value = 'true';
