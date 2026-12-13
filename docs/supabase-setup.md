# Mise en place de Supabase

Guide pour un projet de **développement**. La production suit le même ordre, sans les numéros de test ni le seed (voir `docs/release-checklist.md`).

## 1. Prérequis

- Un projet Supabase créé au nom du client. Projet de développement actuel : `ihyyjenmqadzwqctisbz` (région us-west-2, PostgreSQL 17).
- Supabase CLI (`brew install supabase/tap/supabase`), testé avec 2.121.
- `psql` : `brew install libpq` (le script l’utilise depuis `/opt/homebrew/opt/libpq/bin` s’il n’est pas dans le `PATH`).
- Python 3 (encodage du mot de passe dans l’URL de connexion).

## 2. Variables

Copier `.env.example` :

| Fichier | Contenu | Secret |
|---|---|---|
| `.env.local` (racine) | `SUPABASE_ACCESS_TOKEN` (Account > Access Tokens, compte propriétaire du projet), `SUPABASE_DB_PASSWORD` (Project Settings > Database) | oui |
| `apps/mobile/.env.local` | `EXPO_PUBLIC_API`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (clé « publishable ») | non (public) |

Les deux fichiers sont ignorés par Git. **La clé `service_role` n’est jamais utilisée** : ni dans le dépôt, ni dans l’application, ni dans une variable `EXPO_PUBLIC_*`. Pour les builds EAS, déclarer les variables publiques comme variables d’environnement EAS.

## 3. Lier le dépôt et appliquer les migrations

```
set -a; . ./.env.local; set +a
supabase link --project-ref <ref>
scripts/db.sh push      # migrations non encore appliquées, dans l’ordre
scripts/db.sh test      # supabase/tests/00_smoke.sql (67 vérifications), 01_lot4.sql…
```

`scripts/db.sh` passe par le **pooler en mode session** (`supabase/.temp/pooler-url`) : la connexion directe `db.<ref>.supabase.co` n’est joignable qu’en IPv6 sur l’offre gratuite, et la CLI s’y bloque sans message.

**Projet où le schéma a été appliqué à la main** (cas du projet de développement : tables présentes, aucun historique de migrations) : vérifier d’abord avec `scripts/db.sh test` que le schéma est conforme, puis enregistrer l’historique sans rien rejouer :

```
supabase migration repair --status applied 0001 0002 0003 0004 --db-url "<url du pooler avec mot de passe>"
```

## 4. Authentification par téléphone

Réglages du projet hébergé (tableau de bord > Authentication > Sign In / Providers > Phone, ou API de gestion `PATCH /v1/projects/<ref>/config/auth`) :

| Réglage | Valeur | Champ de l’API |
|---|---|---|
| Connexion par téléphone | activée | `external_phone_enabled` |
| Validité du code SMS | **300 s** (cahier US-01) | `sms_otp_exp` |
| Fournisseur SMS | Twilio, identifiants **factices** en développement : aucun SMS réel | `sms_provider`, `sms_twilio_*` |
| Numéros de test | les six numéros ci-dessous et trois numéros réservés aux tests automatisés, code `123456` | `sms_test_otp` (`33639980001=123456,…`) |
| Fin de validité des numéros de test | 30/06/2027 (à avancer avant la mise en service) | `sms_test_otp_valid_until` |

Un fournisseur SMS doit être activé même si seuls les numéros de test sont utilisés. La validité du code n’est pas réglable dans `supabase/config.toml` ; les autres réglages y sont reproduits pour le développement local (`supabase start`) et `supabase config push`. **Ne jamais pousser `[auth.sms.test_otp]` en production.**

Limite de débit : Supabase limite les demandes et vérifications de code (`rate_limit_otp`, `rate_limit_verify`, 30 par heure et par défaut) mais ne verrouille pas un numéro après trois codes erronés. Écart avec US-01 assumé pour le pilote : décision D5, `docs/decisions.md`.

## 5. Comptes de démonstration

Numéros de la tranche 06 39 98, réservée à la fiction ; code fixe `123456`. Dans l’application, saisir l’indicatif `+33` et le numéro national.

