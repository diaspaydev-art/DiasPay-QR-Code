-- Lot B (complément de T6) : les fonctions de déclencheur ajoutées par 0038 (_consent_texts_immutable, _consents_immutable)
-- ne sont exécutables par personne en dehors de leur déclencheur (règle du lot X-C, T8 ; contrôle 07_lotxc.sql).
-- 0038 étant appliquée, elle n’est pas modifiée : la révocation fait l’objet de cette migration.
revoke all on function _consent_texts_immutable(), _consents_immutable() from public, anon, authenticated;
