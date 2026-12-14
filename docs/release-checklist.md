# Liste de contrôle avant publication

À dérouler pour chaque build destiné aux stores (App Store, Google Play) ou à la production web.

1. **Le mode démonstration est désactivé.** `EXPO_PUBLIC_DEMO` et `EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE` ne sont pas définis dans l’environnement du build. Contrôle automatique : un build de production (`!__DEV__`) avec `EXPO_PUBLIC_DEMO=1` affiche un écran bloquant « Build non conforme » et journalise l’anomalie (`apps/mobile/src/lib/releaseGuard.ts`). `EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE=1` ne sert qu’aux builds internes de démonstration et aux captures de conformité.
2. `EXPO_PUBLIC_UPLOAD_FAILURE_RATE` n’est pas défini (pas d’échec d’envoi simulé).
3. **Aucun lien ouvrable de l’extérieur** (lot X) : `app.json` ne déclare ni `ios.associatedDomains` ni `android.intentFilters` ; aucun fichier `apple-app-site-association` ni `assetlinks.json` n’est publié pour l’application (`pnpm --filter @diaspay/mobile test` vérifie l’absence de route `/t/` et de partage).
4. `EXPO_PUBLIC_HELP_URL` et `EXPO_PUBLIC_TERMS_URL` pointent vers les pages publiées du centre d’aide et des conditions.
5. `pnpm -r test`, `pnpm --filter @diaspay/mobile typecheck` et `pnpm --filter @diaspay/mobile exec expo export --platform web` passent.
6. Le numéro de version (`expo.version` dans `app.json`) a été incrémenté ; l’écran Profil › À propos l’affiche.
7. Une photo envoyée depuis un téléphone réel (localisation activée) ne contient pas de coordonnées GPS (`exiftool -gps:all <fichier>` : aucune ligne) ; ligne 2.3 de `docs/tests-telephone.md`.

## Serveur Supabase (lot 4)

8. **Projet de production distinct** du projet de développement. `app_config.mock_mode = 'false'` y est fixé **avant** d’appliquer la migration 0005 :
   ```sql
   insert into app_config(key, value) values ('mock_mode', 'false') on conflict (key) do update set value = 'false';
   select value from app_config where key = 'mock_mode';   -- false
   ```
9. **Aucune fonction `demo_*` exécutable.** 0005 ne les crée que si `mock_mode = 'true'` ; vérification :
   ```sql
   select proname from pg_proc where proname like 'demo\_%';   -- aucune ligne
   ```
   Si une ligne apparaît (projet passé en production après coup), la supprimer : `drop function demo_review(uuid, boolean, text), demo_resolve_dispute(uuid, text, text), demo_reset();`. Même avec `mock_mode = 'false'`, elles répondent `DEMO_DISABLED` ; `simulate_*` aussi.
10. **Aucune clé `service_role`** dans le dépôt, l’application ou une variable `EXPO_PUBLIC_*` : `git grep -nE "service_role|sb_secret_" -- ':!docs' ':!supabase'` ne renvoie que des commentaires ; `EXPO_PUBLIC_SUPABASE_ANON_KEY` est la clé publique (`sb_publishable_…`). L’application refuse au démarrage une clé de service (`assertPublicKey`).
11. **`EXPO_PUBLIC_DEMO` absent** de l’environnement EAS de production ; `EXPO_PUBLIC_API=supabase`.
12. **Migrations rejouées dans l’ordre sur un projet vierge**, test de fumée vert : nouveau projet, `supabase link`, `scripts/db.sh push` (0001 à la dernière), puis `scripts/db.sh test` sur ce projet de **test** (jamais la production : les tests créent des utilisateurs fictifs, dans une transaction annulée). Résultat attendu : chaque fichier « toutes réussies ».
13. **Authentification** : `sms_test_otp` vide (aucun numéro de test), fournisseur SMS réel configuré, `sms_otp_exp = 300`. Ne jamais lancer `supabase config push` depuis `supabase/config.toml` vers la production (il contient les numéros de test).
14. **Seed non exécuté** en production (`supabase/seed.sql` refuse de toute façon si `mock_mode <> 'true'`). Les validateurs et l’administrateur réels reçoivent leur rôle par une requête nominative de l’exploitant.
15. **pg_cron actif** : `select jobname, schedule, active from cron.job;` liste `diaspay-release-due-tranches` (`*/10 * * * *`) et `diaspay-activate-due-tranches` (`0 6 * * *`).
16. **Décision D5** revue (verrouillage après trois codes erronés) : voir `docs/decisions.md`.