| Rôle | Numéro | Création |
|---|---|---|
| Payeur | +33 6 39 98 00 01 | à la première connexion |
| Demandeur | +33 6 39 98 00 02 | à la première connexion |
| Prestataire | +33 6 39 98 00 03 | à la première connexion |
| Validateur A | +33 6 39 98 00 04 | `scripts/db.sh seed` (rôle `VALIDATOR`) |
| Validateur B | +33 6 39 98 00 05 | `scripts/db.sh seed` (rôle `VALIDATOR`) |
| Administrateur | +33 6 39 98 00 06 | `scripts/db.sh seed` (rôle `ADMIN`) |
| Tests de contrat (payeur, demandeur, tiers) | +33 6 39 98 00 11, 12, 13 | à la première exécution des tests ; jamais utilisés à la main |

`supabase/seed.sql` crée les comptes de plateforme comme le fait l’authentification (utilisateur et identité « phone ») puis attribue leur rôle ; il refuse de s’exécuter si `app_config.mock_mode` n’est pas `'true'`. Point d’attention constaté sur le projet réel : les colonnes de jetons de `auth.users` doivent valoir `''` et non `NULL`, sinon la connexion échoue (« Database error finding user »).

## 6. Vérifier

```
scripts/db.sh test
```

Résultat attendu : `RESULTAT : 67 vérifications, toutes réussies` pour `00_smoke.sql` (et chaque fichier de test suivant entièrement réussi). Les scripts de test s’exécutent dans une transaction annulée (`ROLLBACK`) ; ils créent des utilisateurs fictifs : jamais sur la production.

Finition (30 novembre 2026) : migrations jusqu’à `0057`, suite `14_finition.sql` (67 vérifications). Sécurité des droits :
`0058`, suite `15_securite.sql` (12 vérifications ; décision SEC-1). Données de test de
l’écran « Signalements » : `scripts/db.sh seed-signal <adresse d’un compte de test>` (refusé hors `mock_mode`).

## 7. Lancer l’application sur Supabase

```
cp .env.example apps/mobile/.env.local      # puis renseigner l’URL et la clé publique
# apps/mobile/.env.local : EXPO_PUBLIC_API=supabase (EXPO_PUBLIC_DEMO=1 pour les actions « Simuler »)
pnpm --filter @diaspay/mobile start
```

Les actions de démonstration (« Simuler : valider / rejeter », décision de litige, réinitialisation, paiement simulé) n’apparaissent que si `EXPO_PUBLIC_DEMO=1` **et** si le serveur est en `mock_mode` ; sinon le serveur les refuse (`DEMO_DISABLED`).

## 8. Tests de contrat

```
pnpm test:supabase
```

La même suite (`packages/api-client/test/contract/contract.ts`) s’exécute contre le simulateur (toujours, dans `pnpm -r test`) et contre `SupabaseApi` quand `SUPABASE_TEST_URL` et `SUPABASE_TEST_ANON_KEY` sont définis (`pnpm test:supabase` les lit dans `apps/mobile/.env.local`). Comptes : numéros réservés +33 6 39 98 00 11 à 13 ; leurs dossiers sont effacés à la fin (`demo_reset`, mock_mode uniquement). Résultat du 11 novembre 2026 : 8 + 8 tests réussis. Lot X (12 novembre 2026) : 11 + 11 (jeton révoqué et réémis, décisions du payeur, demande initiée par un prestataire). Passe 2 : X4, 12 + 12 (empreinte, réutilisation, consultation journalisée) ; X5, 13 + 13 (paiement idempotent par le chemin des événements) ; X6, 14 + 14 (types de besoin lus dans les modules, vague 2 refusée). Lot X version 2, passe 1 (12 novembre 2026) : 17 + 17 (parcours direct de bout en bout, annulation par l’initiateur, litige avant et après paiement, statuts du modèle cible). Un seul écart assumé ajouté : `refundSettlement` (voir le tableau ci-dessous). Le compte +33 6 39 98 00 12 est enrôlé N2 et initie aussi en prestataire (`seed.sql`, X4 v2). Passe 2 du lot X v2, X4 : 18 + 18 (enrôlement N1 par le KYC simulé) ; X5 : 19 + 19 (devis EUR simulé et figé, accepter et payer) ; X6 : 19 + 19 (santé : référence du patient, pièce d’identité refusée). Chaque passage enregistre une à deux résolutions échouées par compte (`security_events`, en ajout seul) : au-delà d’une dizaine de passages dans la même heure, les résolutions de ces comptes reçoivent `TOO_MANY_ATTEMPTS` jusqu’à ce que la fenêtre d’une heure soit écoulée.

