-- Lot B (T2) : réglages de la connexion complète (e-mail et mot de passe, Google, Apple, numéro).
--  1. require_phone (défaut 'true') : un numéro vérifié est exigé pour agir comme partie (création, soumission,
--     paiement, confirmation, contestation, enrôlement). La garde serveur (PHONE_REQUIRED) arrive en T5 ; l’application
--     lit le même réglage pour imposer l’étape du téléphone après une connexion par e-mail, Google ou Apple.
--     Le resserrement de K3 (« téléphone ou e-mail ») attend la réponse du Dr : passer la valeur à 'false' désactive
--     l’étape et la garde sans toucher au code.
--  2. password_min_length (10) : longueur minimale du mot de passe, lue par l’application pour l’indication à l’écran.
--     La règle elle-même est appliquée par Supabase Auth (password_min_length du projet), qui n’est pas réglable par
--     une migration : supabase/config.toml (minimum_password_length = 10), poussé par `supabase config push`
--     (docs/supabase-setup.md, §12). Les deux valeurs doivent rester égales.
-- Lisibles par tout utilisateur connecté (politique config_read existante) ; écriture réservée au rôle postgres.
-- Tests : supabase/tests/09_lotb.sql (section T2).

insert into app_config(key, value) values ('require_phone', 'true') on conflict (key) do nothing;
insert into app_config(key, value) values ('password_min_length', '10') on conflict (key) do nothing;