## Bureau de contrôle (lot 5)

17. **Second facteur exigé** en production : `select value from app_config where key = 'require_staff_mfa';` renvoie `true`. Si ce n’est pas le cas :
    ```sql
    insert into app_config(key, value) values ('require_staff_mfa', 'true') on conflict (key) do update set value = 'true';
    ```
    TOTP doit être activé dans Supabase Auth (inscription et vérification).
18. **Comptes du personnel nominatifs** : aucun compte partagé, aucun compte `@diaspay.test`, `seed-staff.sql` jamais exécuté. Le script refuse de toute façon si `mock_mode <> 'true'`. Vérification :
    ```sql
    select u.email, p.full_name, p.platform_role from profiles p join auth.users u on u.id = p.id where p.platform_role <> 'USER' order by 3, 1;
    ```
    Chaque ligne correspond à une personne identifiée.
19. **Aucune clé `service_role` dans le build web** :
    - Vercel ne définit que `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY`, et cette dernière est la clé publique.
    - Après `pnpm --filter @diaspay/web build`, `pnpm --filter @diaspay/web test` inclut le contrôle de `.next/static` : ni `sb_secret_`, ni JWT `service_role`.
20. **Aucun numéro de test actif** en production : `sms_test_otp` vide dans Supabase Auth (voir aussi le point 13). Les numéros +33 6 39 98 00 11 à 14 n’existent que sur le projet de développement.
21. ~~`auto_issue_token`~~ : réglage supprimé par 0031 (lot X-C). Le TrustToken est émis à la soumission de chaque demande, sans réglage.
22. **Domaine du bureau de contrôle** : aucune adresse de redirection à déclarer dans Supabase Auth (réinitialisation du mot de passe par code, aucune route `/auth/confirm`). En-têtes vérifiés : `curl -sI https://<domaine>/connexion` doit montrer la CSP à nonce, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` et `X-Robots-Tag: noindex, nofollow`.
23. **`supabase/seed-evidence.sql` jamais exécuté** en production. Il refuse de toute façon si `mock_mode <> 'true'`.
24. **Longueur minimale des mots de passe** : valeur de production fixée (paramètre ouvert n° 20, `docs/open-parameters.md`), puis posée à l’identique dans Supabase Auth (`minimum_password_length`) et dans `app_config.password_min_length`. En développement : 10 (écrans validés). Le bureau de contrôle impose de son côté 12 caractères lors d’une réinitialisation du mot de passe du personnel.

## Fondations du cahier d’extension (lot X)

25. **Aucun gabarit de notification externe ne contient d’adresse** : `pnpm --filter @diaspay/domain test` (test d’architecture de `notificationTemplates.ts` : ni lien, ni domaine, ni référence, ni chiffre, ni paramètre). Tout envoi SMS, e-mail ou WhatsApp passe par `externalNotification()`, jamais par un texte libre.
26. **`eqr_image_enabled` décidé** par le client et fixé en production :
    ```sql
    select value from app_config where key = 'eqr_image_enabled';   -- 'true' (QR affiché au payeur) ou 'false' (référence seule)
    ```
27. **Limitation des résolutions** : `select value from app_config where key = 'reference_failure_limit';` renvoie `10` ; le personnel surveille `security_events` (`SUSPICIOUS_ACTIVITY`).
28. **`can_initiate_requests`** n’est accordé qu’à des comptes enrôlés par un administrateur (`select count(*) from profiles where can_initiate_requests;`), en attendant la politique d’enrôlement (K3).
29. **Mode `IMMEDIATE` non utilisé** tant que le client n’a pas tranché (K1) : `select vertical from release_rules where release_mode = 'IMMEDIATE';` ne renvoie aucune ligne.
30. **Empreinte des pièces obligatoire** : `select value from app_config where key = 'require_content_hash';` renvoie `true` (toutes les versions de l’application en circulation envoient l’empreinte). Contrôle : `select count(*) from documents where content_hash is null and created_at > now() - interval '30 days';` est nul.
31. **Consultations journalisées** : une partie ne lit un fichier du bucket `dossiers` qu’après `get_document_access` (politique `dossiers_read`) ; `supabase/tests/04_lotx_p2.sql` passe sur l’environnement de recette.
32. **Idempotence et rapprochement testés** sur l’environnement de recette : `supabase/tests/04_lotx_p2.sql` (même clé, événement en double, hors d’ordre, signature invalide, journal équilibré et immuable, remboursement partiel puis total) et `select count(*) from v_reconciliation where cardinality(issues) > 0;` examiné par le personnel (connecté).
33. **`apply_payment_event` réservée au service** : `select has_function_privilege('authenticated', 'apply_payment_event(text, text, boolean, jsonb)', 'execute');` renvoie `false`. La fonction Edge qui reçoit les webhooks de TrustPayWay vérifie leur signature avant de l’appeler.
34. **`demo_settle_payment` et `demo_settle_refund` refusées** en production (`mock_mode = 'false'` : `DEMO_DISABLED`) ; `payment_provider` vaut le partenaire réel.
35. **`platform_review` décidé** pour chaque type de besoin (K2) : `select code, platform_review from request_modules order by display_order;`. Par défaut, `ALWAYS` partout. Un module `NEVER` ou `RISK_BASED` ne dispense jamais de la double validation.
36. **Retour arrière de 0011 décidé** : tant que `supabase/rollbacks/0011_lotx_x6_down.sql` peut servir, garder l’enum `vertical` et les tables `_release_rules_0003`, `_required_documents_0005` ; ne pas ajouter de module en production avant d’y avoir renoncé (le retour arrière refuse un dossier d’un module ajouté).
37. **Un seul payeur partout** tant que la phase 2 n’est pas livrée : `select count(*) from request_modules where multiple_payers;` est nul.

## Noyau v2 (lot X version 2)

38. **Paramètres ouverts résolus ou explicitement acceptés** : chaque ligne de `docs/open-parameters.md` a une valeur fournie, ou une décision écrite d’accepter le comportement prudent (refus, revue, absence d’expiration). En production, `presentation_token_ttl_seconds` n’a pas la valeur de développement sans décision.
39. **Règlement direct par défaut vérifié** : `select code, settlement_mode, platform_review from request_modules order by display_order;` correspond aux décisions K1 et K2 ; `supabase/tests/05_lotx2_p1.sql` passe sur l’environnement de recette.
40. **Aucun ancien statut en base** : `select count(*) from tranches where status::text in ('PLANNED','AWAITING_PAYMENT','PAID_LOCKED','CONFIRMED','RELEASED','EVIDENCE_SUBMITTED','DISPUTED');` est nul (les contraintes l’imposent).

41. **Enrôlement prêt** (X4) : aucune ligne `dev_only` dans `enrolment_limits` (`select count(*) from enrolment_limits where dev_only;` est nul) ; plafonds saisis ou refus prudent accepté par écrit ; `kyc_simulated_result` absent (`select count(*) from app_config where key = 'kyc_simulated_result';` est nul) ; adaptateur KYC réel choisi et branché sur `apply_kyc_result` (rôle service) ; bucket `identity` privé.
42. **Paiements v2 prêts** (X5) : `fx_quote_ttl_seconds` fixé avec le partenaire (pas la valeur de développement sans décision) ; `simulated_fx_rates` absent si le partenaire cote ; `fee_schedule` décidé (ou « aucun frais » accepté par écrit) ; procédure d’exécution manuelle des remboursements (`mark_refund_executed`, référence du partenaire) écrite pour le pilote ; `select status, count(*) from payment_attempts group by 1;` ne montre que INITIATED, PENDING, CONFIRMED, FAILED.
43. **Données minimales** (X6, K13) : `select code, beneficiary_mode, retention_days from request_modules;` : la santé en REFERENCE_ONLY ; durées de conservation décidées (point ouvert 6) ou absence de purge acceptée par écrit ; `select count(*) from transactions t join request_modules m on m.code = t.vertical where m.beneficiary_mode <> 'NAME' and t.beneficiary_name is not null;` est nul.

## Corrections avant la passe 3 (lot X-C)

44. **Réglages dangereux : aucun, ou acceptés par écrit.** `scripts/db.sh psql -f scripts/prod-readiness.sql` (lecture seule) liste `mock_mode = 'true'`, `require_staff_mfa <> 'true'`, `enrolment_limits` vide ou avec des lignes `dev_only`, `fee_schedule` absent, et toute fonction du schéma public exécutable par `anon`. Le résultat doit être vide, ou chaque ligne restante acceptée par écrit.
45. **Build de boutique relié au serveur** : `EXPO_PUBLIC_API=supabase` et `EXPO_PUBLIC_DEMO` absent, sans `EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE`. Sinon l’application se bloque au lancement (`releaseGuard.ts`).
46. **Paiement réel** : un paiement hors démonstration reste « en cours » (demande `ACCEPTED`) jusqu’à l’événement signé du partenaire (`apply_payment_event`). Vérifier sur la recette qu’un événement du partenaire fait bien passer la demande à `PAID` (temps réel sur `tranches`).

## Application branchée sur le serveur (lot A)

47. **Ni le code du simulateur ni le jeu de démonstration dans un build de boutique.** Aujourd’hui `@diaspay/api-client` exporte `MockApi`, `MockAuth` et le jeu de démonstration depuis le même point d’entrée que `SupabaseApi` : leur code est dans le bundle même s’il ne s’exécute pas (décision A-8). **Bloquant pour la boutique** jusqu’à la restructuration de l’export (point d’entrée séparé, lot 6). Constat du 20 novembre 2026 : l’export web de production contient l’annuaire de démonstration. Contrôle après la restructuration : `grep -rl "Clinique de l’Espoir" <dossier de l’export>` ne renvoie rien (nom du jeu de démonstration, `packages/api-client/src/need.ts`).
48. **Vérification de l’appareil** (A-7) : `EXPO_PUBLIC_WEB_SKIP_DEVICE_AUTH` ne figure **jamais** dans un build ou un export déployé (réservé à l’export web des tests de bout en bout). Contrôle automatique : un build de production qui le définit sans `EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE=1` affiche « Build non conforme » (`deviceAuthReleaseViolation`, `apps/mobile/src/lib/releaseGuard.ts`) ; `EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE` est lui-même interdit dans un build de boutique (points 1 et 45). Sur un téléphone réel : un paiement avec biométrie la demande ; sans biométrie mais avec un code, le code est demandé ; sans aucun verrouillage, le paiement est refusé avec l’explication.
49. **`draft_data` illisible par l’application** (A-6) : `select has_column_privilege('authenticated', 'public.transactions', 'draft_data', 'SELECT');` renvoie `false` (`scripts/prod-readiness.sql` le signale sinon). Après toute migration qui ajoute une colonne à `transactions`, `supabase/tests/08_lota.sql` passe (la colonne doit être accordée explicitement).

## Connexion complète et enrôlement (lot B)

50. **`require_phone = 'true'`** (migration 0036, décision B-1) : un utilisateur sans numéro vérifié consulte mais n’agit pas comme partie (`PHONE_REQUIRED`). `scripts/prod-readiness.sql` le signale sinon. Le passer à `false` n’est permis que sur décision écrite (règle K3, réponse du Dr attendue).
51. **Aucun e-mail d’authentification ne contient de lien** (critères C-02 et T-03). Les modèles du dépôt (`supabase/templates/*.html`, contrôlés par `packages/api-client/test/lotb.config.test.ts`) sont appliqués par `supabase config push`. Contrôle sur le projet de production : tableau de bord > Authentication > Emails, chaque modèle (confirmation, réinitialisation, lien magique, changement d’adresse, réauthentification, invitation) ne contient que `{{ .Token }}`, jamais `{{ .ConfirmationURL }}`, `{{ .SiteURL }}`, `{{ .RedirectTo }}` ni `{{ .TokenHash }}`. Service d’e-mail de production (SMTP) configuré : celui de Supabase n’écrit qu’aux membres de l’équipe du projet, 2 messages par heure.
52. **Google sans nonce : risque connu, à réexaminer avant l’ouverture au public** (décision B-2). La bibliothèque gratuite `@react-native-google-signin/google-signin` ne transmet pas de nonce : « Skip nonce check » est activé pour Google. La protection repose sur la vérification de l’audience (identifiants client du projet) et la courte durée du jeton. Pour supprimer ce compromis : version « Universal » de la bibliothèque (payante), nonce transmis, « Skip nonce check » désactivé.
53. **Fournisseurs** : Google et Apple activés sur le projet de production seulement avec les identifiants du client (projet Google Cloud, compte Apple Developer) ; sinon désactivés, et l’application n’affiche pas leurs boutons (variables `EXPO_PUBLIC_GOOGLE_*` et `EXPO_PUBLIC_APPLE_SIGN_IN` absentes). Aucune adresse de redirection déclarée : connexion native par jeton seulement.
54. **Mot de passe** : longueur minimale 10 sur le projet (`password_min_length`, tableau de bord > Authentication > Providers > Email) et `app_config.password_min_length = '10'` ; confirmation de l’adresse activée (« Confirm email »).
55. **`supabase config push` vers la production : relire chaque différence avant d’accepter.** L’envoi remplace toute la section `[auth]` du projet par `supabase/config.toml`. Constat du 21 novembre 2026 sur le projet de développement : le second facteur TOTP du personnel avait été désactivé (corrigé : `[auth.mfa.totp]` à `true`, contrôlé par `lotb.config.test.ts`) et Google désactivé. Ne **jamais** pousser `[auth.sms.test_otp]` vers la production (numéros à code fixe) ; `site_url` sans objet (aucun lien dans les e-mails).
56. **Service d’e-mail de production (SMTP)** configuré et testé : sans lui, Supabase n’écrit qu’aux membres de l’équipe du projet (2 messages par heure) et l’inscription par e-mail échoue (`EMAIL_UNAVAILABLE`).
57. **KYC simulé absent** : `app_config.kyc_simulated_result` supprimé (signalé par `scripts/prod-readiness.sql`) ; un adaptateur réel appelle `apply_kyc_result` (rôle service), y compris pour une pièce à reprendre (`RESUBMIT` avec la pièce désignée).
58. **Texte du consentement validé** par le conseil juridique (`consent_texts`, paramètre ouvert 10). Toute modification = nouvelle version publiée, jamais une modification de la version existante.
59. **Comptes et données de test absents** : `scripts/db.sh seed-staff`, `seed-enrolment` et `seed-evidence` refusent hors mock_mode ; aucun compte `@diaspay.test` sur la production.
60. **Numéros de test vérifiés avant chaque `supabase config push`** (développement comme production). `[auth.sms.test_otp]` de `supabase/config.toml` doit contenir **tous** les numéros utilisés par les tests : `33639980001` à `33639980006` (comptes de démonstration), `33639980011` à `33639980013` (contrat), `33639980021` à `33639980025` (lot B). L’API de gestion ne renvoie pas cette liste (`remote: (not returned)`) et l’envoi ne l’a pas mise à jour le 21 novembre 2026 : comparer aussi avec le tableau de bord (Authentication > Sign In / Providers > Phone > Test phone numbers). Un numéro absent déclenche un vrai SMS. En production, la liste doit être **vide** (point 13).
61. **Fournisseur SMS inchangé par l’envoi** : dans les différences de `config push`, aucune ligne `auth.sms.twilio.*` autre que `auth_token [secret]` (le jeton n’est jamais relu, la ligne apparaît toujours). Une différence sur `account_sid`, `message_service_sid` ou `enabled` casserait l’envoi des SMS : refuser l’envoi et corriger `config.toml`.

## Espace de vérification du payeur et paiement (lot C)

62. **Frais** : `fee_schedule` décidé (point ouvert 9). Sans barème, chaque frais et le total s’affichent « À fixer » et tout paiement est refusé hors `mock_mode` (`FEES_NOT_CONFIGURED`) : c’est voulu, aucun total n’est inventé.
63. **Moyens de paiement** : `payment_methods` posé avec les moyens réellement ouverts par le partenaire, par devise (point ouvert 15) ; la liste `dev_only` du développement ne part pas en production (0043 ne la pose qu’en `mock_mode`).
64. **Authentification renforcée** : `step_up_threshold` reste absent tant que le client n’a pas fixé de seuil (point ouvert 16). Avant d’en poser un : fixer `step_up_window_seconds` (point ouvert 17), et réexaminer le risque connu (décision C-9) : la méthode `otp` de `amr` ne distingue pas un code SMS d’un code reçu par e-mail ; vérifier que la connexion par code e-mail est fermée, ou passer au second facteur par téléphone (`mfa/phone`, option payante de Supabase).
65. **Journal d’audit** : `audit_log` lisible par le personnel seulement (politique `audit_read_staff`, 0041) ; les parties ne voient que la chronologie en liste blanche (`request_timeline`, `payer_request_view`).
66. **Refus à motif** : `reject_request(uuid, text)` non exécutable par `authenticated` (0048) : `select has_function_privilege('authenticated', 'reject_request(uuid, text)', 'execute')` doit répondre faux.
67. **Simulateur du partenaire** : `sim_payment_scenario` à `SUCCESS` et aucune tâche du simulateur hors `mock_mode`. Le bout en bout mobile pose `FAILURE` le temps d’un scénario : ne jamais lancer deux suites en même temps sur le même projet (une suite SQL concurrente échoue alors).

## Suivi du demandeur et demande d’un prestataire (lot D)

68. **Pièces de réponse** : aucune politique d’insertion directe dans `documents` (`docs_insert_info` absente) ; côté stockage, seules `dossiers_insert_info_answer` et `dossiers_read_info_answer` (0052 ; initiateur, question en cours, sous-dossier `INFO_ANSWER`) autorisent l’envoi d’un fichier de réponse (décision D-2) : `select policyname from pg_policies where tablename in ('documents','objects') and policyname like '%info%'`.
69. **Annulation** : `transition_tx(…, 'CANCELLED')` refuse pendant un paiement (`PAYMENT_IN_PROGRESS`, 0051) ; aucune annulation d’une seule échéance d’un plan (décision D-3).
70. ~~**Onglet Transactions** : ramené aux trois filtres de la maquette~~ : fait pendant la finition (décision FIN-1). Trois filtres (Toutes, À payer, Envoyées) ; le retour après l’envoi d’un dossier mène à « Envoyées », dossier mis en évidence. Écart accepté pour le pilote : une ligne par opération, avec son échéance en cours.
71. **Accueil du prestataire** : décomptes réels seulement (en attente de décision, payées ce mois), aucune statistique ; « Nouvelle demande de paiement » réservée aux niveaux N2 et N3 côté serveur (`ENROLMENT_REQUIRED`).

## Vente en magasin (lot E)

72. **`EXPO_PUBLIC_E2E_SCAN` interdite en production** (décision E-8) : jamais posée pour un build ou un export déployé (réservée à l’export web des tests de bout en bout). Contrôle automatique : la garde de publication bloque un build de production qui la contient (`e2eScanReleaseViolation`), et le bout en bout vérifie qu’un export de production sans la variable ne contient pas `__diaspayE2EScan`.
73. **Durée de vie du QR de présentation** fixée par le client (paramètre ouvert 2) : `presentation_token_ttl_seconds` posé sur la production ; sans lui, aucune vente (`NOT_CONFIGURED`). La valeur 90 s est celle du développement.
74. **Sur téléphone** (non couvert par les tests automatiques) : renouvellement automatique du QR à l’expiration, l’ancien QR refusé (« remplacé ») ; lecture du QR par la caméra du client, en lumière faible avec la lampe ; permission de la caméra refusée puis accordée dans les réglages ; vibration à la lecture ; onglet Scanner absent pour un client, présent pour un prestataire.
75. **Module `RETAIL` fermé** : `select enabled from request_modules where code = 'RETAIL'` renvoie `false` (une vente ne naît que par `create_sale`, décision E-1).

## Témoins (lot F)

76. **Empreinte obligatoire en production** : fait par la migration `0055` (décision FIN-3). Contrôle : `select value from app_config where key = 'require_content_hash'` renvoie `true` ; `scripts/prod-readiness.sql` signale toute autre valeur.
77. ~~**Réponse d’un témoin visible en haut de l’espace de vérification**~~ : fait pendant la finition (décision FIN-2). Bandeau visible sans défiler, à la déclaration et au refus ; vérification sur téléphone, ligne 10.5 de `docs/tests-telephone.md`.
78. **Consentement du témoin validé** par le conseil juridique (paramètre ouvert 19) : la version validée est publiée dans `consent_texts` sous un nouveau numéro, et `WITNESS_CONSENT_VERSION` et `WITNESS_CONSENT_TEXT` la reprennent (le test unitaire du lot F compare le texte de l’application à la migration).
79. **Délai de réponse du témoin** (paramètre ouvert 18) : sans valeur, aucune invitation n’expire ; le payeur garde « Retirer le témoin » et « Ne plus attendre » (décision F-5).
80. **Pièces du témoin** : `select count(*) from documents where kind = 'WITNESS_EVIDENCE' and (content_hash is null or witness_id is null)` renvoie `0` ; seules les règles `dossiers_insert_witness`, `dossiers_read_witness_upload` et `dossiers_read_witness` (0054) ouvrent le sous-dossier `WITNESS` du stockage au témoin.
81. **Sur téléphone** (non couvert par les tests automatiques) : invitation ouverte depuis l’alerte ; photo jointe à une déclaration (réencodage, empreinte) ; « Vérifier mon identité » depuis une invitation sous N1, puis retour à l’invitation.

## Finition avant le pilote

82. **Tests sur téléphone faits** : chaque ligne de `docs/tests-telephone.md` cochée sur un iPhone et sur un Android, écarts reportés avec leur numéro de ligne. Remettre ensuite `sim_payment_scenario` à `SUCCESS` et retirer tout `step_up_threshold` posé à la main (lignes 5.7 et 5.8).
83. **Signalements** (décision FIN-4) : `scripts/db.sh seed-signal` jamais exécuté en production (il refuse hors `mock_mode`) ; aucun droit direct sur `signal_decisions` : `select has_table_privilege('authenticated', 'public.signal_decisions', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')` renvoie `false` (0057, lecture par les fonctions) ; `select has_function_privilege('anon', 'decide_signal(text, text, text)', 'execute')` renvoie `false`. La file est revue par l’équipe avant l’ouverture du pilote : chaque ligne venue des tests est classée sans suite, avec un motif.
84. **Vocabulaire** (décision FIN-5) : « tranche » n’apparaît sur aucun écran, en français comme en anglais (« instalment », « request ») ; l’export CSV du journal a la colonne « Échéance » (et non plus « Tranche »).

## Sécurité des droits (après pilote-rc1)

85. **Ni TRUNCATE, ni TRIGGER, ni REFERENCES** pour `anon` et `authenticated` (décision SEC-1, 0058) : `scripts/prod-readiness.sql` ne renvoie aucune ligne « droit dangereux sur une table » ni « purge possible » ; `supabase/tests/15_securite.sql` passe sur l’environnement de recette. Après toute table créée hors migration (tableau de bord), relancer `prod-readiness.sql`.

## Identité visuelle v2 (refonte-v2)

86. **Logo vectoriel** : le client fournit le logo DiasPayQR v2 en SVG (versions normale et inversée, symbole seul). Les fichiers du dépôt (`apps/mobile/assets/brand/`, `apps/web/src/assets/brand/`) sont des PNG tirés de la planche ; les remplacer par des exports du SVG officiel, puis régénérer les images ci-dessous.
87. **Icônes des boutiques** régénérées depuis le SVG officiel et vérifiées sur un appareil : icône iOS 1024 × 1024 sans transparence (`apps/mobile/assets/dpqr-icon.png`), icône adaptative Android (premier plan `dpqr-adaptive-foreground.png` sur fond blanc `#FFFFFF`, monochrome `dpqr-adaptive-monochrome.png`) dont le symbole tient dans le cercle de sécurité, écran de lancement (`dpqr-splash-icon.png` sur fond blanc, en clair comme en sombre), builds locaux commencés par `npx expo prebuild --clean` (dossiers natifs non suivis), icônes du bureau (`apps/web/src/app/icon.png`, `apple-icon.png`).
88. **Marque et slogan confirmés par le Dr** : nom « DiasPayQR », slogan « Le paiement avec preuves pour la diaspora et leurs familles » et mention « Une solution de COFIDIAS » (écran de lancement, connexion, bureau). Tant que la confirmation écrite manque, ces textes restent ceux des maquettes v2.
89. **Délais cibles de traitement** fixés avec le client (revue, preuves, enrôlements, litiges, signalements) : ils s’affichent « à fixer » dans les tuiles des écrans du bureau et sous les files du tableau de bord ; aucune valeur n’est inventée.
90. **Tableau de bord du bureau** (décision V2-7, 0059) appliqué au projet : `select has_function_privilege('anon', 'bo_dashboard(date, date, text)', 'execute')` renvoie `false` ; `supabase/tests/16_v2_tableau.sql` passe sur l’environnement de recette ; `dashboard_timezone`, `dashboard_max_days` et `dashboard_chain_check_max` revus (paramètres ouverts). En production, le badge « Bac à sable » disparaît (`mock_mode = 'false'`) et l’état des services affiche le second facteur « Exigé ».
91. **Contrastes et accessibilité** relus sur un appareil réel : textes sur bleu nuit, pastilles de statut, anneau de focus du bureau, réglage « Réduire les animations » (marque de fin et feuilles sans mouvement).

## Déploiement sur Vercel (deploiement-vercel)

92. **Préproduction protégée** (décision DEP-1) : tant que la base de test est la seule base, Vercel Authentication couvre **All Deployments** (Production et Preview), réglage obligatoire (« Standard » laisse la production ouverte) ; le lien de partage, seul accès ponctuel sur l’offre Hobby, est révoqué après chaque démonstration. Avant tout accès d’un tiers : liste à cocher de `docs/deploiement-vercel.md` §6 (base de production distincte, `require_staff_mfa` actif, aucun compte d’agent de test, `mock_mode` selon les partenaires).
93. **Variables de Vercel** : seulement `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` (clé publique), pour Production et Preview ; le build s’arrête si l’une manque, si l’adresse est invalide ou si la clé est secrète. Après un changement de variable, redéployer.
94. **Configuration versionnée** : région `pdx1` (`apps/web/vercel.json`), Node `22.x` (`engines`, aucun passage automatique à une autre version majeure), barre d’outils Vercel désactivée (la CSP n’est pas relâchée pour elle) ; aucune page d’aperçu ni route de test dans la liste des routes de `next build`.