## 9. Écarts assumés entre le simulateur et le serveur

Lot X-C (17 novembre 2026) : les lignes du modèle v1 remplacées par une ligne v2 ont été retirées (soumission, correction d’un dossier rejeté, rôles au dossier du premier lot X). L’écart du verrouillage OTP n’existe plus (D5, Xc-9).

| Sujet | Simulateur (`MockApi`) | Serveur (`SupabaseApi`) |
|---|---|---|
| Identifiant du dossier soumis | nouvel identifiant `tx-…` | identifiant du brouillon conservé |
| Isolation des dossiers | un profil de démonstration à la fois (payeur / prestataire) | RLS par utilisateur, invitations rattachées à l’inscription |
| Déblocage automatique | minuterie dans l’application (30 s) | pg_cron toutes les 10 minutes ; activation des tranches à 06:00 UTC |
| Identifiant d’une pièce | celui choisi par l’application | attribué par le serveur (`add_document`) |
| Annuaire des prestataires | jeu de démonstration intégré | table `providers` (seed : 15 prestataires fictifs à Yaoundé et Douala) |
| Nom du payeur sur une transaction | connu du simulateur | non exposé dans la liste (profils protégés par RLS) ; présent sur le reçu (`get_receipt`) |
| Destinataires des alertes du lot X | une seule liste d’alertes pour tous les profils | `INFO_REQUESTED`, `INFO_ANSWERED`, `REQUEST_REJECTED` aux autres parties que l’auteur ; `PAYMENT_REQUEST_RECEIVED` au payeur seul |
| Échecs de résolution d’une référence (lot X) | comptés en mémoire, par utilisateur, perdus au redémarrage | `security_events`, en ajout seul ; plus de 10 échecs dans l’heure : `TOO_MANY_ATTEMPTS`, événement `SUSPICIOUS_ACTIVITY` |
| Échec à la confirmation (`confirmByReference`) | non compté, comme le serveur | non compté : l’erreur annule la transaction qui l’enregistrerait (la limite s’applique quand même) |
| Pièces jointes à une réponse (lot X) | non simulées | documents de la tranche, déposés par l’initiateur pendant `INFO_REQUESTED` (`docs_insert_info`, `dossiers_insert_info`) |
| Administrateur (révocation après paiement) | absent du simulateur | `revoke_token` et `reissue_token` par un administrateur non partie, à tout moment |
| Empreinte d’une pièce (lot X, X4) | dans l’application : même fonction que le serveur (`expo-crypto`) ; dans les tests sans fichier : empreinte de l’URI (`uriHasher`) | calculée par le client, revérifiée (format) et figée par la base |
| Pièces d’un dossier soumis (X4) | gardées dans l’instantané du brouillon soumis ; consultation journalisée dans le journal du simulateur | table `documents` (immuable après soumission), lecture du fichier après `get_document_access` seulement |
| Réutilisation d’un justificatif (X4) | compte les dossiers soumis du simulateur | compte tous les dossiers soumis du serveur ; le personnel voit aussi les références (`document_reuse`) |
| Paiement (X5) | `PaymentEngine` et `SimulatedPaymentAdapter` en mémoire (conservés dans l’instantané) ; événements signés et vérifiés | `start_payment`, `demo_settle_payment` → `apply_payment_event` (mock_mode) ; tables `payment_attempts`, `webhook_events` |
| Confirmation d’un paiement (lot X-C, T2) | le partenaire simulé confirme toujours aussitôt (c’est son rôle) | hors démonstration (`demoSettle` faux, défaut : `EXPO_PUBLIC_DEMO` absent), la tentative reste `INITIATED`/`PENDING` et la demande `ACCEPTED` jusqu’à l’événement du partenaire ; en démonstration, `demo_settle_payment` (mock_mode requis) |
| Journal financier et rapprochement (X5) | `PaymentEngine.journals`, `reconciliation()` (non exposés par l’API) | `ledger_*`, `v_reconciliation` (personnel) |
| Remboursements (X5) | `PaymentEngine.requestRefund` (tests du domaine) ; pas d’administrateur dans le simulateur | `request_refund`, `demo_settle_refund` (administrateur non partie) |
| Types de besoin (X6) | `DEFAULT_MODULES` (ou l’option `modules`) ; aucun administrateur pour en ajouter | table `request_modules`, écriture par un administrateur |
| Revue par le bureau (X6) | même décision (`platformReviewDecision`) ; doublon : même créateur, même montant, même prestataire (par son nom), 30 jours | `_platform_review` : même payeur (compte ou numéro invité), même prestataire (annuaire ou nom), 30 jours |
| Plusieurs payeurs (X7) | non modélisé (un profil de démonstration à la fois) ; règle du domaine `checkAddPayer` testée seule | déclencheur `_check_multiple_payers` sur `transaction_parties` |
| Noyau v2 : soumission (lot X v2) | `submitNeed` : ACTIVE directement (NEVER), ou PENDING_REVIEW selon l’option `modules` | `submit_operation` : idem, selon `request_modules.platform_review` |
| Remboursement après un litige (lot X v2) | versé aussitôt par le partenaire simulé : la demande passe en REFUNDED | remboursement PENDING jusqu’à l’événement du partenaire (`demo_settle_refund` ou TrustPayWay) : la demande reste PAID (drapeau de contrat `refundSettlement`) |
| Revue par le bureau (lot X v2) | `simulateReview` sur PENDING_REVIEW ou IN_REVIEW | `demo_review` (mock_mode) ou `claim_dossier` puis `decide_tx` |
| Jeton de présentation (lot X v2, X3) | non simulé (aucune interface) | `issue_presentation_token`, `claim_presentation_token` |
| Rôles au dossier (lot X v2) | toujours déduits du créateur et du profil de démonstration | `transaction_parties` ; l’initiateur (`initiator_id`) peut ne pas être partie |
| Enrôlement (lot X v2, X4) | niveau par utilisateur (`MockUser.enrolmentLevel`, N0 par défaut ; compte de démonstration de l’application : N2) ; adaptateur KYC simulé (option `kyc`) ; pas de revue par le personnel ni de bucket | `profiles.enrolment_level`, `submit_enrolment` (KYC simulé en mock_mode : `kyc_simulated_result`), revue `claim_enrolment_case` et `decide_enrolment`, bucket `identity` |
| Témoins (lot F) | reconnus à leur numéro (`MockUser.phone`), faute d’annuaire de comptes ; l’utilisateur courant reste « payeur » de toute opération du jeu de démonstration (isolation par profil), seul le numéro distingue le témoin ; texte du consentement contrôlé par sa version | table `witnesses` (0054) : témoin rattaché à un compte (`user_id`) ou invité par son numéro, rattaché à l’inscription ; lecture limitée (`witness_request_view`), stockage sous `<opération>/WITNESS/<témoin>/` |
| Plafonds (lot X v2, X4) | `checkLimits` à l’acceptation (options `limits`, `limitsWhenMissing` ; défaut : lignes de développement sans plafond) | `_check_payer_limits`, appelée par `accept_and_pay` |
| Devis et frais (lot X v2, X5) | `PaymentEngine.createQuote` (options `quoteTtlSeconds` 300, `fxRates` parité EUR/XAF, `feeSchedule` absent) | `get_quote` (réglages `fx_quote_ttl_seconds`, `simulated_fx_rates`, `fee_schedule`) |
| Exécution manuelle d’un remboursement (lot X v2, X5) | `PaymentEngine.markRefundExecuted` (sans écran, pas d’administrateur dans l’API) | `mark_refund_executed`, administrateur non partie |
| Bénéficiaire et pièces (lot X v2, X6) | `checkBeneficiary` à l’enregistrement et à la soumission, `isAllowedKind` à l’envoi d’une pièce ; aucun journal de consultation des pièces (pas de stockage) | `save_draft`, `submit_operation`, `_documents_guard` ; consultation d’une pièce sensible journalisée sans nom de fichier ni chemin |

> **Paiement hors démonstration sur le projet de développement (lot X-C, puis lot A).** Sans `EXPO_PUBLIC_DEMO=1`,
> l’application ne demande plus au partenaire simulé de confirmer : un paiement reste **en cours** (tentative `INITIATED`,
> demande `ACCEPTED`) jusqu’à l’événement du partenaire. Depuis le lot A, le simulateur du partenaire côté serveur envoie
> cet événement en quelques secondes sur le projet de développement (section 10) : aucun mode démonstration n’est
> nécessaire pour voir un paiement aboutir.
>
> **Saisie du code SMS (D5, lot X-C T9).** Le simulateur suit désormais Supabase : un code erroné répond `OTP_WRONG`, sans
> nombre d’essais restants ni verrouillage par numéro. L’écart avec le cahier (US-01 : 3 essais, 15 minutes) est
> commun aux deux implémentations et reste décrit par D5.

## 10. Simulateur du partenaire de paiement (lot A)

Sur le projet de développement (`mock_mode = 'true'`), un paiement est confirmé par le **même chemin que les événements
réels** de TrustPayWay (0033, décision A-2) :

1. l’application appelle `accept_and_pay` : la tentative est `INITIATED`, la demande `ACCEPTED` (« Paiement en cours ») ;
2. la tâche planifiée `diaspay-payment-simulator` (toutes les 10 secondes) appelle `payment_simulator_tick`, qui signe
   l’événement du partenaire (HMAC-SHA256, clé `dev_only` de `payment_partner_keys`, illisible par l’API) ;
3. `receive_payment_webhook` vérifie la signature et remet l’événement à `apply_payment_event` : la demande passe
   `PAID`, le temps réel prévient l’application.

| Réglage (`app_config`, `dev_only`) | Défaut | Effet |
|---|---|---|
| `sim_payment_scenario` | `SUCCESS` | `FAILURE` (la demande revient à « Soumise »), `LATE` (« en attente » puis succès), `DUPLICATE` (succès envoyé deux fois), `OUT_OF_ORDER` (succès puis « en attente » périmé) |
| `sim_payment_delay_seconds` | `5` | délai avant la première réponse |
| `sim_payment_late_seconds` | `60` | délai du succès en scénario `LATE` |

Hors `mock_mode`, la tâche ne fait rien et l’appel direct répond `SIMULATOR_DISABLED`. En production : ni tâche, ni clé,
ni réglage du simulateur (`scripts/prod-readiness.sql`, point 44 de `docs/release-checklist.md`).

## 11. Données lisibles par l’application (lot A)

- **`transactions.draft_data`** (saisie brute de l’assistant, avec les numéros des autres parties) n’est lisible par
  aucun rôle de l’API : droits par colonne (0035, décision A-6). L’initiateur relit son brouillon par `get_draft` et
  `get_drafts`. Une requête `select('*')` sur `transactions` est refusée : nommer les colonnes (`TX_COLUMNS`,
  `packages/api-client/src/supabase/convert.ts`). Une colonne ajoutée à `transactions` doit être accordée explicitement
  (`grant select (colonne) on transactions to anon, authenticated`).
- **Parties d’une opération** : l’application ne lit que ses propres lignes de `transaction_parties` (rôle et identifiant),
  jamais le numéro d’une autre partie (décision A-4).

Tests du lot A sur le projet de développement (20 novembre 2026) : `scripts/db.sh test` (08_lota : 80 vérifications),
`pnpm test:supabase` (45 tests), `pnpm test:e2e:supabase` (16 étapes : application mobile exportée pour le web, contre
le serveur ; la biométrie, la caméra et le stockage sécurisé restent à tester sur téléphone).

## 12. Authentification complète (lot B)

**DiasPay n’envoie jamais de lien.** Tous les e-mails d’authentification ne contiennent qu’un code à 6 chiffres.

Les réglages sont versionnés dans `supabase/config.toml` et appliqués au projet hébergé par Jean-Baptiste :
```sh
( set -a; . ./.env.local; set +a; supabase config push )
```
Variables lues par l’envoi (`.env.local` à la racine, ignoré par Git) : `SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN`,
`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID`,
`SUPABASE_AUTH_EXTERNAL_APPLE_SECRET` (les trois dernières peuvent être vides).

| Réglage | Valeur | Où |
|---|---|---|
| Longueur minimale du mot de passe | 10 (égale à `app_config.password_min_length`) | `[auth] minimum_password_length` |
| Confirmation de l’adresse e-mail | activée, par code | `[auth.email] enable_confirmations` |
| Code e-mail | 6 chiffres, valable 3 600 s (défaut de Supabase, paramètre ouvert 11) | `otp_length`, `otp_expiry` |
| Nouvel envoi | après 60 s | `max_frequency` |
| Modèles (confirmation, réinitialisation, lien magique, changement d’adresse, réauthentification, invitation) | code seul, français puis anglais | `[auth.email.template.*]`, `supabase/templates/*.html` |
| Service d’e-mail | relais SMTP Brevo, 30 envois par heure | `[auth.email.smtp]`, `[auth.rate_limit] email_sent` |
| Second facteur du personnel (TOTP) | activé (décision D7) | `[auth.mfa.totp]` |

**Ce que l’envoi écrase** : toute la section `[auth]`. Relire les différences avant d’accepter (liste de contrôle, point 55).
Le 21 novembre 2026, l’envoi a désactivé le second facteur du personnel et Google sur le projet de développement : le
fichier a été corrigé pour le second facteur ; Google est réactivé dans le fichier depuis la création des identifiants iOS et Android (21 novembre 2026).

**Numéros de test** : l’API de gestion ne renvoie pas la liste `sms_test_otp`, et l’envoi ne l’a pas mise à jour. Les
numéros du lot B (`33639980021` à `33639980025`, code `123456`) ont été ajoutés dans le tableau de bord (Authentication >
Sign In / Providers > Phone > Test phone numbers). Un numéro absent de la liste déclenche un vrai SMS : en développement,
le fournisseur factice échoue (`SMS_UNAVAILABLE`).

**Service d’e-mail** : celui de Supabase n’écrit qu’aux membres de l’équipe du projet, 2 messages par heure. Le projet
passe par le relais SMTP de **Brevo** (`[auth.email.smtp]`, 30 envois par heure) : dans `/.env.local`,
`SUPABASE_AUTH_SMTP_USER` (identifiant SMTP, Brevo > SMTP et API > onglet SMTP), `SUPABASE_AUTH_SMTP_PASS` (clé **SMTP**
`xsmtpsib-…`, pas la clé d’API `xkeysib-…`) et `SUPABASE_AUTH_SMTP_ADMIN_EMAIL` (adresse d’expédition, expéditeur vérifié
dans Brevo ; pour la production, domaine authentifié SPF et DKIM), puis `supabase config push`. Sans ces variables,
l’inscription par e-mail d’une adresse extérieure échoue (`EMAIL_UNAVAILABLE`). Les tests automatiques utilisent des comptes
e-mail déjà confirmés, créés par `scripts/db.sh seed-staff` : `lotb.contrat@diaspay.test` (contrat),
`lotb.e2e@diaspay.test` (bout en bout), `lotb.n1@diaspay.test` (numéro +33 6 39 98 00 23, dépôt N1 du contrat), remis
à l’état initial à chaque exécution (mot de passe : `E2E_STAFF_PASSWORD`, jamais affiché).

**Numéro obligatoire** : `app_config.require_phone` (défaut `true`, décision B-1). Sans numéro vérifié, un compte entré par
e-mail, Google ou Apple doit ajouter son numéro avant le profil ; le serveur refuse `PHONE_REQUIRED` aux actions de partie.

**KYC simulé** (mock_mode seulement, `dev_only`) : `update app_config set value = '<issue>' where key = 'kyc_simulated_result'`
avec `APPROVED`, `REJECTED`, `REVIEW` (revue par un validateur) ou `RESUBMIT_BACK` (verso, ou page avec photo, à reprendre ;
accepté après la reprise). N2 passe toujours par la revue interne (décision B-4) ; `scripts/db.sh seed-enrolment "<nom>"`
dépose une demande N2 pour essayer le bureau de contrôle.

**Tests qui exigent les variables d’environnement, lancés par Jean-Baptiste.** Ils lisent `.env.local` (racine ou
`apps/mobile/.env.local`), que l’assistant de développement n’ouvre jamais, même pour lire une variable :

| Commande | Ce qu’elle vérifie | Variables |
|---|---|---|
| `scripts/db.sh seed-staff` (une fois : crée les comptes ; les suites remettent elles-mêmes à zéro, par `scripts/db.sh reset-account <adresse>`, le compte qu’un test suppose N0 ou sans numéro) | comptes du personnel et du lot B remis à zéro, relus (adresse confirmée, mot de passe posé), puis connexion d’essai par Supabase Auth ; échec explicite sinon | `SUPABASE_DB_PASSWORD`, `E2E_STAFF_PASSWORD` |
| `pnpm test:supabase` (lit `E2E_STAFF_PASSWORD` dans le `.env.local` de la racine, par `scripts/test-env.sh`) | suite de contrat contre le projet hébergé (67 tests) | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `E2E_STAFF_PASSWORD` |
| `pnpm test:e2e:supabase` (même lecture) | bout en bout mobile (export web) ; lot C : espace de vérification, décisions, devis, paiement, échec et nouvel essai | les mêmes, et `SUPABASE_DB_PASSWORD` : le scénario « échec » du simulateur est posé par `scripts/db.sh` (lancer les suites l’une après l’autre) |
| `pnpm --filter @diaspay/web build && pnpm --filter @diaspay/web e2e` | bureau de contrôle (Playwright) | `E2E_STAFF_PASSWORD` (environnement, sinon `.env.local` à la racine, lu par `apps/web/e2e/env.ts`) ; URL et clé publique dans `apps/web/.env.local` |
| `( set -a; . ./.env.local; set +a; supabase config push )` | application des réglages `[auth]` (points 55, 60 et 61 de la liste de contrôle) | `SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN`, `SUPABASE_AUTH_SMTP_*`, `SUPABASE_AUTH_EXTERNAL_*` |

**Mot de passe de test : un seul endroit**, `E2E_STAFF_PASSWORD` dans `.env.local` à la racine, transmis aux suites par
l’environnement. `scripts/test-env.sh` (contrat, bout en bout mobile) et `apps/web/e2e/env.ts` (Playwright) ignorent une
valeur posée dans `apps/mobile/.env.local` ou `apps/web/.env.local` (avertissement, valeur jamais affichée) et s’arrêtent
tout de suite si la variable manque. `seed-staff` écrit les comptes en SQL (pas par l’API d’administration) : il impose
lui-même 12 caractères au moins (et jamais moins que `password_min_length`).

**Suites indépendantes de l’ordre et de la vitesse** : chaque test qui suppose un compte N0 ou sans numéro le remet en place
au début (`scripts/db.sh reset-account lotb.contrat@diaspay.test`, `lotb.e2e`, `lotb.n1` ; développement seulement) ; sur
l’erreur de fréquence de Supabase (« only request this after N seconds »), les suites attendent le délai puis réessaient,
deux fois au plus (`packages/api-client/test/contract/testEnv.ts`, `scripts/e2e-supabase.mjs`). Le code de l’application
n’en dépend pas.

Les tests SQL (`scripts/db.sh test`) et les tests sans réseau (`pnpm -r test`, `lotb.config.test.ts`) ne demandent
aucune intervention.

## 13. Google et Apple (lot B)

Connexion **native** par jeton d’identité (`signInWithIdToken`) : aucune redirection vers l’application, aucune adresse de
retour ; le schéma `diaspay://` reste limité à `tranche/<id>`.

| | Google | Apple |
|---|---|---|
| Projet hébergé | `[auth.external.google]` : `client_id` = identifiant « Web » **en premier**, puis iOS et Android, séparés par des virgules ; « Skip nonce check » (décision B-2) ; `enabled = true` quand les identifiants existent | `[auth.external.apple]` : `client_id` = `com.diaspay.app` (et `host.exp.Exponent` pour Expo Go) ; nonce vérifié ; aucun secret pour le natif seul |
| Application (`apps/mobile/.env.local`) | `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` ; sur iPhone aussi `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | `EXPO_PUBLIC_APPLE_SIGN_IN=1` |
| Build | plugin ajouté par `app.config.ts` si l’identifiant iOS existe (schéma `com.googleusercontent.apps.…`) ; build de développement obligatoire (pas d’Expo Go) | plugin et droit « Sign in with Apple » ajoutés par `app.config.ts` ; compte Apple Developer requis pour signer |

Sans ces variables, les boutons ne s’affichent pas (critère C-04) ; Apple seulement sur iPhone ; jamais sur le web.
Rattachement : une adresse vérifiée identique mène au même compte (décision B-8) ; à vérifier avec les identifiants réels.

Tests du lot B sur le projet de développement (21 novembre 2026) : `scripts/db.sh test` (09_lotb : 93 vérifications),
`pnpm test:supabase` (67 tests, avec `E2E_STAFF_PASSWORD`), Playwright (29 tests, dont les enrôlements et la
réinitialisation par code), `pnpm test:e2e:supabase` (19 étapes, dont la connexion par e-mail, l’étape du téléphone et la
vérification N1 jusqu’à « Identité vérifiée »).
