# Décisions du projet DiasPayQR

Choix délégués par le client au prestataire. Chaque décision reste révisable par le client.

---

## D1 — Téléphone du payeur

- **Date** : 10 novembre 2026
- **Statut** : décidé, révisable par le client
- **Décision** : validé par le client. Le champ « Téléphone du payeur » reste à l’étape 2 (Détails) de la création d’un besoin quand le créateur est demandeur. Le payeur sera invité à financer le besoin.
- **Mise en œuvre** : `packages/domain/src/need.ts` (code `PAYER_PHONE_REQUIRED`), `apps/mobile/src/app/need/details.tsx`.

## D2 — Pièces requises de la vague 1

- **Date** : 10 novembre 2026
- **Statut** : décidé, révisable par le client
- **Décision** : les valeurs proposées au lot 3 sont confirmées.

| Verticale | Pièces |
|---|---|
| Santé | Devis ou facture proforma (obligatoire). **Corrigé le 12 novembre 2026** (K13, lot X version 2, X6) : la pièce d’identité du bénéficiaire et le certificat médical sont supprimés |
| Scolarité | Attestation d’inscription (obligatoire) ; échéancier de l’école (facultatif) |
| Loyer | Bail (obligatoire) ; dernière quittance (facultatif) |

- **Fichiers** : jusqu’à 3 fichiers par type de pièce (une pièce d’identité se photographie recto et verso), 10 Mo chacun, JPEG, PNG ou PDF. Une pièce est « fournie » dès qu’un fichier est envoyé. Le validateur juge de la suffisance ; l’application ne le fait pas.
- **Hors décision** : Agro, Immobilier et Terrain restent « À CONFIRMER » (vague 2).
- **Mise en œuvre** : `packages/domain/src/documents.ts` (`REQUIRED_DOCUMENTS`, `MAX_FILES_PER_KIND`, erreur `TOO_MANY_FILES`).
- **Correction santé (12 novembre 2026, K13)** : données de santé minimales. Le type « Santé » ne demande plus que le devis ou la facture proforma, marqué sensible. Il n’enregistre qu’une **référence minimale du patient** (un code ou des initiales, jamais un nom complet), pas son nom. La pièce d’identité et le certificat médical ne sont plus acceptés pour ce type (`DOCUMENT_KIND_NOT_ALLOWED`). Raison : décision du kickoff ; une plateforme de paiement n’a pas à conserver de données médicales ni d’identité du patient. Voir X6-v2.

## D3 — Textes d’aide du plan de paiement (étape 4)

- **Date** : 10 novembre 2026
- **Statut** : décidé, révisable par le client
- **Décision** : les textes rédigés au lot 3 sont remplacés par ceux-ci, et aucune autre formulation n’est conservée.

| Clé | Français | Anglais |
|---|---|---|
| `plan.help.single` | Un seul paiement du montant total. | One single payment of the full amount. |
| `plan.help.partial` | Divisez le paiement en plusieurs parts, par exemple un acompte puis le solde. Chaque part est payée, confirmée et débloquée séparément. | Split the payment into several parts, for example a deposit then the balance. Each part is paid, confirmed and released separately. |
| `plan.help.installments` | Répartissez le paiement sur plusieurs dates que vous choisissez. Chaque tranche est payée, confirmée et débloquée séparément. | Spread the payment over several dates you choose. Each installment is paid, confirmed and released separately. |
| `plan.help.recurring` | Un paiement identique à intervalle régulier, par exemple chaque mois pour un loyer. | An identical payment at regular intervals, for example monthly for rent. |
| `plan.sum.ok` | Somme des tranches : {sum} / {total} | Sum of installments: {sum} / {total} |
| `plan.sum.under` | Il reste {gap} à répartir. | {gap} left to allocate. |
| `plan.sum.over` | Dépassement de {gap}. | Over by {gap}. |
| `plan.note` | Chaque tranche est payée, confirmée puis débloquée séparément. | Each installment is paid, confirmed, then released separately. |

- **Mise en œuvre** : `apps/mobile/src/i18n/messages.ts` (les clés pointées sont écrites `plan_help_single`, etc., les dictionnaires n’utilisant que des identifiants simples).

## D4 — Politique d’abandon d’un dossier

- **Date** : 10 novembre 2026
- **Statut** : décidé, révisable par le client
- **Décision** :
  - Brouillon jamais soumis : supprimé définitivement, avec ses pièces (il n’a jamais été audité).
  - Dossier rejeté : le créateur peut le **corriger** (retour en brouillon) ou l’**abandonner** : il passe à `CANCELLED`, sa trace et son journal sont conservés. Il apparaît sous « Clôturées » avec le libellé « Abandonné ».
  - Dossier soumis ou en validation : ni supprimable ni annulable dans la vague 1.
  - Aucun dossier ayant une ligne d’audit n’est jamais effacé.
- **Mise en œuvre** : statut `CANCELLED` et transition `REJECTED → CANCELLED` (payeur, demandeur) dans `packages/domain/src/txMachine.ts` ; `abandonRejected` et `deleteDraft` dans `packages/api-client/src/mockApi.ts`.
- **Depuis le lot X v2** (commit `de85dfc`) : `txMachine.ts` n’existe plus. La machine de l’opération est `packages/domain/src/operationMachine.ts` : `REJECTED` n’y est plus un statut ; l’annulation par l’initiateur (`DRAFT` ou `ACTIVE` → `CANCELLED`, `cancelOperation`) et le refus par le bureau (`PENDING_REVIEW` ou `IN_REVIEW` → `CANCELLED` avec motif) la remplacent.

## D5 — Verrouillage après trois codes SMS erronés

- **Date** : 11 novembre 2026
- **Statut** : décidé par le chef de projet, révisable
- **Constat** : le cahier (US-01) demande de bloquer un numéro 15 minutes après trois codes erronés. Supabase Auth ne le fait pas : il limite le débit des demandes et des vérifications (`rate_limit_otp`, `rate_limit_verify`, par heure et par adresse IP) et répond `otp_expired` (« Token has expired or is invalid ») aussi bien pour un code erroné que pour un code expiré, sans compter les essais.
- **Décision** : pour le pilote, on s’appuie sur la limite de débit de Supabase, sans fonction serveur supplémentaire. Correspondance dans `packages/api-client/src/supabase/errors.ts` (`toAuthError`) :
  - `otp_expired` avant l’expiration locale du code (300 s après la demande) → `OTP_WRONG`, après → `OTP_EXPIRED` ;
  - `over_sms_send_rate_limit` → `OTP_RESEND_TOO_SOON` ;
  - `over_request_rate_limit` ou HTTP 429 → `OTP_LOCKED`, sans heure de déblocage (Supabase ne la donne pas).
- **Conséquences** : l’écran n’affiche plus « Il vous reste N essai(s) » ni l’heure de déblocage en mode Supabase (messages `otpWrongNoCount` et `otpLockedLater`). Le simulateur garde le comportement du cahier (3 essais, 15 minutes).
- **Pour revenir au cahier** : une fonction serveur (Edge Function) qui compte les échecs par numéro avant d’appeler la vérification, ou un fournisseur SMS qui verrouille lui-même. À décider avant la mise en production.

## D6 — Contrôles automatiques du bureau de contrôle

- **Date** : 11 novembre 2026
- **Statut** : décidé par le chef de projet
- **Décision** : seuls les contrôles réellement calculables sont automatiques (fonction SQL `dossier_checks`, migration 0006) :
  - pièces obligatoires présentes, selon `required_documents` (miroir de `REQUIRED_DOCUMENTS`) ; pour une verticale sans liste (vague 2), au moins une pièce ;
  - prestataire vérifié (annuaire `providers.verified`) ;
  - doublon possible : même payeur, même prestataire, même montant, dossier créé dans les 30 jours ;
  - somme des tranches égale au total.

  Chaque contrôle renvoie `OK`, `ATTENTION` ou `ECHEC` et un détail. Un doublon possible n’empêche pas d’approuver : il alerte.
- **Contrôle humain** : la cohérence du montant avec les pièces n’est **pas** automatique. Case à cocher « J’ai vérifié que le montant correspond aux pièces », obligatoire avant d’approuver, exigée aussi par la base (`decide_tx(…, p_amount_checked)`, code `AMOUNT_NOT_CHECKED`), enregistrée avec la validation (`validations.amount_checked`) et journalisée.
- **Écart avec la maquette** : la maquette (écran « Back-office : validation ») montre « Montant cohérent avec la promesse » parmi les contrôles automatiques. L’application suit D6.

## D7 — Connexion du personnel

- **Date** : 11 novembre 2026
- **Statut** : décidé par le chef de projet
- **Décision** : adresse e-mail et mot de passe, plus un second facteur par application d’authentification (TOTP, Supabase Auth MFA), obligatoire pour les validateurs et les administrateurs quand `app_config.require_staff_mfa = 'true'` (production ; `false` en développement). Les comptes du personnel sont créés par un administrateur dans le tableau de bord Supabase (pas d’inscription publique au bureau de contrôle) et reçoivent leur rôle de plateforme par SQL.
- **Mise en œuvre** :
  - `is_validator()` et `is_admin()` exigent un jeton `aal2` quand la clé vaut `true` : toutes les politiques RLS et fonctions du personnel en héritent (interface et API).
  - Le proxy du bureau de contrôle (`apps/web/src/proxy.ts`) applique la même règle. Il demande aussi le second facteur à quiconque en a inscrit un, même quand il n’est pas exigé.
  - Procédure de création de compte : `docs/backoffice.md`.

## D8 — Prise en charge d’un dossier

- **Date** : 11 novembre 2026
- **Statut** : décidé par le chef de projet
- **Décision** : quand un validateur ouvre un dossier `SUBMITTED`, il le prend en charge. La transition `SUBMITTED → IN_REVIEW` est jouée automatiquement par `claim_dossier` et journalisée à son nom. Un dossier déjà `IN_REVIEW` reste ouvert aux autres validateurs, comme l’exige la double validation. Un validateur partie au dossier ne le prend pas en charge (RG-03) : il le voit en lecture seule.

---

# Lot X — fondations du cahier d’extension (passe 1 : X1 à X3)

Principe : tant que le client n’a pas tranché, le comportement par défaut ne change pas. Les choix ci-dessous sont ceux que le prompt du lot laissait ouverts ; ils sont révisables au kickoff. Le document d’analyse `ALIGNEMENT-CAHIER-EXTENSION.md` (questions K1 à K14) n’était pas disponible dans l’espace de travail : seules les questions citées par le prompt (K1, K2, K3) sont référencées ici.

## X-0 — Organisation des migrations du lot X

- **Date** : 12 novembre 2026
- **Décision** : `0007_lotx_enums.sql` (valeurs d’enum : `INFO_REQUESTED`, `REJECTED`, `IMMEDIATE`) et `0008_lotx.sql` (X1 à X3) sont appliquées sur le projet de développement à la fin de la passe 1. Comme une migration appliquée n’est jamais modifiée, la passe 2 ajoute **une migration par tâche**, appliquée à la fin de sa tâche : `0009_lotx_x4.sql`, `0010_lotx_x5.sql`, `0011_lotx_x6.sql`, `0012_lotx_x7.sql` (au lieu d’un seul `0009_lotx_p2.sql` annoncé à la passe 1 : un fichier unique aurait dû être modifié après son application, ou appliqué d’un bloc sans commit par tâche). Leur test est un nouveau fichier, `supabase/tests/04_lotx_p2.sql` (et sa variante éditeur), plutôt que la suite de `03_lotx.sql`, qui reste celui de la passe 1.

## X-1 — Sécurité du TrustLink

- **Date** : 12 novembre 2026
- **Choisi** :
  - **Plus aucun lien** : partage, copie, enregistrement du QR et adresse du lien retirés de l’écran du jeton ; route `t/[reference]`, rejeu d’un lien après connexion, `buildLink`, `parseDeepLink` et `EXPO_PUBLIC_LINK_BASE` supprimés. Seul lien interne : `diaspay://tranche/<identifiant de tranche>` (`parseInternalLink`, `+native-intent.tsx`) ; toute autre adresse est ignorée. Le build web garde ses routes adressables par URL (outil de développement), toujours derrière la session et la RLS.
  - **QR** : affiché au payeur connecté seulement, pour sa tranche **payée** (`PAID_LOCKED`) ; le bouton « Afficher le QR » d’une tranche à payer est retiré (écart visible, voir le compte rendu). Capture d’écran interdite sur iOS et Android (`expo-screen-capture`). Avec `eqr_image_enabled = 'false'`, la référence reste affichée (non sélectionnable) pour la saisie manuelle par le prestataire.
  - **Lecture du jeton réservée au payeur** (RLS de `tranche_tokens`) : avant, toutes les parties le lisaient, donc le prestataire pouvait confirmer sans le QR du payeur.
  - **Même réponse** pour une référence inconnue et un dossier étranger : `resolve_reference_info` renvoie `null` (traduit en `UNKNOWN_REFERENCE` par le client) au lieu de lever une erreur, pour que l’échec soit enregistré (une erreur annulerait l’enregistrement). `confirm_by_reference` lève `UNKNOWN_REFERENCE` dans les deux cas, sans enregistrer l’échec, mais applique la limite.
  - **Limitation** : `app_config.reference_failure_limit = 10` par utilisateur et par heure glissante ; `security_events` (ajout seul, lecture par le personnel) ne garde que les 4 premiers caractères de la référence tentée ; `SUSPICIOUS_ACTIVITY` écrit une fois au seuil.
  - **Révocation** : par l’initiateur (créateur du dossier) tant que la tranche n’est pas payée, ou par un administrateur non partie à tout moment ; motif obligatoire ; le jeton révoqué est conservé (clé primaire propre, un seul jeton actif par tranche). `reissue_token` révoque puis émet une nouvelle référence, jamais journalisée. Le rejet d’une demande révoque aussi le jeton.
  - **Ouverture** : `mark_received` ne journalise que la première ouverture (`REQUEST_VIEWED`), quel que soit l’état de la tranche.
  - **Gabarits externes** : trois familles (`PAYMENT_REQUEST_RECEIVED`, `REQUEST_UPDATED`, `PAYMENT_UPDATED`), français et anglais, sans aucun paramètre ; l’e-mail et WhatsApp ajoutent « DiasPay ne vous envoie jamais de lien de paiement… ». Aucun canal externe n’est encore branché.
- **Reste à décider** : `eqr_image_enabled` en production ; signature cryptographique réelle et vérification hors ligne (TrustEngine) ; durée de validité définitive des jetons ; fournisseur SMS, e-mail, WhatsApp. État détaillé : `docs/specs/trustlink-security.md`.

## X-2 — Décisions du payeur (serveur et domaine, sans écran)

- **Date** : 12 novembre 2026
- **Choisi** :
  - Transitions passées **uniquement** par `request_info`, `answer_info` et `reject_request` (motif de 3 à 2000 caractères) ; `transition_tranche` les refuse (`TRANSITION_FORBIDDEN`).
  - Une demande d’informations n’est possible que si le payeur **n’est pas** l’initiateur (sinon personne ne pourrait répondre) ; l’initiateur est le créateur du dossier (demandeur, ou prestataire en X3).
  - Le motif d’un rejet est conservé comme message `NOTE` ; `REJECTED` est terminal et compte pour la clôture. Le retour à `AWAITING_PAYMENT` après une réponse n’envoie pas de nouvelle alerte `PAYMENT_READY` (l’alerte est `INFO_ANSWERED`).
  - Destinataires : `INFO_REQUESTED`, `INFO_ANSWERED`, `REQUEST_REJECTED` aux autres parties que l’auteur ; alertes sans texte ni montant.
  - Pièces d’une réponse : documents de la tranche, insérés par l’initiateur pendant `INFO_REQUESTED` (politiques `docs_insert_info`, `dossiers_insert_info`) ; `answerInfo` de l’API ne prend que le texte (l’envoi des pièces viendra avec l’écran, lot Y).
  - Mode `IMMEDIATE` : ajouté, **aucun type de besoin ne l’utilise** (K1) ; testé en basculant temporairement `RENT` dans la transaction annulée du test SQL, et dans le domaine (`paymentOutcome`).
- **Reste à décider** : expiration d’une tranche en `INFO_REQUESTED` (aujourd’hui : aucune) ; effet d’un rejet sur les tranches suivantes (aujourd’hui : seule la tranche rejetée est close, un jalon suivant reste bloqué car il attend une tranche débloquée) ; flux par défaut (K1) et validation par défaut (K2).

## X-3 — Demandes initiées par un prestataire ou un tiers

- **Date** : 12 novembre 2026
- **Choisi** :
  - `profiles.can_initiate_requests` : **enrôlement provisoire**, faux par défaut, modifiable seulement par un administrateur (déclencheur `guard_profile`, comme `platform_role`). L’enrôlement réel (niveaux de vérification) sera défini au kickoff (K3).
  - Rôle explicite du brouillon `creatorRole` (`NeedDraft`, stocké avec le brouillon) ; `createDraft({ vertical, creatorRole })` dans l’API est un raccourci de `saveDraft`. **Sans rôle explicite, rien ne change** : demandeur si le profil l’est, sinon payeur. Un profil « prestataire » sans rôle explicite crée donc en payeur, comme le serveur le faisait déjà ; le simulateur, qui le refusait, est aligné.
  - Rôle `PROVIDER` : autorisation obligatoire (`INITIATION_NOT_ALLOWED`), payeur désigné par téléphone (invitation s’il n’a pas de compte, rattachement à l’inscription), jamais soi-même (`SELF_PAYER`), payeur exigé à la soumission ; le nom du prestataire est celui du profil du créateur ; un prestataire n’agit sur un brouillon que s’il l’a créé.
  - `PAYMENT_REQUEST_RECEIVED` est envoyé au payeur **à la soumission** (dès que les contrôles existants passent), avant la validation du bureau de contrôle, qui reste obligatoire (aucun changement de K2). Un payeur sans compte ne reçoit rien ; il retrouve la demande à son inscription.
  - Aucun écran : l’assistant de création garde sa forme (la variante « je suis prestataire » viendra au lot Y).
- **Reste à décider** : politique d’enrôlement et niveaux de vérification (K3) ; tiers non prestataire ; notification d’un payeur invité après son inscription.

## X-4 — TrustVault : empreintes et consultations

- **Date** : 12 novembre 2026
- **Choisi** :
  - **Empreinte** : `documents.content_hash` (SHA-256, 64 caractères hexadécimaux, normalisée en minuscules) et `hash_algo` (`SHA-256`), calculées sur l’appareil avant l’envoi (`expo-crypto` 58 sur les octets lus par `expo-file-system`, WebCrypto sur le web), enregistrées par `add_document` (paramètre facultatif `p_hash`, même signature d’appel sans empreinte) ; le simulateur reçoit la même fonction dans l’application. **Immuables** : aucune modification, ni ajout après coup sur une pièce enregistrée sans empreinte (`HASH_IMMUTABLE`).
  - **Empreinte facultative côté serveur** tant que le réglage `require_content_hash` vaut `false` (défaut) : les versions déjà installées de l’application et les tests existants envoient des pièces sans empreinte. L’application, elle, en envoie toujours une. À passer à `true` avant la production (liste de contrôle).
  - **Réutilisation (TrustProof)** : `document_reuse(hash, tx)` compte les **autres dossiers soumis** (brouillons exclus) contenant la même empreinte. Une partie n’interroge qu’une empreinte d’une pièce qu’elle voit (sinon `NOT_FOUND`, même réponse qu’une empreinte inconnue) et ne reçoit qu’un nombre ; le personnel reçoit aussi les références courtes. Contrôle `DOCUMENT_REUSED` (ATTENTION, sans blocage) dans `dossier_checks`, détail : type de pièce et références. Une même pièce d’identité réutilisée par le même payeur déclenche aussi l’alerte : c’est voulu, le validateur juge.
  - **Consultations** : `get_document_access` journalise `DOCUMENT_VIEWED` (acteur, rôle, pièce ; horodatage de la ligne) pour toute partie et le personnel, puis le stockage autorise la lecture du fichier 2 minutes (même mécanisme que le lot 5). **Changement voulu** : une partie ne lit plus un fichier d’un dossier soumis sans consultation journalisée. Exception : le brouillon jamais audité de son créateur (non journalisé, sinon il deviendrait insupprimable, décision D4).
  - **Immuabilité** : déclencheur sur `documents` : ni modification ni suppression (`DOCUMENT_LOCKED`) hors brouillon ou dossier rejeté, sauf une pièce de réponse pendant `INFO_REQUESTED` ; la suppression du dossier lui-même et la réinitialisation de démonstration restent possibles. Les fichiers du bucket étaient déjà protégés (aucune politique de mise à jour, suppression limitée aux brouillons jamais audités).
  - Aucun écran mobile n’affiche aujourd’hui une pièce déjà envoyée ; `documentUrl` passe désormais par `get_document_access`, et le back-office garde `open_document` (lot 5, même journal).
- **Reste à décider** : passage de `require_content_hash` à `true` ; durée de conservation des pièces et des journaux de consultation (exigence 5.3) ; chiffrement applicatif des pièces au repos (aujourd’hui : chiffrement du stockage Supabase) ; contrôle de réutilisation entre payeurs différents seulement, si les alertes sur les pièces d’identité gênent le bureau.

## X-5 — Fondations des paiements

- **Date** : 12 novembre 2026
- **Choisi** :
  - **Aucun appel à TrustPayWay.** `PaymentPort` v2 dans le domaine (`createPayment`, `getPaymentStatus`, `refund`, `verifyWebhook`, `parseWebhook`) ; un adaptateur simulé qui répond par des **événements signés** (HMAC-SHA256), appliqués par le même chemin que ceux du partenaire, dans le simulateur (`PaymentEngine`) comme sur le serveur (`demo_settle_payment` → `apply_payment_event`, mock_mode).
  - **Paiement de l’application** : `payTranche` passe désormais par `start_payment` puis par l’événement simulé, au lieu de `simulate_tranche_system(…, 'PAID_LOCKED')` (toujours disponible pour les tests existants). Résultat visible identique (tranche payée, fonds bloqués). Clé d’idempotence : une par écran de paiement (nouvel essai, double appui : jamais un second paiement).
  - **Tentatives** : clé unique de 8 à 200 caractères ; au plus une tentative en cours ou réussie par tranche ; fournisseur `app_config.payment_provider` (`SIMULATED`). Seul le payeur paie (`PAYER_ONLY`).
  - **Événements** : `apply_payment_event` réservée au rôle `service_role` (ni `anon`, ni `authenticated`) ; la signature est vérifiée par l’appelant, une signature invalide est enregistrée sans être appliquée ; la fonction répond toujours, sans exception, pour que l’événement reste enregistré.
  - **Journal** : plan de comptes minimal à faire valider (`docs/specs/ledger.md`) ; équilibre par devise vérifié par une contrainte différée ; lignes immuables ; remboursements par contrepassation ; versement au prestataire écrit au déblocage par un déclencheur sur `release_events` (tous les déclencheurs de déblocage sont couverts).
  - **Remboursements** : administrateur non partie, jamais au-delà du payé, idempotents ; une tranche débloquée n’est pas remboursable par cette voie. **Le litige tranché en faveur du payeur ne crée pas de remboursement** (comportement inchangé) : le rapprochement le signale.
  - **Rapprochement** : vue `v_reconciliation` (personnel), onze codes d’écart, mêmes règles dans le simulateur.
- **Reste à décider** : validation du plan de comptes et des frais ; expiration d’une tentative sans réponse ; lien entre litige et remboursement ; fonction Edge de réception des webhooks de TrustPayWay et schéma de signature ; écran de rapprochement pour le bureau de contrôle.

## X-6 — Types de besoin configurables (noyau et modules)

- **Date** : 12 novembre 2026
- **Choisi** :
  - **`request_modules`** : code, libellés et descriptions (français, anglais), activé, vague, mode de déblocage, délai de contestation, double validation, `platform_review`, plusieurs payeurs, pièces requises (JSON : type, obligatoire, nombre maximal de fichiers, libellés), ordre d’affichage. Amorcée avec les valeurs actuelles ; **la migration vérifie** qu’elles coïncident avec `release_rules`, `required_documents` et `open_verticals` avant de les remplacer, et s’arrête sinon. Écriture réservée aux administrateurs (RLS) ; un module se contrôle à l’écriture (types de pièce, 1 à 10 fichiers, libellés).
  - **Colonne `transactions.vertical` conservée** (nom inchangé), passée de l’enum `vertical` à `text` avec une clé étrangère vers `request_modules(code)`. L’enum `vertical` reste en base, inutilisé, pour le retour arrière. Les vues du bureau (`bo_dossiers`, `bo_evidence_queue`, `bo_disputes`) sont recréées à l’identique à partir de leur définition en base.
  - **`release_rules` et `required_documents` deviennent des vues** sur `request_modules` ; les anciennes tables sont **renommées** (`_release_rules_0003`, `_required_documents_0005`), pas supprimées. `app_config.open_verticals` n’est plus lu : l’ouverture est `request_modules.enabled`.
  - **Réversible** : `supabase/rollbacks/0011_lotx_x6_down.sql` (refuse si un dossier utilise un module ajouté depuis). Testé dans une transaction annulée sur le jeu de données du projet de développement augmenté de 300 dossiers synthétiques (tous types, huit statuts) : application, retour arrière, puis comparaison (303 dossiers, règles, pièces et ouverture identiques) et tests 00 à 03 verts.
  - **`platform_review`** : `needs_platform_review(tx)` et, à la soumission, `ALWAYS` = file du bureau (inchangé), `NEVER` = validation automatique par le système (`SUBMITTED → VALIDATED`, journal `AUTO_VALIDATED`, sans ligne de validation), `RISK_BASED` = automatique sauf montant au seuil de double validation, **première demande validée** du créateur, ou doublon (même règle que le contrôle `DUPLICATE`). **Double validation toujours appliquée** : un dossier qui exige deux validateurs (module ou seuil) va toujours au bureau, quel que soit le mode. **Tous les modules restent `ALWAYS`.**
  - **Client** : `listModules()` ; l’assistant lit la liste des types, les pièces requises (et leur nombre maximal de fichiers), la règle de déblocage du récapitulatif et les libellés dans les modules, avec les valeurs du code tant que la liste n’est pas chargée. `RELEASE_RULES`, `REQUIRED_DOCUMENTS` et `VERTICALS` restent les valeurs par défaut du simulateur et des tests (`DEFAULT_MODULES`), comparées par test à l’amorçage SQL.
  - Changements de comportement voulus, invisibles avec les modules par défaut : un code de type de besoin bien formé inconnu de l’application est accepté (un module peut s’ajouter par des données) ; le simulateur répond `VERTICAL_UNAVAILABLE` (comme le serveur) au lieu de `VALIDATION` pour un type fermé.
- **Reste à décider** : valeurs de `platform_review` par module (K2) ; écran d’administration des modules (back-office) ; filtre « Verticale » du back-office encore limité aux six types connus ; suppression de l’enum `vertical` et des tables renommées une fois le retour arrière jugé inutile.

## X-7 — Structure multi-payeurs (préparation, sans interface)

- **Date** : 12 novembre 2026
- **Choisi** :
  - `transaction_parties` : identifiant propre (`id`, clé primaire) au lieu de (transaction, rôle) ; unicité (transaction, utilisateur, rôle) et (transaction, téléphone invité, rôle). **Un seul demandeur et un seul prestataire** par dossier, comme avant (index unique sur le rôle hors payeur), pour que rien ne change hors des payeurs.
  - Second payeur : **déclencheur de contrainte** (`_check_multiple_payers`, `MULTIPLE_PAYERS_NOT_ALLOWED`), qui lit `request_modules.multiple_payers` (faux partout). Il s’applique à toute écriture, y compris hors des politiques RLS. Aucune fonction ni API ne propose d’ajouter un payeur (pas d’interface) ; la règle du domaine (`checkAddPayer`) est prête pour la phase 2.
  - Retour arrière : `supabase/rollbacks/0012_lotx_x7_down.sql`, à jouer avant celui de 0011 ; la chaîne 0012 puis 0011 est testée dans une transaction annulée (jeu de données du développement, puis tests 00 à 03).
  - Suite (contributions, cible, clôture, surplus, anonymat) : brouillon `docs/specs/multi-payers.md`.
- **Reste à décider** : tout ce que liste `docs/specs/multi-payers.md` (types concernés, parts, échéance non atteinte, anonymat, litiges).

---

# Lot X version 2 — refonte du noyau après le kickoff

Le prompt « Lot X (version 2) » remplace le premier lot X. Modèle cible : `docs/specs/modele-cible-v2.md` (décisions K1 à K14). Le document `ALIGNEMENT-CAHIER-EXTENSION.md` n’a pas été fourni : `docs/alignement-cahier-extension.md` n’existe pas.

## X0-v2 — Reprise de l’ancien lot X, migrations

- **Date** : 12 novembre 2026
- **Choisi** :
  - L’ancien lot X (0007 à 0012) est appliqué et conservé : jamais modifié. La version 2 continue la numérotation : `0013_lotx2_enums.sql` (valeurs d’enum seulement, fichier séparé), `0014_lotx2_core.sql` (X2), `0015_lotx2_x1.sql` (compléments X1, qui dépendent du mode de règlement), `0016_lotx2_x3.sql` (X3), puis `0017_lotx2_fixes.sql`, `0018_lotx2_fixes2.sql` et `0019_lotx2_fixes3.sql` (défauts de 0014 trouvés en mettant les tests et les écrans à jour ; 0014 étant appliquée, elle n’est pas retouchée). 0019 : un remboursement intégral décidé par un litige sur des fonds encore bloqués (CONDITIONAL) les marque rendus (RETURNED), pour qu’ils ne puissent plus être libérés au prestataire. Commits par tâche : X2, puis X1, puis X3 (X1 dépend du mode de règlement de X2).
  - Ancien X1 : conservé ; ancien X2 (`INFO_REQUESTED`, `REJECTED`) : conservé avec la table 3.2 ; `IMMEDIATE` → `settlement_mode = DIRECT` (voir X2-v2) ; `platform_review` : défaut `NEVER` ; `can_initiate_requests` : conservé jusqu’à X4 (enrôlement).
  - Écrans : adaptations minimales listées dans `docs/lotx2-adaptations-ecrans.md`.
  - Tests : 00 à 04 mis à jour volontairement, avec un nouveau test `05_lotx2_p1.sql` (et sa variante éditeur) pour la passe 1. Chaque contrôle modifié, remplacé ou ajouté est listé avec sa raison dans `docs/lotx2-controles-sql.md`.

## X2-v2 — Le noyau : opérations, demandes, états, règlement direct (K1, K2, K5, K6, K7)

- **Date** : 12 novembre 2026
- **Choisi** :
  - **Statuts** exactement ceux des sections 3.1 et 3.2. PostgreSQL ne retire pas une valeur d’enum : les anciennes valeurs (SUBMITTED, VALIDATED, TOKEN_ISSUED, IN_PROGRESS, DISPUTED pour l’opération ; PLANNED, AWAITING_PAYMENT, PAID_LOCKED, CONFIRMED, RELEASED, EVIDENCE_SUBMITTED, DISPUTED pour la demande ; IMMEDIATE) restent dans les types, mais des contraintes (`transactions_status_v2`, `tranches_status_v2`, `tranches_no_immediate`, `request_modules_no_immediate`) les refusent, et le TypeScript ne les connaît plus. `IN_REVIEW` est gardé comme sous-état de la revue (prise en charge D8) : la section 5 du modèle le prévoit.
  - **Données de développement converties**, pas effacées (aucune donnée de production) : correspondance de la section 5 (PLANNED → DRAFT, AWAITING_PAYMENT → SUBMITTED, payée → PAID avec `funds_state`, opération en cours → ACTIVE, rejetée → CANCELLED, litiges → dossiers RESOLVED avec issue). Plus sûr qu’un `demo_reset()` : les comptes de démonstration gardent leurs dossiers.
  - **Soumission** : `submit_operation` (et `transition_tx(…,'SUBMITTED')`, gardée comme alias pour les appels existants). Mêmes contrôles qu’avant, plus un payeur obligatoire pour toute opération. NEVER → ACTIVE (`AUTO_ACTIVATED`, auteur : l’initiateur qui soumet) ; sinon PENDING_REVIEW. L’activation soumet les demandes dues (RG-12 conservée). Plus de jeton d’opération ni d’étapes « système » simulées (`auto_issue_token` n’est plus lu).
  - **Revue par le bureau** : file du lot 5 inchangée côté interface (`bo_dossiers` : PENDING_REVIEW et IN_REVIEW). Approbation → ACTIVE (alerte `TX_VALIDATED`) ; rejet → **CANCELLED** avec motif (alerte `TX_REJECTED`). **D4 remplacée** pour ce parcours : plus de correction d’une opération rejetée (l’initiateur en crée une nouvelle) ; l’abandon devient l’annulation par l’initiateur (`cancelOperation`, DRAFT ou ACTIVE → CANCELLED ; en ACTIVE avec une demande payée, seules les demandes restantes sont annulées et l’opération se clôt).
  - **Mode de règlement** : `transactions.settlement_mode`, recopié du module à la création du brouillon. Vague 1 (Scolarité, Santé, Loyer) en DIRECT ; vague 2 (Agro, Immobilier, Terrain) en CONDITIONAL, avec leurs règles de libération en données. En DIRECT : paiement → PAID, versement au prestataire au journal (`DIRECT_PAYMENT`), reçu immédiat, ni jeton, ni scan, ni délai de contestation. En CONDITIONAL : PAID avec `funds_state = HELD`, puis confirmation (scan du prestataire, ou payeur en PAYER_CONFIRM : `confirm_service`), preuves (`submit_evidence`, décision du bureau), libération (`approve_release`, délai écoulé, ou litige) → RELEASED ; `funds_state = RETURNED` si les fonds reviennent au payeur. `confirmed_at` et `evidence_submitted_at` remplacent les anciens statuts.
  - **Paiement** (en attendant `accept_and_pay` en X5) : `start_payment` passe la demande SUBMITTED → ACCEPTED ; l’événement du partenaire la passe à PAID, ou la rend payable (ACCEPTED → SUBMITTED) si toutes les tentatives échouent. Un remboursement versé passe PAID → REFUNDED (`refunded_minor`, partiel ou total).
  - **Litige distinct** : statuts OPEN (ouverture), AWAITING_RESPONSE (le bureau demande une précision : `request_dispute_response`), IN_MEDIATION (la partie adverse a répondu, ou une partie a complété : `respond_dispute`, `add_dispute_message`), RESOLVED (avec une issue). Le modèle ne fixe pas les transitions entre ces statuts : celles-ci sont un choix à valider. Avant paiement (SUBMITTED, INFO_REQUESTED, ACCEPTED) : `on_hold`, opération SUSPENDED (le paiement et la demande d’informations répondent `REQUEST_ON_HOLD`) ; issue NO_ACTION seulement, qui lève la suspension. Après paiement : statut inchangé ; issues de remboursement (remboursement lié, contrepassation) ou, en CONDITIONAL avec fonds bloqués, FUNDS_RELEASED / FUNDS_RETURNED. Un litige en cours bloque la libération automatique.
  - **Suspension pour fraude** : `suspend_operation` et `lift_suspension` (personnel non partie), sans écran.
  - **Expiration** : `expire_due_requests` (pg_cron, toutes les heures), selon `request_modules.request_expiry_days` : point ouvert, aucune valeur, donc aucune expiration aujourd’hui.
  - **Alertes** : demande soumise → `PAYMENT_READY` si le payeur est l’initiateur, `PAYMENT_REQUEST_RECEIVED` sinon (au payeur seul) ; paiement exécuté → `REQUEST_PAID` (nouvelle) ; confirmation et libération en CONDITIONAL → `TRANCHE_CONFIRMED`, `TRANCHE_RELEASED` (sauf libération décidée par un litige : `DISPUTE_RESOLVED` seule, 0017).
  - **Vue `payment_requests`** (lecture seule) et colonnes du modèle (`target_amount_minor`, `scheduled_for` générées depuis `amount_minor` et `due_date`, `currency` recopiée de l’opération) ; le TypeScript parle de `PaymentRequest` (`Tranche` reste un alias).
  - **Domaine** : `operationMachine`, `paymentRequestMachine` (chaque transition permise et refusée, par acteur, testée ; parité avec les tables SQL testée), `conditionalRelease`, `disputes`.
  - **Journal en DIRECT** : le paiement est aussitôt versé (journaux PAYMENT puis RELEASE). Un remboursement intégral laisse alors `PARTNER_CASH` à −montant et `DUE_TO_PROVIDER` à +montant pour la demande, ce qui se lit « le prestataire doit rendre la somme ». Le journal reste équilibré. Cette lecture est à valider avec le plan de comptes (`docs/specs/ledger.md`), qui sera revu en X5.
- **Reste à décider** : transitions entre statuts de litige ; durée d’expiration par module ; seuil `RISK_BASED` ; plan de comptes en DIRECT (rétrofacturation). Voir `docs/open-parameters.md`.

## X1-v2 — Compléments de sécurité du TrustLink et du QR (K4)

- **Date** : 12 novembre 2026
- **Choisi** : l’ancien X1 est conservé. `eqr_image_enabled` vaut désormais `false` (QR retiré du parcours par défaut ; code conservé pour CONDITIONAL). Résolution d’une référence : le payeur, l’initiateur, et le prestataire **en CONDITIONAL seulement** (la confirmation par scan l’exige) ; même réponse pour « inconnue » et « pas partie ». Les jetons de demande n’existent qu’en CONDITIONAL : émis à la soumission, réémission refusée en DIRECT (`NO_TOKEN`, 0018).
- **Reste à décider** : l’image du QR en CONDITIONAL ; QR dynamique du commerçant (interface plus tard, schéma en X3).

## X3-v2 — Décisions du payeur, jeton de présentation (K4, K6)

- **Date** : 12 novembre 2026
- **Choisi** :
  - `request_info` (SUBMITTED → INFO_REQUESTED), `answer_info` (→ SUBMITTED), `reject_request` : fonctions du premier lot, statuts v2.
  - **`accept_plan`** : le payeur accepte le principe du plan, une fois (idempotente), ce qui n’autorise aucun paiement à l’avance. L’action est journalisée et l’alerte `PLAN_ACCEPTED` part aux autres parties. Elle est aussi possible quand l’opération est suspendue.
  - **Jeton de présentation** : `presentation_tokens` ne conserve que l’empreinte SHA-256 de la référence. La référence (32 caractères hexadécimaux) n’est renvoyée qu’à l’émission et jamais journalisée.
    - Émission par l’initiateur, pour une demande soumise. Chaque émission révoque les jetons précédents non pris (rotation). `revoke_presentation_tokens` révoque explicitement.
    - Prise en charge à usage unique. Elle lie la demande à l’utilisateur connecté : le payeur invité par téléphone, ou un payeur encore inconnu. Elle renvoie un résumé minimal (nom de l’initiateur, montant, devise) et n’autorise aucun paiement.
    - Refus explicites : expiré (`TOKEN_EXPIRED`), révoqué (`TOKEN_REVOKED`), déjà pris (`TOKEN_USED`).
    - Référence inconnue, demande déjà liée à un autre payeur, ou prise en charge par l’initiateur lui-même : réponse nulle, et l’échec compte pour la limitation (`TOO_MANY_ATTEMPTS`).
    - Durée de vie : réglage `presentation_token_ttl_seconds`, point ouvert. La valeur 90 est posée en développement seulement (mock_mode) ; sans réglage, l’émission répond `NOT_CONFIGURED`.
  - **Initiation par un prestataire** : inchangée (`can_initiate_requests`) jusqu’à X4 (niveaux d’enrôlement).
  - Aucun écran nouveau. `acceptPlan` est exposé par l’API ; le jeton de présentation ne l’est pas encore (interface du lot Y).
- **Reste à décider** : durée de vie et rotation du QR de présentation (avec le partenaire et en test) ; affichage obligatoire du nom du commerçant, du montant puis des frais avant toute autorisation (lot Y, X5 pour les frais).


## X4-v2 — Enrôlement et niveaux (K3)

- **Date** : 12 novembre 2026
- **Choisi** (migration `0020_lotx2_x4.sql`, test `06_lotx2_p2.sql`, partie X4) :
  - **Niveau** : `profiles.enrolment_level` (N0 à N3, défaut N0). C’est du texte avec une contrainte, pas une énumération, pour se passer d’un fichier d’énumérations séparé. Le niveau est protégé comme `platform_role` (déclencheur `guard_profile`, code `PROFILE_PROTECTED`). Un profil créé directement par un client est forcé à N0.
  - **Initiation** : N1 pour initier une demande en demandeur, N2 en prestataire (commerçant). Le payeur qui crée son propre besoin reste en N0 : il n’envoie de demande à personne. Contrôle dans `save_draft`, puis de nouveau à la soumission (`ENROLMENT_REQUIRED`).
  - **`can_initiate_requests` (lot X, 0008) supprimée.** Conversion des données de développement seulement (mock_mode) : l’ancienne autorisation devient N2, et un demandeur (rôle principal ou initiateur d’un dossier) devient N1. Hors mock_mode, personne n’est relevé sans dossier. Le code `INITIATION_NOT_ALLOWED` devient `ENROLMENT_REQUIRED` (`docs/error-codes.md`, codes renommés).
  - **Dossiers** : `enrolment_cases` (un seul dossier ouvert par profil), `enrolment_documents`, et le journal immuable `enrolment_events`. Les dossiers d’enrôlement ne concernent aucune transaction, d’où un journal à part plutôt que `audit_log`. Pièces exigées : N1 pièce d’identité et selfie ; N2 immatriculation et justificatif d’activité, après le N1 du représentant ; N3 documents légaux et mandat du représentant, après le N1.
  - **KycPort** (`@diaspay/domain`) : N1 et N2 passent par l’adaptateur, N3 par la revue manuelle.
    - En mock_mode, le résultat simulé vient du réglage `kyc_simulated_result` (APPROVED, REJECTED ou REVIEW ; APPROVED en développement). Il passe par le même chemin (`_apply_kyc`) que l’adaptateur réel.
    - L’adaptateur réel appellera `apply_kyc_result`, réservée au rôle service. Elle est sans effet sur un dossier déjà tranché.
    - REVIEW envoie le dossier au bureau.
  - **Revue par le personnel** : `claim_enrolment_case` (un seul relecteur), puis `decide_enrolment` (approbation, ou refus avec motif). Le personnel n’examine jamais son propre dossier (`SELF_REVIEW`). Aucun écran (lot Y).
  - **Pièces d’identité** : bucket privé distinct `identity`. Chaque titulaire dépose dans son dossier `<uid>/` ; aucune modification ni suppression. La lecture n’est possible que dans les 2 minutes qui suivent une consultation journalisée (`get_enrolment_document_access`), par le titulaire ou par le relecteur qui a pris le dossier en charge. Les autres validateurs n’y ont pas accès.
  - **Plafonds** (`enrolment_limits`, par niveau et devise, par paiement, par jour et par mois) :
    - Aucune valeur n’a été fournie (point ouvert 1) : la table est vide hors développement.
    - Ligne absente : refus prudent (`LIMITS_NOT_CONFIGURED`), sauf si le réglage `limits_when_missing` vaut explicitement ALLOW.
    - En mock_mode, des lignes de développement sans aucun plafond (`dev_only`) gardent les démonstrations payables, sans inventer de nombre.
    - Le contrôle porte sur le payeur, dans la devise de la demande. Jour et mois sont des périodes civiles UTC, et les paiements en cours comptent. Il s’applique à l’acceptation (`accept_and_pay`, X5).
  - **Simulateur** : niveau par utilisateur (`MockUser.enrolmentLevel`, N0 par défaut) et adaptateur KYC simulé. Le compte de démonstration de l’application est N2 dans le simulateur ; sur Supabase, les comptes de démonstration et de test sont relevés par `seed.sql`.
- **Contrôles SQL modifiés** : 00, 01, 02, 03 et 05 relèvent leur demandeur à N1 dans le jeu d’essai. Dans 03, les trois contrôles de `can_initiate_requests` sont remplacés par des contrôles du niveau. Détail dans `docs/lotx2-controles-sql.md`.
- **Reste à décider** : le prestataire de vérification d’identité (adaptateur réel) ; les plafonds (point ouvert 1) ; la période des plafonds (jour civil UTC ou glissant) ; si le prestataire désigné par un payeur doit aussi être enrôlé ; la conservation des pièces d’identité (point ouvert 6).

## X5-v2 — Paiements, devises, remboursements (K7, K9, K10, K12)

- **Date** : 12 novembre 2026
- **Choisi** (migration `0021_lotx2_x5.sql`, test `06_lotx2_p2.sql`, partie X5) : 0010 (tentatives, événements, journal, rapprochement) est complétée, pas refaite.
  - **Statuts du modèle cible** : tentative INITIATED → PENDING → CONFIRMED ou FAILED, uniquement par des événements du partenaire ou du simulateur ; remboursement REQUESTED, EXECUTED, FAILED. Les anciennes valeurs (SUCCEEDED, PENDING) sont converties par la migration et refusées par les contraintes. Les **types d’événement** du partenaire (`PAYMENT_SUCCEEDED`, `REFUND_SUCCEEDED`…) et les **codes d’écart** du rapprochement (`SUCCEEDED_WITHOUT_EVENT`…) gardent leur nom : ce sont des codes stables, pas des statuts.
  - **Contributions** (K9) : une demande est payée quand la somme des contributions confirmées atteint son montant cible. En phase 1, une seule contribution du montant total, créée à l’acceptation. Après un échec, la contribution passe en FAILED et une nouvelle tentative en crée une autre. Une contribution entièrement remboursée passe en REFUNDED.
  - **Devis** (`fx_quotes`, K10) : demandé avant l’autorisation (`get_quote`), figé (déclencheur, `QUOTE_FROZEN`), utilisable une fois, conservé avec le paiement.
    - Contenu : devises, taux, source, horodatage, expiration, frais par poste (service, change, moyen de paiement) et total débité.
    - Devise canonique : celle de la demande. Le journal et les montants des tentatives restent dans cette devise ; les frais sont des lignes du journal `PAYMENT` dans la devise débitée (équilibre par devise inchangé).
    - Conversion exacte, **arrondie au supérieur** : le payeur couvre toujours le montant de la demande.
    - Le partenaire ne cote pas encore (point ouvert 7). Le simulateur cote à partir du réglage `simulated_fx_rates` et marque le devis `simulated`. En développement, seule la parité fixe EUR/XAF (655,957) est posée : aucun taux USD n’est inventé, d’où `QUOTE_UNAVAILABLE`.
    - Durée de vie : `fx_quote_ttl_seconds` (300 s en développement seulement ; absent, `NOT_CONFIGURED`). Frais : barème `fee_schedule` (absent : aucun frais), point ouvert 9.
  - **`accept_and_pay(p_request, p_idempotency_key, p_quote_id)`** contrôle, dans l’ordre :
    - le rejeu de la même clé ;
    - la partie, le payeur, la suspension, l’opération active, une tentative en cours et la demande à payer ;
    - le devis (`QUOTE_INVALID`, `QUOTE_USED`, `QUOTE_EXPIRED`) ;
    - le plafond du niveau du payeur (X4).

    Il crée la contribution et la tentative INITIATED, et fait passer la demande en ACCEPTED. La condition de témoin s’ajoutera en X8.
  - **`start_payment` est conservée** comme raccourci des écrans existants : devis dans la devise de la demande, puis `accept_and_pay`, avec la même idempotence. Pourquoi : l’écran de paiement ne change pas avant le lot Y (détail des frais).
  - **Remboursement manuel (pilote)** : `mark_refund_executed(p_refund, p_partner_ref)`, réservée à un administrateur non partie. Elle exige la référence du partenaire et pose automatiquement la contrepassation (`REFUND_SETTLED`), par le même chemin (`_refund_executed`) que l’événement du partenaire. Elle est idempotente pour la même référence ; avec une autre référence, elle répond `REFUND_NOT_PENDING`.
  - **Simulateur** : moteur `PaymentEngine` mis à jour (devis, contributions, statuts, exécution manuelle), et `getQuote` et `acceptAndPay` dans l’API ; un ancien instantané est converti au chargement. `SupabaseApi` : `getQuote`, `acceptAndPay` ; `payTranche` règle la démonstration dès que la tentative est INITIATED ou PENDING.
- **Contrôles SQL modifiés** : 00, 02, 04 et 05 (noms de statut de tentative et de remboursement). Détail dans `docs/lotx2-controles-sql.md`. Test de bout en bout du bureau (`litiges.spec.ts`) : remboursement REQUESTED.
- **Reste à décider** : cotations du partenaire (point ouvert 7), durée de vie d’un devis (point ouvert 8), barème des frais et qui les paie (point ouvert 9), arrondi au supérieur à valider avec le partenaire, expiration d’une tentative sans réponse du partenaire.

## X6-v2 — Types de besoin configurables, données minimales (K13)

- **Date** : 12 novembre 2026
- **Choisi** (migrations `0022_lotx2_x6.sql` et `0023_lotx2_fixes4.sql`, test `06_lotx2_p2.sql`, partie X6) : 0011 est complétée (`request_modules`, colonne `vertical` en texte avec clé étrangère, `release_rules` et `required_documents` en vues). Le nom de colonne `vertical` reste, comme le demande le lot.
  - **Nouvelles colonnes du module** :
    - `beneficiary_mode` : NAME, REFERENCE_ONLY ou NONE ;
    - `retention_days` : vide tant que la durée n’est pas décidée (point ouvert 6), sans purge automatique ;
    - une **sensibilité** pour chaque pièce requise : STANDARD, ou SENSITIVE pour la santé.

    Valeurs vérifiées par le déclencheur `_check_module_documents` et par `checkModule` du domaine.
  - **Santé (K13)** : le devis seul, sensible ; référence du patient au lieu du nom. Décision D2 corrigée (date et raison ci-dessus).
  - **Référence du bénéficiaire** : `transactions.beneficiary_reference`, mise en majuscules. Elle ne contient ni espace (donc jamais un nom complet) ni plus de 16 caractères (`BENEFICIARY_REFERENCE_INVALID`).
    - `save_draft` refuse un nom pour un module REFERENCE_ONLY ou NONE (`BENEFICIARY_NAME_NOT_ALLOWED`), et le nom ne reste pas non plus dans le brouillon enregistré (`draft_data`).
    - `submit_operation` exige la référence (`BENEFICIARY_REFERENCE_REQUIRED`).
    - Données de développement : les noms des bénéficiaires de la santé déjà enregistrés sont effacés. Les anciennes pièces d’identité de dossiers de développement restent, mais aucune nouvelle n’est acceptée.
  - **Types de pièce** : une pièce du dossier doit être d’un type prévu par le module (`DOCUMENT_KIND_NOT_ALLOWED`). Exception : la preuve de jalon (`EVIDENCE`), rattachée à une demande et non au module (0023, défaut trouvé par le test de bout en bout du bureau).
  - **Journaux** : la consultation d’une pièce sensible (`get_document_access`, `open_document`) est journalisée sans nom de fichier ni chemin, avec l’empreinte SHA-256 du chemin, qui suffit à la lecture du fichier dans les 2 minutes. Les alertes n’ont jamais contenu de nom, d’objet ni de référence ; un test le vérifie pour la santé.
  - **Client** :
    - le domaine (`checkBeneficiary`, `isAllowedKind`, `isSensitiveKind`), `DEFAULT_MODULES` et le test de coïncidence avec l’amorçage SQL (0011, 0014, 0022) sont mis à jour ;
    - l’assistant de création lit le mode du bénéficiaire dans le module : « Référence du patient » pour la santé, rien pour NONE ;
    - simulateur et `SupabaseApi` : `beneficiaryReference`, mode du bénéficiaire, sensibilité.
  - Un type de besoin s’ajoute par une ligne de données (test : module `TEST_ANON`, sans bénéficiaire, de bout en bout). Un type de la vague 2 désactivé est refusé.
- **Contrôles modifiés** : 00, 01 et 04 (santé sans pièce d’identité, référence au lieu du nom, type de pièce non prévu) ; tests du domaine, du client, de l’application et de bout en bout du bureau (`fixtures.ts`). Détail dans `docs/lotx2-controles-sql.md`.
- **Reste à décider** : les durées de conservation (point ouvert 6) et la purge, le format exact de la référence du patient avec les établissements de santé, et la sensibilité des autres pièces (le bail et l’attestation d’inscription contiennent aussi des données personnelles).

# Lot X-C — corrections avant la passe 3

Source : état des lieux du 16 novembre 2026 (`docs/etat-des-lieux/ETAT-DES-LIEUX.md`, sections D.6, J et L ; risques R1 à R7). Hiérarchie des sources : `docs/sources-client.md` (le document du client prévaut sur `docs/specs/modele-cible-v2.md`). Migrations 0024 à 0031, test `supabase/tests/07_lotxc.sql`, contrôles modifiés dans `docs/lotx2-controles-sql.md` (section « Lot X-C »).

## Xc-2 — Chemin de paiement réel (R1)

- **Date** : 17 novembre 2026
- **Constat** : `SupabaseApi.payTranche` et `acceptAndPay` appelaient toujours `demo_settle_payment`, qui lève `DEMO_DISABLED` hors `mock_mode` : aucun paiement possible en production.
- **Choisi** : option `demoSettle` de `SupabaseApi` (défaut faux), branchée sur `EXPO_PUBLIC_DEMO` dans l’application et vraie dans les harnais de test. Hors démonstration, la tentative reste `INITIATED` ou `PENDING` et la demande `ACCEPTED` ; l’écran de l’opération affiche « Paiement en cours de confirmation » et se met à jour par le temps réel déjà publié sur `tranches` (vérifié dans `useRealtime` et `subscribeChanges`). Aucun mécanisme nouveau.
- **Conséquence** : sur le projet de développement, hors démonstration, un paiement reste en cours tant que le simulateur de scénarios (X9) n’existe pas (`docs/supabase-setup.md` §9).

## Xc-3 — Brouillons d’opération (R2)

- **Date** : 17 novembre 2026
- **Constat confirmé** (reproduit en base) : la politique `tx_update_draft` laissait le créateur modifier par PostgREST toute colonne d’un brouillon : `beneficiary_name` (nom d’un patient, contre K13), `settlement_mode`, `initiator_id`. `status` restait protégé par `guard_status`.
- **Écritures directes clientes sur `transactions`** : aucune (les applications ne font que des `SELECT`).
- **Choisi** (0024) : politique supprimée, `save_draft` seul chemin. `submit_operation` recalcule `settlement_mode` depuis `request_modules`, refuse un `initiator_id` différent du créateur (`INITIATOR_MISMATCH`, nouveau code) et un nom quand le module ne le prévoit pas (`BENEFICIARY_NAME_NOT_ALLOWED`). Aucun `grant update (colonnes)` n’a été nécessaire.
- **Non fait** : le test mort sur `'REJECTED'` de `save_draft` reste, la fonction n’ayant pas été modifiée.

## Xc-4 — Profils, numéro et nom (R3)

- **Date** : 17 novembre 2026
- **Constat confirmé** : `profiles_self_update` et `guard_profile` ne protégeaient pas `phone` : un utilisateur pouvait inscrire le numéro d’un autre et se faire désigner comme contrepartie à sa place (`_user_by_phone`).
- **Écritures directes clientes sur `profiles`** : `auth.saveProfile` (`full_name`, `country`, `primary_role`) et les préférences (`push_enabled`), dans `packages/api-client/src/supabase/auth.ts`. Conservées.
- **Choisi** :
  - 0025 : `phone` protégé par `guard_profile` (`PROFILE_PROTECTED`), convention de 0004 (déclencheur plutôt que droits par colonne). Le numéro ne change que par l’authentification : le numéro vérifié de `auth.users` est recopié (`on_auth_user_phone_changed`). Unicité du numéro **normalisé** (`profiles_phone_norm_key`) ; aucun doublon relevé le 16 novembre.
  - 0030 (complément) : à partir de N1, le nom est figé (`PROFILE_PROTECTED`) : il a été rapproché d’une pièce d’identité. En N0, `saveProfile` pose encore le nom ; réécrire la même valeur reste permis. Les fonctions serveur (KYC) ne sont pas concernées.

## Xc-5 — Prise en charge du jeton de présentation (R5)

- **Date** : 17 novembre 2026
- **Constat** : `claim_presentation_token` liait n’importe quel porteur du jeton comme payeur quand le payeur n’était connu que par son téléphone.
- **Choisi** (0026, dépend de Xc-4) : la prise en charge n’aboutit alors que si le numéro vérifié de l’utilisateur connecté est égal, une fois normalisé, à celui de l’invitation. Sinon : même réponse nulle qu’une référence inconnue, échec compté (`TOO_MANY_ATTEMPTS` inchangé). Aucun payeur désigné (cas du commerçant, K4) : comportement conservé.

## Xc-6 — Libération automatique et demande échue (R6, J1)

- **Date** : 17 novembre 2026
- **Choisi** (0027) :
  - `release_due_tranches` ne libère rien pour une opération `SUSPENDED`. Une opération `CLOSED` avec des fonds `HELD` est impossible par construction (`_request_final`, `_close_operation_if_done`, `guard_status`) : vérifié dans le code, rien changé.
  - `get_quote` et `accept_and_pay` refusent une demande dont `expires_at` est passée, avant même le passage horaire d’`expire_due_requests` (`REQUEST_EXPIRED`, nouveau code ; aucun équivalent n’existait). Après ce passage, les codes d’aujourd’hui restent.
  - Parité : domaine (`isAutoReleasable` avec `txSuspended`) et simulateur (`checkNotExpired`, `expiresAt` posée à la soumission depuis `requestExpiryDays`).

## Xc-7 — Un TrustToken pour chaque demande, y compris en règlement direct

- **Date** : 17 novembre 2026
- **Source** : cahier d’extension du client, section 1 (tout paiement est associé à un TrustToken et à un TrustLink), cas 3 et 8 (chaque demande et chaque échéance a son propre TrustToken), section 3.C (« TrustToken généré » juste après la soumission), **exigence 5.1**. Le lot X v2 avait supprimé le jeton en `DIRECT` (0014, `NO_TOKEN` en 0018) en même temps que le lien partageable et le QR : c’était un écart avec le client, corrigé ici. Le lien partageable et l’image du QR restent supprimés (`eqr_image_enabled` faux).
- **Choisi** (migration `0028_lotxc_t7.sql`, test `07_lotxc.sql`, section T7) :
  - **Émission** : `_submit_request` émet le jeton à la soumission, quel que soit le mode, et journalise `TOKEN_ISSUED` (« TrustToken généré » dans la chronologie). `reissue_token` et `revoke_token` fonctionnent en `DIRECT` ; `NO_TOKEN` ne vaut plus que pour une demande non soumise (ou au statut final).
  - **Validité en `DIRECT`** : elle est contrôlée par le **cycle de vie de la demande**, pas par une durée propre au jeton :
    - expiration : `tranche_tokens.expires_at` = `expires_at` de la demande. Tant que la durée d’expiration des demandes n’est pas fixée (point ouvert 3), ni la demande ni le jeton n’expirent ; **quand une durée sera fixée, le jeton en héritera** sans autre changement ;
    - révocation à chaque statut final de la demande (payée, refusée, annulée, échue, remboursée) et à l’annulation de l’opération (déclencheur `tranches_revoke_token_on_final` ; `transition_tx` ne révoquait rien jusque-là).
  
    Aucune durée n’est inventée.
  - **Validité en `CONDITIONAL`** (complément, migration `0031_lotxc_t7b.sql`) : jusqu’au paiement, le jeton suit lui aussi l’échéance de la demande. `token_ttl_days` ne s’applique qu’à la **phase de confirmation**, à compter du passage à PAID (et à toute réémission pendant cette phase). Avant 0031, le délai courait dès la soumission : une demande payée au 8e jour avait déjà un jeton expiré, et la confirmation par scan était refusée (`TOKEN_EXPIRED`). Les jetons `CONDITIONAL` actifs non payés ont repris l’échéance de leur demande.
  - **`auto_issue_token` supprimé** (0031) : plus aucune fonction ne le lisait depuis 0014 (seule `_simulate_token_issue`, de l’ancien parcours de validation v1, le lisait, et plus rien ne l’appelait). L’émission du TrustToken à la soumission est **inconditionnelle** : aucun réglage ne la conditionne. Le réglage, la fonction morte, la ligne de `seed.sql` et les mises à jour des tests 00, 01 et 04 sont retirés.
  - **Résolution** inchangée (`_party_token`, 0015) : en `DIRECT`, seuls le payeur et l’initiateur résolvent la référence ; le prestataire seulement en `CONDITIONAL`. Même réponse nulle pour une référence inconnue ou étrangère, limitation inchangée.
  - **Paiement** : `accept_and_pay` refuse une demande sans jeton actif (`TOKEN_REVOKED`). Le simulateur fait de même.
  - **Écrans** : aucun changement visible en `DIRECT` (pas de QR ni de lien). L’affichage du TrustToken et du DiasPay Link dans l’espace de vérification du payeur viendra au lot Y. Le reçu porte désormais la référence du jeton en `DIRECT` aussi.
  - **Données de développement** : un jeton est émis pour chaque demande `DIRECT` déjà soumise et non finale, dans la migration.
- **Contrôles modifiés** : 00, 01, 02, 03 et 05 (« aucun jeton en DIRECT » devient « un jeton par demande soumise ») ; contrat X1 réécrit ; tests du simulateur. Détail dans `docs/lotx2-controles-sql.md`.


## Xc-8 — Droits de anon et lecture des réglages (R7, D.6)

- **Date** : 17 novembre 2026
- **Constat** (T1, 16 novembre) : 14 fonctions du schéma `public` exécutables par `anon` (7 fonctions des politiques, 6 fonctions de déclencheur, et `rls_auto_enable`, qui ne vient d’aucune migration : fonction d’event trigger créée par l’option du tableau de bord Supabase) ; `app_config` lisible par tous les rôles.
- **Choisi** (0029) :
  - `app_config` : lecture réservée à `authenticated` ; aucune lecture avant connexion (vérifié dans le bureau et l’application).
  - EXECUTE retiré à `anon` et `PUBLIC` sur toute fonction du schéma `public`, par un parcours du catalogue : une fonction absente (`rls_auto_enable` sur un projet neuf) est ignorée, la migration passe partout. `authenticated` garde les fonctions des politiques et perd les fonctions de déclencheur (PostgreSQL ne vérifie pas EXECUTE au déclenchement).
  - Fonctions futures : privilèges par défaut du rôle des migrations (`postgres`, vérifié dans `pg_default_acl`) sans `anon` (réglage par schéma de Supabase) ni `PUBLIC` (réglage global de PostgreSQL). Les fonctions créées par `supabase_admin` ne sont pas couvertes ; le contrôle générique les signalerait.
  - `00_smoke` : contrôle générique (aucune fonction pour `anon`) avec une liste d’exceptions explicite et vide, à la place de la liste fermée.
- **Conséquence** : une requête de `anon` sur une table dont la politique appelle `is_party` est désormais **refusée** au lieu de rendre une liste vide. Aucune donnée n’était exposée avant, aucun écran n’en dépend.

## Xc-9 — Valeurs sûres côté client et restes (X1.2, X1.8, J3, D5)

- **Date** : 17 novembre 2026
- **Choisi** :
  - `eqrImageEnabled` : réglage absent = image masquée.
  - Garde de production : un build sans `EXPO_PUBLIC_API=supabase` (valeur absente ou autre) est bloqué comme `DemoInReleaseBlocked`, sauf build interne déclaré (`EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE=1`). `mock` est bloqué comme une valeur absente : c’est aussi le simulateur.
  - Déclaration orpheline `Stack.Screen name="t/[reference]"` retirée.
  - `MockAuth` aligné sur D5 : `OTP_WRONG` sans compteur ni verrouillage, comme Supabase. L’écart avec le cahier (US-01) est désormais commun aux deux implémentations.
  - `scripts/prod-readiness.sql` (lecture seule) : réglages dangereux pour une production ; points 44 à 46 de `docs/release-checklist.md`.

---

# Lot A — Application branchée sur le serveur (18 au 20 novembre 2026)

## A-1 — Révocation du TrustToken dès le paiement en mode direct (livrable 7)

- **Date** : 18 novembre 2026 (T0, T2)
- **Choisi** : la version validée de la spécification du TrustToken est celle qui révoque le jeton **dès que la demande est payée** en mode direct (`docs/sources-client.md`). `reissue_token` refuse toute demande terminée (`REQUEST_CLOSED`, 0032), y compris pour un administrateur non partie ; la réémission reste permise pendant la confirmation en mode conditionnel (fonds bloqués). Miroir du domaine : `tokenReissueClosed`.

## A-2 — Simulateur du partenaire de paiement côté serveur

- **Date** : 18 novembre 2026 (T3, 0033)
- **Choisi** : le projet de développement confirme les paiements par le **même chemin que les événements réels** : événement signé (HMAC-SHA256), vérifié par `receive_payment_webhook`, puis `apply_payment_event`. Aucun second chemin ne marque une demande payée. Tâche planifiée `diaspay-payment-simulator` (10 s), clé `dev_only` et réglages `sim_payment_*` posés seulement en `mock_mode` ; hors `mock_mode`, rien ne s’exécute (`SIMULATOR_DISABLED`). Contrôles de production : `scripts/prod-readiness.sql`, point 44 de la liste de contrôle.

## A-3 — Supabase par défaut, simulateur de l’appareil sur demande explicite

- **Date** : 19 novembre 2026 (T4)
- **Choisi** : sans `EXPO_PUBLIC_API`, l’application affiche « Configuration manquante » (`CONFIG_MISSING`) au lieu de basculer en silence sur le simulateur. Le simulateur (`MockApi`, `MockAuth`, jeu de démonstration) n’est créé qu’avec `EXPO_PUBLIC_API=mock` écrit explicitement. Son code reste dans le bundle de l’application : voir A-8.

## A-4 — Rôle tiré de l’opération, pas du profil

- **Date** : 19 novembre 2026 (T5)
- **Choisi** : les actions (Payer, QR, scan, « À faire ») dépendent de la place de l’utilisateur dans l’opération (`placeIn`, lignes de `transaction_parties` de l’utilisateur seulement : rôle et identifiant, jamais un numéro). `profiles.primary_role` ne sert plus qu’à la préférence de création. Corrige « Payer » proposé à l’initiateur sur ses propres demandes. Le rôle principal reste affiché sur l’accueil jusqu’à la refonte du profil (lot B).

## A-5 — Libellés de suivi du Dr (livrable 6)

- **Date** : 19 et 20 novembre 2026 (T6, T8b)
- **Choisi** : `trackingLabel` (domaine) calcule le libellé à partir des statuts et d’événements datés (`first_viewed_at`, `payer_documents_viewed_at`, 0034). « En retard » est un indicateur, jamais un statut ; « Remboursée partiellement » a son libellé.
- **« Programmée »** (T8b) : une échéance encore en brouillon d’une opération soumise (en revue ou active), qui attend sa soumission automatique (`activation_lead_days` avant sa date, ou après le jalon précédent), s’affiche « Programmée » / « Scheduled ». Une échéance d’une opération encore en brouillon reste « Brouillon ».
- **« Acceptée » fusionnée avec « Paiement en cours »** (à signaler au Dr) : accepter et payer sont **une seule action** (`accept_and_pay`). Le serveur ne garde une demande `ACCEPTED` qu’avec une tentative en cours ; un échec la ramène à `SUBMITTED`. « Acceptée » ne peut donc jamais s’afficher seule : le libellé existe dans le domaine (`attemptInProgress: false`) mais aucune donnée ne le produit.
- **Non calculables** : « Notification envoyée » (aucun canal externe avant le lot 6 : la demande reste « Soumise ») ; « En cours de vérification » n’est atteint qu’une fois que le payeur consulte une pièce, ce que l’écran de consultation du lot C permettra.

## A-6 — `draft_data` réservé à l’initiateur (cahier §5.3)

- **Date** : 20 novembre 2026 (T8b, 0035)
- **Constat** : `draft_data` (saisie brute de l’assistant) contient les numéros des autres parties (`counterpartyPhone`, `provider.invitedPhone`). La politique `tx_read` laisse chaque partie lire la ligne de l’opération, et les droits par défaut de Supabase donnaient toutes les colonnes : un payeur pouvait lire ces numéros par l’API, même si l’application ne demandait plus la colonne depuis T5.
- **Choisi** : droits par colonne sur `transactions` : `anon` et `authenticated` lisent toutes les colonnes **sauf** `draft_data` ; `select *` est refusé. L’initiateur relit son brouillon par `get_draft` et `get_drafts` (SECURITY DEFINER, réservées au créateur, aucun droit pour `anon`). La publication temps réel n’envoie plus `draft_data`.
- **Conséquence** : une colonne ajoutée plus tard à `transactions` n’est **pas** lisible par l’application tant qu’elle n’est pas accordée explicitement (`grant select (colonne) on transactions to anon, authenticated`). Le test `08_lota` (T8b) échoue si une colonne autre que `draft_data` n’est pas lisible.

## A-7 — Vérification de l’appareil avant paiement (cahier §5.2)

- **Date** : 20 novembre 2026 (T8b)
- **Constat** : sans biométrie disponible (pas de matériel ou rien d’enregistré), `biometric()` autorisait le paiement sans aucune vérification. C’est contraire à la validation biométrique du dossier institutionnel.
- **Choisi** (`apps/mobile/src/lib/deviceAuth.ts`) : biométrie, sinon code de l’appareil (repli du système activé, `disableDeviceFallback: false`). **Aucun verrouillage** (ni biométrie ni code) : paiement refusé, avec un message qui explique comment l’activer (iPhone : Réglages > Face ID et code ; Android : Paramètres > Sécurité > Verrouillage de l’écran). Toute erreur imprévue refuse (échec fermé). Même règle pour la confirmation d’une prestation par le prestataire (scan).
- **Navigateur** : aucune vérification possible, l’action est refusée (« Cette action se fait depuis l’application DiasPay sur votre téléphone »), sauf en développement et dans l’export web des tests de bout en bout, qui le déclare (`EXPO_PUBLIC_WEB_SKIP_DEVICE_AUTH=1`). Ce réglage n’a aucun effet sur iOS ni Android.
- **Plus tard** : le repli par code SMS, pour un appareil sans verrouillage, relève de l’authentification selon le risque (lot C).

## A-8 — Code du simulateur dans le bundle de l’application

- **Date** : 20 novembre 2026 (T9)
- **Constat** : `@diaspay/api-client` exporte depuis le même point d’entrée `SupabaseApi`, `MockApi`, `MockAuth` et le jeu de démonstration. Un build relié à Supabase ne les exécute pas (A-3), mais leur code part dans le bundle.
- **Choisi** : accepté pour le lot A, condition de publication (point 47 de `docs/release-checklist.md`). La restructuration de l’export de `@diaspay/api-client` (point d’entrée séparé pour le simulateur) est prévue au lot 6.

## B-1 — Numéro vérifié exigé quel que soit le mode de connexion (`require_phone`)

- **Date** : 21 novembre 2026 (lot B, T2 et T5)
- **Contexte** : la règle K3 du cahier dit « téléphone ou e-mail ». Le lot B ouvre la connexion par e-mail, Google et Apple, mais le numéro reste ce qui identifie une partie (invitations, prise en charge d’un payeur invité). Le resserrement attend la réponse du Dr.
- **Choisi** : réglage `app_config.require_phone` (défaut `'true'`, migration 0036). Activé, (1) l’application impose l’étape du téléphone (F1-09, F1-10) avant le profil, et (2) le serveur refuse `PHONE_REQUIRED` à un utilisateur sans numéro vérifié dans les **28 fonctions où il agit comme partie** (migration 0037) : `save_draft`, `add_document`, `submit_operation`, `create_tranches`, `generate_recurring_tranches`, `transition_tx` (chemin de l’initiateur), `transition_tranche`, `answer_info`, `revoke_token` et `reissue_token` (initiateur ; personnel exempté), `issue_presentation_token`, `revoke_presentation_tokens`, `claim_presentation_token`, `accept_plan`, `request_info`, `reject_request`, `mark_received`, `get_quote`, `accept_and_pay`, `start_payment`, `approve_release`, `confirm_service`, `confirm_by_reference`, `submit_evidence`, `open_dispute`, `respond_dispute`, `add_dispute_message`, `submit_enrolment` (et `resubmit_enrolment_document`, 0038). Consulter, retirer ses propres brouillons (`delete_draft`, `remove_document`), les fonctions du personnel (connecté par e-mail, sans numéro) et la démonstration ne sont pas gardés. `request_info`, `revoke_token` et `reissue_token` manquaient au relevé T1 : ajoutés.
- **Désactivation** : `update app_config set value = 'false' where key = 'require_phone'` retire l’étape et la garde sans toucher au code (décision écrite, `docs/release-checklist.md` point 50).
- **Numéro ajouté après coup** : `handle_user_phone_change` recopie le numéro vérifié et rattache désormais les invitations et les fiches de prestataire en attente (avant : seulement à l’inscription). Un numéro déjà porté par un autre compte est refusé (`PHONE_UNAVAILABLE`, sans rien révéler de ce compte).

## B-2 — Google sans nonce pour le pilote (risque connu)

- **Date** : 21 novembre 2026 (réponse de Jean-Baptiste à T1)
- **Constat** : la version gratuite de `@react-native-google-signin/google-signin` (API « Original ») ne transmet pas de nonce à Google ; Supabase vérifie le nonce par défaut.
- **Choisi** : « Skip nonce check » pour Google (`supabase/config.toml`, `[auth.external.google]`). La protection repose sur la vérification de l’audience (identifiants client du projet) et la courte durée du jeton. Apple garde le nonce (empreinte SHA-256 transmise à Apple, nonce brut à Supabase).
- **À réexaminer avant l’ouverture au public** (`docs/release-checklist.md` point 52) : version « Universal » (payante), nonce transmis, vérification réactivée.

## B-3 — Un code, jamais un lien, pour toute l’authentification

- **Date** : 21 novembre 2026 (lot B, T2, T3, T7)
- **Choisi** : confirmation de l’adresse, réinitialisation, changement d’adresse, invitation : code à 6 chiffres (`{{ .Token }}`), modèles bilingues versionnés dans `supabase/templates/` avec « DiasPay n’envoie jamais de lien », contrôlés par `packages/api-client/test/lotb.config.test.ts`. Même réponse que l’adresse ait un compte ou non (inscription, connexion ratée, mot de passe oublié). La réinitialisation du mot de passe **du personnel** (bureau de contrôle) passait par un lien (`/auth/confirm`) : elle se fait désormais par code sur `/mot-de-passe-oublie` ; les routes `/auth/confirm` et `/nouveau-mot-de-passe` sont retirées.
- **Configuration** : versionnée dans `supabase/config.toml` et appliquée par `supabase config push` (Jean-Baptiste) ; jamais à la main. Voir `docs/supabase-setup.md` §12 pour ce que l’envoi écrase.

## B-4 — Niveau N2 en revue interne

- **Date** : 21 novembre 2026 (lot B, T7)
- **Constat** : depuis le lot X v2, N2 passait par la vérification automatique (KYC). La consigne du lot B veut qu’un validateur non partie accorde N2, demande une pièce ou refuse, depuis le bureau de contrôle (W-03).
- **Choisi** : N2 suit la voie `MANUAL` (comme N3) ; N1 reste en vérification automatique. Pièces N2 : extrait RCCM, attestation NIU (nouveau type `NIU_CERTIFICATE`), justificatif d’activité ; informations : raison sociale, type (`COMMERCE`, `SERVICE_PROVIDER`), RCCM, NIU (forme prudente, aucun format officiel fourni : paramètre ouvert 12). Prérequis inchangé : N1 du représentant.

## B-5 — Consentement versionné, un seul objet

- **Date** : 21 novembre 2026 (lot B, T6 ; exigence 5.3 du cahier, critère V-03)
- **Choisi** : `consent_texts` publie le texte exact par objet, version et langue (immuable) ; `consents` enregistre l’objet, la version, la langue, la date et le dossier. La maquette F2-04 n’a qu’une case, qui couvre DiasPay **et** son partenaire de vérification : un seul objet, `IDENTITY_VERIFICATION`, version `identite-2026-11-21`. Il est exigé pour N1 et N2 (`CONSENT_REQUIRED`). Une nouvelle rédaction est une nouvelle version ; le texte doit être validé par le conseil juridique (paramètre ouvert 10).

## B-6 — Pièce à reprendre, pièces acceptées conservées

- **Date** : 21 novembre 2026 (lot B, T6 ; critère V-05)
- **Choisi** : statut par pièce (`SUBMITTED`, `ACCEPTED`, `RESUBMIT`, `REJECTED`, `SUPERSEDED`) avec motif ; statut de dossier `RESUBMIT_REQUESTED`. Le KYC (`apply_kyc_result`, résultat `RESUBMIT` avec la pièce désignée) ou le relecteur (`request_enrolment_document`) demande **une** pièce ; les autres passent `ACCEPTED` et sont conservées ; `resubmit_enrolment_document` remplace la seule pièce demandée. KYC simulé (`kyc_simulated_result`, mock_mode seulement) : `APPROVED`, `REJECTED`, `REVIEW`, `RESUBMIT_BACK` (verso, ou page avec photo, à reprendre ; accepté après la reprise). Empreinte SHA-256 désormais obligatoire pour une pièce d’identité ; métadonnées de localisation retirées par l’application (réencodage), ce que le serveur ne peut pas vérifier.

## B-7 — Un utilisateur N0 voit B1 au lieu d’une erreur

- **Date** : 21 novembre 2026 (lot B, T6 et T8 ; critère V-01)
- **Choisi** : sur l’accueil, « Nouveau besoin » mène à B1 pour un utilisateur N0 (ce que N1 permet, comment l’obtenir), et une bannière mène à la vérification. Le serveur accepte toujours qu’un payeur N0 crée son propre besoin (X4) ; c’est l’application qui oriente d’abord vers la vérification, comme l’indiquent « Compte prêt » et les niveaux. Le simulateur de l’appareil part de N0 ; seule une démonstration explicite (`EXPO_PUBLIC_DEMO=1`) donne d’emblée N2.

## B-8 — Rattachement des identités Google, Apple et e-mail

- **Date** : 21 novembre 2026 (lot B, T4)
- **Choisi** : le comportement de Supabase (rattachement automatique d’une identité dont l’adresse est **vérifiée** et identique à celle d’un compte existant) ; `enable_manual_linking` reste désactivé. Conflit (adresse inscrite mais jamais confirmée, identité déjà liée ailleurs) : `ACCOUNT_CONFLICT`, message explicite. Le simulateur reproduit ce comportement ; **à vérifier avec les identifiants réels du client** (aucun essai possible sans projet Google Cloud ni compte Apple Developer).

## C-1 — Une seule lecture pour l’espace de vérification du payeur

- **Date** : 21 novembre 2026 (lot C, T2 ; critères P-01, D-05, T-02)
- **Choisi** : `payer_request_view(p_tranche)` (0041) renvoie tout ce que l’espace affiche : nom et niveau vérifiés de l’initiateur et sa place, montant, objet, bénéficiaire, établissement payé (niveau seulement s’il est rattaché à un compte, sinon le badge « vérifié »), TrustToken et son état, pièces (consultée par moi, nombre de réutilisations ailleurs), échéancier, chronologie, éléments du libellé de suivi. Réservée au payeur ; un étranger reçoit `TRANCHE_NOT_FOUND` comme pour une demande inexistante ; aucun numéro de téléphone. La ville de l’initiateur n’est enregistrée nulle part : elle n’est pas affichée (écart avec la maquette).

## C-2 — Chronologie en liste blanche, acteur toujours un rôle ; `audit_log` réservé au personnel

- **Date** : 21 novembre 2026 (lot C, T2 ; revue de T8 : `TOKEN_ISSUED`, 0048)
- **Choisi** : `request_timeline(p_tx)` et la lecture du payeur ne montrent que 22 événements (`_timeline_events`, miroir `TIMELINE_EVENTS` de `@diaspay/domain`), dont `TOKEN_ISSUED` (« TrustToken généré », spécification du TrustToken, cahier §3.C) ; l’acteur est `YOU`, `PAYER`, `REQUESTER`, `PROVIDER`, `STAFF` ou `SYSTEM`, jamais un identifiant ni un nom ; aucun texte libre. La lecture directe de `audit_log` est retirée aux parties (elle exposait identifiants et contenus) ; le personnel la garde (bureau de contrôle, reçu vérifié par des fonctions du serveur). Le simulateur garde son journal complet pour ses propres tests (`journal()`).

## C-3 — PDF ouvert dans le lecteur du téléphone

- **Date** : 21 novembre 2026 (lot C, T3, décision 4 ; écart avec F5-03)
- **Choisi** : une image s’affiche dans l’application ; un PDF est copié dans le cache de l’application puis proposé au système (« Ouvrir avec… »), sans paquet supplémentaire. L’adresse signée (une minute) n’est jamais confiée au navigateur. La consultation est journalisée par `get_document_access` avant l’ouverture.

## C-4 — Refus à motif stable

- **Date** : 21 novembre 2026 (lot C, T4, décision 5 ; critère P-09)
- **Choisi** : `reject_request(p_tranche, p_reason_code, p_note)` (0042) : `NOT_RECOGNISED`, `AMOUNT_MISMATCH`, `INSUFFICIENT_DOCUMENTS` ou `OTHER`, précision facultative (3 à 2 000 caractères si présente) ; le code est rangé dans `request_messages.reason_code` et journalisé. L’ancienne signature (texte libre) reste dans la base mais n’est plus exécutable par `authenticated` (0048). L’initiateur voit la question ou le motif du payeur dans le détail de l’opération et répond à la question.

## C-5 — Frais « à fixer », jamais 0

- **Date** : 21 novembre 2026 (lot C, T5, décision 1 ; critère P-03)
- **Choisi** : sans barème `fee_schedule`, ou pour un poste absent du barème, le frais vaut `null` et s’affiche « À fixer » ; le total débité est `null` dès qu’un frais manque. Hors `mock_mode`, `accept_and_pay` refuse (`FEES_NOT_CONFIGURED`) : aucun total inventé. En développement, le paiement reste possible : le devis porte `devOnlyTotalMinor` (débit sans frais), affiché comme valeur de test, et la tentative enregistre 0 de frais.

## C-6 — Moyens de paiement déclarés par le serveur, devise du payeur selon son pays

- **Date** : 21 novembre 2026 (lot C, T5, décisions 2 et 3)
- **Choisi** : `app_config.payment_methods` par devise débitée (0043) ; absent ou vide : aucun moyen, `PAYMENT_METHOD_UNAVAILABLE`. Liste `dev_only` posée en `mock_mode` (carte, compte à l’étranger, mobile money) ; `SIMULATED` n’est accepté qu’en développement. L’écran n’a aucune liste en dur. La devise débitée est déduite du pays du profil (`payerCurrency`, table de `@diaspay/domain` : zone euro, CEMAC, États-Unis) ; pays inconnu ou sans cotation : devise de la demande, sans montant indicatif.

## C-7 — Refus avant paiement : une raison par cas

- **Date** : 21 novembre 2026 (lot C, T6 ; critère P-05)
- **Choisi** : `OPERATION_SUSPENDED` pour une opération suspendue (au lieu de `TX_NOT_ACTIVE`) ; `NOT_PAYABLE` porte le statut de la demande (`detail.status`) ; `TOKEN_REVOKED` porte le motif de révocation connu du serveur (`detail.reason`), affiché après un message neutre (« sa référence n’est plus valide »). `LIMIT_EXCEEDED` ne montre jamais de chiffre. Migrations 0044 et 0045 (correctif : le détail est passé à `_err` en texte).

## C-8 — Suivi du paiement tiré de la chronologie

- **Date** : 21 novembre 2026 (lot C, T6 ; critères P-06 à P-08, P-11)
- **Choisi** : l’écran « Paiement » lit la même lecture du payeur, rafraîchie par le temps réel : `ACCEPTED` = en cours ; `PAID` = « Demande payée » (ou « Échéance payée ») avec le logo ; `SUBMITTED` après un `PAYMENT_FAILED` = échec, « Réessayer » avec un nouveau devis. Une clé d’idempotence par écran de paiement ; double appui : une seule tentative. Le reçu montre « Demandé par » à partir du nom vérifié lu par le payeur (ou du profil de l’initiateur), sans migration.

## C-9 — Authentification renforcée selon le risque, inactive sans seuil

- **Date** : 21 novembre 2026 (lot C, T7, décision 7 ; exigence 5.2 du cahier)
- **Choisi** : `step_up_threshold` par devise de la demande, **absent par défaut** ; au-delà du seuil, `accept_and_pay` exige une entrée `otp` de la revendication `amr` du jeton, plus récente que `step_up_window_seconds` (300 s, `dev_only`), sinon `STEP_UP_REQUIRED` ; l’application envoie le code SMS au numéro du compte, le fait vérifier (nouvelle session, même compte) et reprend le paiement avec la même clé. Seuil sans fenêtre : `NOT_CONFIGURED`. Correctif 0047 : sans seuil, la fenêtre n’est jamais lue (un projet de production sans fenêtre ne refuse rien).
- **Risque connu** : la méthode `otp` ne distingue pas un code SMS d’un code reçu par e-mail. L’application ne propose pas la connexion par code e-mail, mais l’API la permet. À réexaminer dès qu’un seuil sera fixé (liste de contrôle, point 64).

## C-10 — Teinte d’erreur pour les actions destructrices

- **Date** : 21 novembre 2026 (lot C, T3)
- **Choisi** : les boutons « danger » et « destructif » prennent la teinte d’erreur `#9B1C1C` ; le rouge du drapeau `#CE1126` reste réservé au logo (identité visuelle). Le changement touche aussi les écrans existants qui utilisaient ces boutons.

## D-1 — Une lecture unique pour le demandeur, groupes du tableau de bord

- **Date** : 22 novembre 2026 (lot D, T2 et T3 ; critères S-01, S-02, S-07, T-02)
- **Choisi** : `requester_requests()` (0049) renvoie, pour chaque opération dont l’utilisateur est l’**initiateur**, le payeur par son nom affiché (« invité » tant que son numéro n’a pas de compte, jamais le numéro), l’établissement, les pièces, la question en cours, le dernier refus, le motif d’un rejet du bureau, les échéances, la chronologie (liste blanche du lot C), « En retard » et le groupe. Groupes (décision 3) : **À traiter** = question en cours ou échéance en retard ; **Terminées** = opération close ou annulée, y compris rejetée par la revue du bureau (motif visible) ; **En cours** = le reste. Règle pure miroir : `dashboardGroup` (`@diaspay/domain`). Le tableau de bord P4 est la vue « Envoyées » de l’onglet Transactions.

## D-2 — Pièce jointe à une réponse : une seule voie, et une règle de stockage resserrée

- **Date** : 22 novembre 2026 (lot D, T4, décision 1 ; critère S-03)
- **Choisi** : `add_info_document` (0050) est la seule voie pour ajouter une pièce à une demande soumise : initiateur seul, pendant « Informations demandées » seulement (`DOCUMENT_LOCKED` sinon), empreinte SHA-256 obligatoire, JPEG, PNG ou PDF de 10 Mo au plus, 3 pièces au plus par question, chemin `<opération>/INFO_ANSWER/…`. La pièce est **nouvelle** (type `INFO_ANSWER`, rattachée à la demande) : les pièces existantes ne changent pas. Ajout journalisé (`DOCUMENT_ADDED`, dans la liste blanche de la chronologie) ; réutilisation ailleurs signalée par un nombre, sans blocage (D-05).
- **Règles d’insertion directe** : `docs_insert_info` (table `documents`) est **supprimée**. Côté stockage, `dossiers_insert_info` est supprimée mais **remplacée** par `dossiers_insert_info_answer`, plus stricte (initiateur de l’opération, question en cours, sous-dossier `INFO_ANSWER`). La suppression pure, demandée en T1, rendait l’envoi impossible : Supabase ne signe une adresse d’envoi que si une règle d’insertion du stockage l’autorise. Le fichier déposé n’a aucune existence pour DiasPay tant que `add_info_document` ne l’a pas enregistré (empreinte, journal, contrôles). Validé à la revue de T8. Correctif 0052 : le service de stockage crée l’objet par `INSERT … RETURNING`, ce qui exige aussi une règle de lecture ; `dossiers_read_info_answer` reprend exactement les conditions de la règle d’insertion (initiateur, question en cours, `INFO_ANSWER`). Après la réponse, ce fichier ne se lit plus que par `get_document_access` (consultation journalisée). Côté client, l’état de la demande est contrôlé avant l’envoi ; un refus du stockage n’est traduit en `DOCUMENT_LOCKED` que si l’état relu le confirme.

## D-3 — Annulation : la demande entière, ou les échéances restantes ; jamais pendant un paiement

- **Date** : 22 novembre 2026 (lot D, T5, décision 2 ; critère S-04)
- **Choisi** : option (b). Avant tout paiement, « Annuler la demande » (fiche de suivi) ; après un premier paiement, « Annuler les échéances restantes », depuis l’échéancier seulement : les échéances non payées sont annulées, les payées restent, l’opération est close ; jamais une seule échéance d’un plan (RG-01 et principe accepté par le payeur, P-10, intacts). `transition_tx` refuse désormais l’annulation pendant un paiement (`PAYMENT_IN_PROGRESS`), au lieu d’un retour sans effet (0051). Références révoquées par le déclencheur de 0028. `REQUEST_CANCELLED` rejoint la liste blanche (« Demande annulée par … »).

## D-4 — Échéancier consolidé calculé, sans migration

- **Date** : 22 novembre 2026 (lot D, T6 ; critère S-05)
- **Choisi** : `planSummary` (`@diaspay/domain`) : payé = échéances payées nettes des remboursements, remboursé à part, restant = échéances encore dues (soumises, programmées, en paiement) ; les annulées, refusées ou échues ne sont plus dues.

## D-5 — Demande d’un prestataire : l’écran suit le niveau, le serveur décide

- **Date** : 22 novembre 2026 (lot D, T7 ; critère S-06)
- **Choisi** : aucune migration (X3 suffisait). Un profil « Prestataire » a son accueil (F7-01, décomptes réels : en attente de décision, payées ce mois) ; « Nouvelle demande de paiement » ouvre F7-02 en N2 ou N3, sinon les niveaux ; le serveur refuse sous N2 (`ENROLMENT_REQUIRED`). Le profil ne choisit que l’écran d’accueil : chaque action dépend de la place dans l’opération (S-07). Pas de date d’échéance (demande payable tout de suite), franc CFA comme la maquette ; choix du type de besoin ajouté quand plusieurs sont ouverts.

## D-6 — Six filtres dans l’onglet Transactions, provisoirement

- **Date** : 22 novembre 2026 (lot D, T3 ; écart avec la maquette « Transactions », accepté à la revue de T8)
- **Choisi** : l’onglet garde ses six filtres (Toutes, À payer, Envoyées, En cours, À valider, Clôturées) au lieu des trois de la maquette : « En cours » et « À valider » servent au retour après l’envoi d’un dossier (`need-done`). **À ramener aux trois filtres de la maquette lors de la finition avant le pilote** (liste de contrôle, point 70), en déplaçant ce retour vers « Envoyées ».
- **Remplacée** par FIN-1 (finition, 30 novembre 2026).

## D-7 — Accueil F3-01

- **Date** : 22 novembre 2026 (lot D, T3)
- **Choisi** : « À payer par vous » (prochaine demande dont l’utilisateur est le payeur, avec « Demandée par … »), « Vos demandes envoyées » (trois au plus), « + Nouvelle demande » ; l’encadré « Fonds bloqués » et les compteurs du lot 1 sont retirés (absents de F3-01) ; le bouton « Scanner » relève du lot E et n’est pas affiché. Le texte « Nouveau besoin » devient « Nouvelle demande ».

## E-1 — Vente d’un commerçant : module RETAIL et `create_sale`

- **Date** : 22 novembre 2026 (lot E, T2, décision 1 ; critère M-01)
- **Choisi** : une vente est une opération du module `RETAIL` (« Achat en magasin », 0053) : règlement direct, une seule demande, aucun bénéficiaire, aucune pièce, aucune revue du bureau. Le module est **fermé** (`enabled = false`) : l’assistant « Nouvelle demande » ne peut pas le soumettre (`submit_operation` répond `VERTICAL_UNAVAILABLE`), et le client l’écarte de la liste des types de besoin (`withoutSaleModule`, `@diaspay/domain`). Une vente ne naît que par `create_sale(montant, détail, numéro du client facultatif)` : montant en francs CFA, détail de 3 à 200 caractères, client désigné jamais soi-même (`SELF_PAYER`). Elle est soumise aussitôt (opération active, demande soumise, TrustToken) avec son **premier QR de présentation**, émis par `issue_presentation_token` (empreinte seule, usage unique). Le renouvellement passe par la même fonction, qui révoque l’ancien QR. L’écran F9-01 n’a pas de champ « client désigné », comme la maquette ; le serveur et l’API l’acceptent.

## E-2 — Commerçant : tout compte N2 au moins, sans rôle distinct

- **Date** : 22 novembre 2026 (lot E, T2 et T3, décision 2 ; K8)
- **Choisi** : vendre exige le niveau N2 ou N3 (`ENROLMENT_REQUIRED` en dessous, contrôlé par le serveur) ; aucun rôle « commerçant » n’est ajouté. « Nouvelle vente » est sur l’accueil du profil « Prestataire » (F7-01), au-dessus de « Nouvelle demande de paiement » ; sous N2, le bouton mène aux niveaux. Comme au lot D, le profil ne choisit que l’écran d’accueil : un compte N2 au profil « Demandeur » n’a pas ce bouton (le bout en bout met donc le compte 12 en « Prestataire » le temps des étapes du commerçant).

## E-3 — QR de présentation : `DPP1:<référence>`

- **Date** : 22 novembre 2026 (lot E, T2, décision 3 ; critère M-06)
- **Choisi** : le QR porte `DPP1:` suivi de la référence opaque de 32 caractères hexadécimaux, sans montant, nom ni lien (`encodePresentation`, `decodePresentation`). Le serveur n’en garde que l’empreinte ; l’application la garde en mémoire seulement (ni dans l’adresse, ni sur le disque). Durée de vie : `presentation_token_ttl_seconds` (paramètre ouvert 2) ; l’écran F9-02 affiche un compte à rebours et demande un nouveau QR à l’expiration.

## E-4 — Refus du client : motif `OTHER`, « Refaire la vente »

- **Date** : 22 novembre 2026 (lot E, T4 et T7, décision 4 ; critère M-05)
- **Choisi** : « Refuser » sur F9-03 appelle `reject_request` avec le motif `OTHER`, sans précision. Le client garde l’écran avec la confirmation « Vente refusée. Le commerçant en est informé. » jusqu’à « Retour à l’accueil » (au lieu d’un message de 2,2 s pendant le retour à l’accueil, trop bref pour être lu : correction de T7). Le commerçant voit « Refusée par le client » et « Refaire la vente », qui rouvre F9-01 avec le même montant et le même détail.

## E-5 — Onglet Scanner réservé au prestataire ; lecteur du client distinct, sans saisie

- **Date** : 22 novembre 2026 (lot E, T3 et T4, décision 5 ; critères M-02, M-06)
- **Choisi** : l’onglet Scanner (confirmation eQR `DPQ1`, lot 2) n’apparaît que pour un profil « Prestataire ». Le client lit un QR de présentation depuis « Scanner » sur l’accueil (F9-02b, écran `store/scan`). Seul un QR `DPP1` est envoyé au serveur (`claimPresentation`) ; tout autre QR (lien, eQR, référence nue) donne un message neutre sans aucun appel. Aucune saisie manuelle. Anti-rebond de 2 s, pour qu’un même QR refusé ne soit pas renvoyé en boucle (chaque échec compte dans la limite horaire, `TOO_MANY_ATTEMPTS`). Après une prise en charge valide, F9-03 lit le nom du commerçant, son identité vérifiée, le montant et le détail dans l’espace de vérification du payeur (lot C), jamais dans le QR ; « Payer » ouvre le parcours de paiement du lot C.

## E-6 — « Le client a scanné » : relecture toutes les 5 s

- **Date** : 22 novembre 2026 (lot E, T6)
- **Choisi** : la prise en charge n’écrit que dans les parties de l’opération (`transaction_parties`), table que le temps réel ne suit pas. Tant que la vente attend (QR affiché ou client en train de décider), l’écran du commerçant relit sa lecture toutes les 5 s, en plus du temps réel (qui suffit pour « Vente payée » et « Refusée par le client », portées par la demande). L’état « Le client a scanné le QR » n’est pas dans la maquette : il remplace le QR dès que le client l’a pris en charge.

## E-7 — QR d’une vente refusée : `TX_NOT_ACTIVE`

- **Date** : 22 novembre 2026 (lot E, T7)
- **Choisi** : refuser la seule demande d’une vente ferme l’opération. `issue_presentation_token` contrôle l’opération avant la demande (`_request_tranche`) : une vente refusée (ou payée) répond `TX_NOT_ACTIVE`, pas `NOT_PAYABLE`. Le simulateur suit le même ordre (opération, initiateur, demande) ; suite de contrat et `12_lote.sql` attendent ce code. L’écran du commerçant reste « Refusée par le client » même quand l’opération est fermée.

## E-8 — Injection d’un QR lu pour les tests de bout en bout

- **Date** : 22 novembre 2026 (lot E, T6, décision 6)
- **Choisi** : `EXPO_PUBLIC_E2E_SCAN` installe `globalThis.__diaspayE2EScan` sur le lecteur du client, pour les tests dans un navigateur (sans caméra) ; aucun champ à l’écran. La variable est remplacée à la compilation : sans elle, la fonction est absente du code livré (vérifié par le bout en bout sur l’export de production). La garde de publication bloque un build de production qui la contient (`e2eScanReleaseViolation`), sauf build interne déclaré (`EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE=1`, export des tests). Dans le bout en bout, la référence lue est obtenue par l’API du commerçant (le QR affiché n’est pas lu par une caméra).

## F-1 — W-01 « En partie » : sollicitation par le demandeur reportée

- **Date** : 22 novembre 2026 (lot F, T1, décision G ; critère W-01)
- **Choisi** : seul le payeur désigne un témoin. La sollicitation par le demandeur, « parmi les personnes approuvées par le payeur » (matrice des rôles), est **reportée** : la réponse écrite K1-K14 la dit « spécification à compléter », et aucune maquette ne prévoit la liste des personnes approuvées ni son écran de gestion. W-01 est donc **en partie** construit : désignation par le payeur en place, sollicitation par le demandeur à spécifier par le client. `designate_witness` répond `PAYER_ONLY` au demandeur.

## F-2 — Désignation par le payeur : numéro, ce qu’il doit confirmer, « attendre sa déclaration »

- **Date** : 22 novembre 2026 (lot F, T2 et T3 ; critères W-01, W-06 ; F10-01)
- **Choisi** : `designate_witness(demande, numéro, ce qu’il doit confirmer, bloquant)`, par un payeur de l’opération, tant que la demande attend sa décision (soumise ou informations demandées, opération active, aucun litige). Numéro valide (`PHONE_INVALID`) ; « Ce qu’il doit confirmer » obligatoire, 3 à 2000 caractères (`REASON_REQUIRED`, comme une question du payeur). Le demandeur ou l’initiateur, un payeur et le prestataire de l’opération ne peuvent pas être témoins (`WITNESS_NOT_ALLOWED`) ; une même personne une seule fois par demande (`WITNESS_DUPLICATE`, sauf après un refus) ; **plusieurs témoins** possibles par demande. Un numéro sans compte est invité et rattaché à l’inscription de ce numéro (`_attach_phone`, comme le payeur invité), avec la notification de l’invitation. La case « Attendre sa déclaration avant de pouvoir payer » est cochée par défaut (maquette F10-01). L’invitation n’est visible que dans l’application (alerte « Invitation à témoigner », sans aucune donnée de la demande) ; aucun SMS ni lien.

## F-3 — Ce que lit le témoin : sa demande, et les pièces non sensibles après acceptation

- **Date** : 22 novembre 2026 (lot F, décision A ; critère W-07 ; F10-02)
- **Choisi** : `witness_request_view` montre au seul témoin désigné le payeur qui l’invite (nom, identité vérifiée), le type de besoin, le montant, ce qu’il doit confirmer, le nom du demandeur et de l’établissement (utiles pour déclarer un lien : deux lignes ajoutées à la maquette F10-02). Jamais de numéro, de TrustToken, de message, de chronologie ni d’autre témoin. **Après acceptation seulement**, il voit les pièces **non sensibles** de la demande, jamais celles du module Santé ; chaque ouverture passe par `get_document_access` et est journalisée (`DOCUMENT_VIEWED`, rôle `WITNESS`). Le payeur voit cette consultation dans sa chronologie (acteur « le témoin »). Le témoin n’est jamais partie de l’opération (aucun rôle ajouté à `transaction_parties`).

## F-4 — Lien d’intérêt : deux cases exclusives, précision facultative, mise en évidence chez le payeur

- **Date** : 22 novembre 2026 (lot F, décision B ; critère W-03)
- **Choisi** : sur l’invitation, « Je n’ai aucun lien d’intérêt avec le demandeur ni avec l’établissement » **ou** « J’ai un lien avec le demandeur ou avec l’établissement », avec une précision facultative (2000 caractères au plus). La maquette F10-02 n’avait que la première case ; le prototype P6 fait foi sur F10-02. Aucune case cochée : `VALIDATION` ; « aucun lien » avec une précision : `VALIDATION`. Chez le payeur, le lien déclaré est un encadré jaune en tête de la carte du témoin (« Lien déclaré : … ») ; l’absence de lien est écrite en clair.

## F-5 — Témoin sans réponse : retirer ou ne plus attendre ; refus : en désigner un autre

- **Date** : 22 novembre 2026 (lot F, décision C ; critère W-06)
- **Choisi** : tant qu’aucune déclaration n’est arrivée (invité ou accepté), le payeur peut « Ne plus attendre » (`update_witness … STOP_WAITING`, événement `WITNESS_WAIVED`) ou « Retirer le témoin » (`REMOVE`, `WITNESS_REMOVED`) ; ensuite, `WITNESS_CLOSED`. Un témoin retiré disparaît de la carte et ne lit plus l’invitation (`WITNESS_NOT_FOUND`). Après un refus du témoin, la carte propose « Désigner un autre témoin » (variante du parcours 10). **Aucun délai de réponse** n’est fourni : paramètre ouvert 18, sans valeur ; aucune expiration automatique de l’invitation.

## F-6 — Consentement du témoin : `WITNESS_DECLARATION`, version `temoin-2026-11-22`

- **Date** : 22 novembre 2026 (lot F, décision D ; critères W-02, W-05)
- **Choisi** : nouvel objet de consentement `WITNESS_DECLARATION`, version `temoin-2026-11-22`, en français et en anglais (`consent_texts`, 0054), repris des phrases de la maquette : « Je comprends que ma déclaration n’est pas une certification officielle. Elle est conservée par DiasPay et transmise au payeur qui m’a désigné. » L’application affiche ce texte exact (`WITNESS_CONSENT_TEXT`, vérifié contre la migration par un test unitaire). L’acceptation enregistre le consentement (objet, version, langue, date) dans `consents`, rattaché au témoin. Case non cochée ou version inconnue : `CONSENT_REQUIRED`. **Texte à valider par le conseil juridique** : paramètre ouvert 19 (une nouvelle version se publie, l’ancienne ne change pas).

## F-7 — Identité vérifiée exigée dès l’acceptation

- **Date** : 22 novembre 2026 (lot F, décision E ; critère W-02)
- **Choisi** : accepter exige le niveau N1 au moins (`ENROLMENT_REQUIRED`, détail `required: N1`). Sous N1, l’invitation remplace les cases par « Pour être témoin, votre identité doit être vérifiée » et le bouton « Vérifier mon identité » (écran des niveaux). Refuser ne demande aucun niveau.

## F-8 — Seul le payeur lit la déclaration ; le demandeur voit les événements

- **Date** : 22 novembre 2026 (lot F, décision F)
- **Choisi** : la déclaration (nature, texte, lien, pièces) n’est renvoyée que par `payer_request_view` (`witnesses`). Le demandeur voit dans sa chronologie les événements sans contenu : témoin invité, a accepté, a décliné, a déclaré, retiré, plus attendu (liste blanche de la chronologie, 0054). L’ajout des pièces du témoin (`WITNESS_DOCUMENT_ADDED`) est journalisé hors chronologie. Les pièces du témoin sont écartées de la lecture du demandeur (`requester_requests`), de la liste des pièces de la demande, et de la lecture directe (`docs_read` : payeurs et personnel seulement). Le payeur lit chaque témoin sur sa carte, avec la mention « Déclaration d’un témoin, pas une certification officielle. »

## F-9 — Déclaration immuable ; toute déclaration lève l’attente

- **Date** : 22 novembre 2026 (lot F, T2 ; critères W-04, W-06)
- **Choisi** : une seule déclaration, après acceptation, tant que la demande l’attend : « Je confirme » (`CONFIRMED`), « Je confirme en partie » (`PARTIAL`), « Je signale une anomalie » (`ANOMALY`), « Je ne peux pas confirmer » (`REFUSED`) ; texte obligatoire de 3 à 2000 caractères ; 3 pièces au plus (valeur reprise de la réponse à une question, lot D), JPEG, PNG ou PDF de 10 Mo au plus, **empreinte SHA-256 obligatoire** (`HASH_REQUIRED`), sous `<opération>/WITNESS/<témoin>/`. Un déclencheur rend la déclaration et le témoin immuables, même pour le serveur (`WITNESS_CLOSED`) ; les pièces du témoin ne se modifient ni ne se suppriment jamais (`DOCUMENT_LOCKED`), sauf l’effacement de démonstration. Une déclaration, **quelle qu’en soit la nature** (y compris une anomalie), lève l’attente du paiement, comme un refus de l’invitation ; le payeur décide ensuite. `accept_and_pay` contrôle `WITNESS_PENDING` après l’état du jeton et avant le devis (`start_payment` y passe) ; dans l’application, « Accepter et payer » est inactif avec « Le paiement attend la déclaration de votre témoin ».

## F-10 — Empreinte obligatoire pour toutes les pièces : pas dans ce lot

- **Date** : 22 novembre 2026 (lot F, T2 et T7)
- **Choisi** : `require_content_hash = true` a été essayé sur une base locale : les suites 00 à 08 s’arrêtent (leurs jeux d’essai joignent des pièces sans empreinte ; la suite 04 vérifie que le réglage vaut `false` par défaut), et `supabase/seed-evidence.sql` insère deux pièces sans empreinte. Les applications et la suite de contrat envoient toujours l’empreinte. Le réglage reste `false` sur le projet de développement ; il sera posé en production après la mise à jour de ces jeux d’essai, pendant la finition, dans un commit dédié (liste de contrôle, point 76). Les pièces du témoin exigent l’empreinte quel que soit le réglage.
- **Remplacée** par FIN-3 (finition, 30 novembre 2026).

## FIN-1 — Onglet Transactions : trois filtres, lignes F3-02, retour vers « Envoyées »

- **Date** : 30 novembre 2026 (finition, T2 ; réponses Q1 et Q2 ; liste de contrôle, point 70)
- **Choisi** : trois filtres seulement, Toutes, À payer, Envoyées (maquette F3-02) ; « En cours », « À valider » et « Clôturées » sont retirés, et un ancien lien qui les nomme ouvre « Toutes ». « Envoyées » affiche le tableau de bord du demandeur (D-1). Après l’envoi d’un dossier, « Voir mes transactions » (ou le retour automatique) mène à « Envoyées », sur le groupe du dossier (À traiter, En cours ou Terminées), avec la ligne du dossier mise en évidence ; si le dossier n’est pas encore dans la liste, le groupe ne change pas. Chaque ligne suit F3-02 : titre « Scolarité, échéance 1 sur 3 » (ou « Loyer, objet » pour une demande unique), « À payer par vous » ou « Envoyée à … », pastille de suivi, « En retard » à part, montant de l’échéance à droite.
- **Écart accepté pour le pilote** (revue de T7) : **une ligne par opération**, qui montre son échéance en cours (même règle que le tableau « Envoyées », `featuredTrancheIndex` : une question en cours d’abord, puis une échéance en retard, puis une demande à payer, puis la prochaine programmée). La maquette liste chaque échéance sur sa propre ligne.
- **Mise en œuvre** : `apps/mobile/src/features/tx/row.ts`, `apps/mobile/src/app/(tabs)/transactions.tsx`, `focusGroup` (`features/requests/model.ts`).

## FIN-2 — Réponse d’un témoin signalée en haut de l’espace de vérification

- **Date** : 30 novembre 2026 (finition, T3 ; réponse Q3 ; liste de contrôle, point 77)
- **Choisi** : un bandeau sous la barre du haut, visible sans défiler, quand un témoin **a déclaré** (toute nature) **ou a décliné** l’invitation ; jamais pour une invitation en attente ni pour une simple acceptation, jamais pour un témoin retiré. Il donne la nature de la réponse et, s’il y a lieu, le lien déclaré ; un appui fait défiler jusqu’à la carte du témoin. Ton d’alerte pour une anomalie, « ne peut pas confirmer » ou un lien déclaré ; vert si tout confirme ; neutre sinon. Aucune donnée nouvelle : la lecture du payeur (`payer_request_view`, `witnesses`) suffit.
- **Mise en œuvre** : `apps/mobile/src/features/witness/model.ts` (`witnessNotices`, `noticeTone`), `WitnessNotice.tsx`.

## FIN-3 — Empreinte obligatoire pour toutes les pièces

- **Date** : 30 novembre 2026 (finition, T4 ; liste de contrôle, point 76)
- **Choisi** : migration `0055` : `require_content_hash = true`. Les jeux d’essai des suites 00 à 08 et `supabase/seed-evidence.sql` joignent désormais une empreinte ; la suite 04 vérifie la nouvelle valeur par défaut et désactive le réglage le temps du cas « pièce sans empreinte acceptée » (transaction annulée). `scripts/prod-readiness.sql` signale toute valeur autre que `true`. Les pièces envoyées par les tests ont un contenu unique (quelques octets aléatoires ajoutés), sauf les tests de réutilisation, pour ne pas remplir la file des signalements (FIN-4).

## FIN-4 — Bureau « Signalements » : deux sources, décisions motivées et journalisées

- **Date** : 30 novembre 2026 (finition, T5 ; réponse Q4 ; maquette W-06 « Bureau signalements »)
- **Choisi** : migration `0056`. La file (`signal_queue()`) réunit deux sources, sans nouvelle détection :
  - **compte** : activité suspecte d’un compte (`security_events`, `SUSPICIOUS_ACTIVITY`, limite de résolution des références), désigné par les 8 premiers caractères de son identifiant ;
  - **pièce** : une pièce d’une opération en cours a la même empreinte qu’une pièce plus ancienne d’une autre opération, venue d’un autre initiateur (pièces des témoins exclues).
- **Actions** (`decide_signal`, motif obligatoire de 3 caractères au moins) :
  - compte : « Classer sans suite » seulement ;
  - pièce : « Suspendre l’opération », « Classer sans suite », puis « Lever la suspension » sur une opération suspendue par un signalement.
  Suspendre et lever passent par la machine d’états de l’opération (`_set_tx_status`, motif et signalement dans le journal) ; un classement d’une pièce écrit `SIGNAL_DISMISSED` au journal de l’opération. Les décisions sont en ajout seul (`signal_decisions`, immuable) et ne se lisent que par les fonctions (`signal_queue`, `decide_signal`, `signal_history`, personnel seulement ; aucun droit direct, 0057). Une décision garde l’identifiant de l’opération sans clé étrangère, comme le journal d’audit : l’effacement des dossiers de test (`demo_reset`) ne la supprime pas.
- **Qui décide** : tout validateur ou administrateur, jamais sur une opération dont il est partie, ni sur son propre compte (`VALIDATOR_IS_PARTY`). Codes existants seulement : `VALIDATION`, `REASON_REQUIRED`, `NOT_FOUND`, `ALREADY_DECIDED`, `TX_NOT_ACTIVE`, `TRANSITION_UNKNOWN`, `DISPUTE_OPEN`.
- **Développement** : `scripts/db.sh seed-signal <adresse>` crée une activité suspecte sur un compte de test (refusé hors `mock_mode`).
- **Mise en œuvre** : `supabase/migrations/0056_fin_t5.sql` et `0057_fin_t5_fix.sql`, `apps/web/src/features/signalements/`, page `/signalements` (menu de tout validateur, après « Litiges »).

## FIN-5 — Mêmes mots pour les mêmes choses

- **Date** : 30 novembre 2026 (finition, T6 ; réponse Q5)
- **Choisi** : « tranche » ne s’affiche plus, ni dans l’application ni dans le bureau : « échéance » pour un plan et ses numéros, « demande » pour ce que le payeur paie, confirme ou conteste. « Contestation » dans l’application, « Litiges » dans le bureau. « L’équipe DiasPay » au lieu d’« un administrateur » côté utilisateur ; le bureau garde « administrateur » pour le rôle du personnel. « Informations complémentaires demandées » partout (libellé du Dr). Anglais : « instalment », « request », « the DiasPay team », « Suspended ». Le code et la base gardent leurs noms (`tranches`, `tranche_id`) : seuls les textes changent. La colonne « Tranche » de l’export CSV du journal devient « Échéance ».

## FIN-6 — Typographie française appliquée par `t()`

- **Date** : 30 novembre 2026 (finition, T6 ; réponse Q6)
- **Choisi** : espace insécable avant « : ; ? ! » et à l’intérieur des guillemets « », ajoutée au chargement du dictionnaire français (`frenchSpacing`, `packages/domain/src/typography.ts`), avant l’insertion des paramètres : jamais sur la saisie de l’utilisateur ni sur les données. Même règle dans l’application et le bureau. Des tests vérifient qu’aucune espace ordinaire ne reste devant ces signes et que les paramètres sont intacts.

## FIN-7 — Accessibilité : mouvement réduit et rôle des fonds de feuille

- **Date** : 30 novembre 2026 (finition, T6 ; validé au point d’arrêt T1)
- **Choisi** : le réglage « Réduire les animations » du téléphone est suivi en direct (`useReducedMotion`) : squelette de chargement fixe, feuilles sans glissement, défilements de la présentation et du bandeau du témoin sans animation. Les fonds de feuille qui ferment au toucher ont le rôle « bouton ».

## FIN-8 — Textes de traduction inutilisés

- **Date** : 30 novembre 2026 (finition, T6)
- **Choisi** : 26 clés inutilisées retirées du dictionnaire de l’application ; un test refuse désormais toute clé qui n’est citée nulle part (référence littérale ou préfixe dynamique connu).

## FIN-9 — Points techniques connus : état au pilote

- **Date** : 30 novembre 2026 (finition, T1 et T7)
- **Un seul remboursement confirmé par demande** (`_create_refund`) : inchangé, à traiter avant les contributions multiples (phase 2, `docs/dossier/05_CURRENT_STATUS.md`).
- **`accepted_at`** : lu par l’application (acceptation du principe de l’échéancier, « Échéancier proposé »), jamais exigé par le serveur (X3) : inchangé.
- **Position GPS des photos** : vérifiée sur le web seulement par les tests automatiques ; vérification sur téléphone dans `docs/tests-telephone.md`, ligne 2.3 (liste de contrôle, point 7).
- **Avertissements de compilation** : exports Metro (web, iOS, Android) sans avertissement ; ceux du build natif seront relevés avec le build de développement des tests sur téléphone.

## SEC-1 — Ni TRUNCATE, ni TRIGGER, ni REFERENCES pour les rôles de l’application ; aucune purge des journaux

- **Date** : 30 novembre 2026 (branche `securite-droits`, après `pilote-rc1` ; constat de la finition, accord de Jean-Baptiste)
- **Constat** : un projet Supabase accorde par défaut tous les droits sur toute nouvelle table du schéma public à `anon` et `authenticated`. Les migrations retiraient l’écriture (INSERT, UPDATE, DELETE) mais laissaient TRUNCATE, TRIGGER et REFERENCES. TRUNCATE ignore la RLS et les déclencheurs ligne à ligne : un utilisateur connecté pouvait vider `audit_log`, `ledger_entries` ou `transactions`.
- **Choisi** : migration `0058`.
  - Ces trois droits sont retirés à `anon` et `authenticated` sur toutes les tables et vues du schéma public, et des privilèges par défaut du rôle qui applique les migrations (les futures tables ne les reçoivent plus).
  - Un déclencheur `BEFORE TRUNCATE` refuse toute purge de `audit_log` (`AUDIT_IMMUTABLE`) et de `ledger_entries` (`LEDGER_IMMUTABLE`), quel que soit le rôle, y compris le propriétaire et une purge en cascade. `demo_reset` n’est pas concerné : il efface ligne à ligne (DELETE), comme avant.
  - Aucun écran, aucune fonction ni aucun script n’utilisait ces droits. Aucun code d’erreur nouveau.
- **Contrôles** : `supabase/tests/15_securite.sql` ; `scripts/prod-readiness.sql` signale toute réapparition de ces droits et l’absence des déclencheurs.
- **Limite** : les privilèges par défaut ne changent que pour le rôle qui applique les migrations (`postgres`). Une table créée par un autre rôle (tableau de bord de Supabase, par exemple) les recevrait encore : `prod-readiness.sql` la signalerait.

## V2-1 — Identité visuelle v2 : la charte et les maquettes v2 font foi pour l’apparence et les textes

- **Date** : 4 décembre 2026 (branche `refonte-v2` ; planche S2-Charte-v2 validée ; réponse de Jean-Baptiste au point d’arrêt T1)
- **Choisi** : jetons de `packages/ui-tokens` réécrits sur les valeurs exactes de `docs/maquette/charte-v2/generateur/ui.py` (bleu nuit `#0B1A63`, bleu action, vert, jaune, rouges, fonds de statut, focus, quatre couleurs de graphique) ; seule source des couleurs de l’application, du reçu PDF et du bureau (un test refuse toute couleur écrite ailleurs). Titres en Poppins 600 et 700 (SIL OFL 1.1, fichiers embarqués : `expo-font` sur mobile, `next/font/local` au bureau), le reste en Inter. Logo DiasPayQR v2 (normal et inversé), icône, icône adaptative Android et écran de lancement.
- **Textes** : quand une maquette v2 dit autrement que le code, le texte de la maquette est repris (français, et anglais traduit) ; les règles et les enchaînements du code ne changent pas. Chaque texte changé est listé dans les comptes rendus T5 et T9.
- **Remplace** la section 5.6 du dossier (couleurs issues de l’ancien logo : vert `#0A7C3E`, crème, rouge `#CE1126`).
- **Paquet** : `expo-asset` déclaré dans `apps/mobile/package.json` (module du SDK Expo 58 déjà installé, requis par `expo-font` pour charger les polices) ; aucun autre paquet.

## V2-2 — Connexion (F1-05) organisée comme la maquette

- **Date** : 4 décembre 2026 (réponse au point d’arrêt T1)
- **Choisi** : « Se connecter » et « Créer un compte » mènent à l’écran e-mail, sur l’onglet choisi ; Google, Apple et le numéro de téléphone sont des tuiles « Ou se connecter avec », selon la plateforme et les fournisseurs activés. Les fournisseurs et leurs règles (lot B) sont inchangés.

## V2-3 — Accueil : trois accès rapides, aucun élément sans fonction

- **Date** : 5 décembre 2026 (validation des écarts T5)
- **Choisi** : l’accueil du payeur garde trois accès rapides (Scanner un QR, Nouvelle demande, Mes demandes) ; la tuile « Témoins » de la maquette n’est pas reprise, faute d’écran propre. Règle générale de la refonte : aucun bouton, lien ou tuile sans fonction (le bouton « Exporter le rapport » du tableau de bord n’est pas repris, V2-7).

## V2-4 — Vocabulaire aligné sur les maquettes et sur FIN-5

- **Date** : 5 décembre 2026 (T5b)
- **Choisi** : « besoin » devient « demande » sur les écrans restés à l’ancienne (accueil vide, types, erreurs, dossier clos) ; l’application est nommée DiasPayQR (« l’équipe DiasPay » reste) ; contestation : « Contester la demande », « Expliquez », « Autre motif ». Les clés et les noms de la base ne changent pas.

## V2-5 — Écarts de charte acceptés

- **Date** : 5 décembre 2026 (validation des écarts T5)
- **Boutons et champs** : 54 px (valeur de `ui.py`) et non 52 (planche).
- **Focus** : anneau `#8FB0F0` décalé de 2 px, doublé d’un contour bleu nuit au ras du contrôle (l’anneau seul est à 2,2:1 sur blanc).
- **Graphiques** : les couleurs 2 à 4 sont sous 3:1 sur blanc ; chaque valeur est donc écrite en clair (légende, libellé, tableau des données), jamais portée par la couleur seule.
- **Prestataire** : l’onglet Scanner est conservé (cinq onglets) ; écran de lancement natif : symbole seul (cercle imposé par Android 12).

## V2-6 — Coque et écrans du bureau

- **Date** : 5 décembre 2026 (T6, T7)
- **Choisi** : menu latéral bleu nuit en trois sections (Pilotage, Traitement, Traçabilité) avec compteurs par file ; barre du haut (titre, recherche vers le journal, notifications des files à traiter) ; connexion en deux panneaux (W-01). Le badge « Bac à sable · partenaires simulés » s’affiche tant que `app_config.mock_mode = 'true'` (lu par la mise en page, aucun réglage nouveau). La note de connexion ne promet pas un second facteur obligatoire : `require_staff_mfa` n’est pas lisible avant la connexion. Écrans de traitement : tuiles de compteurs calculées sur la file chargée, « Délai cible : à fixer ».
- **Non repris** : les filtres par motif de revue de W-02 (la donnée n’existe pas).
- **Page d’accueil du bureau** : inchangée (`/dossiers`) ; le tableau de bord est la première entrée du menu.

## V2-7 — Tableau de bord du bureau (W-00) : migration 0059, lecture seule

- **Date** : 5 décembre 2026 (T8 ; relevé des indicateurs validé, conditions de Jean-Baptiste)
- **Fonctions** : `bo_dashboard(du, au, module)`, `bo_dashboard_queues()`, `bo_dashboard_activity(n)`, `bo_dashboard_services(du, au)`. Toutes `stable`, `security definer`, `search_path` fixé ; droits retirés à `public` et `anon`, exécution accordée à `authenticated` seulement ; contrôle de rôle dans la fonction (`_require_validator`).
- **Mêmes droits que les écrans** : les indicateurs des litiges (et la file des litiges) sont réservés aux administrateurs, comme `bo_disputes` ; sans droit, la valeur est nulle et l’écran affiche « — » avec « Réservé aux administrateurs ».
- **Période** : découpage par jour dans le fuseau `app_config.dashboard_timezone` (`Africa/Douala` par défaut, repli s’il est inconnu) ; par défaut les 14 derniers jours ; plafond `dashboard_max_days` (92), au-delà `PERIOD_INVALID`. Choix : aujourd’hui, 7, 14, 30 jours ou dates choisies ; filtre par module.
- **Indicateurs** :
  - **montant réglé** : total des paiements confirmés, **une ligne par devise**, jamais additionné, jamais présenté comme un solde ;
  - **délai médian** « jusqu’à la première décision (question, refus, contestation ou paiement) », mesuré depuis la première ouverture de la demande par le payeur, avec le nombre de demandes mesurées écrit sous la valeur ;
  - taux de réussite des paiements sur les tentatives terminées, demandes d’informations, nouveaux comptes N1, décisions des payeurs, demandes par module, tentatives par moyen.
- **État des services** : mode simulé, second facteur exigé du personnel, vérification de la chaîne du journal (`verify_audit`) sur les opérations touchées dans la période, plafonnée par `dashboard_chain_check_max` (200, plafond écrit à côté). Partenaire de paiement, KYC, SMS et e-mails : « — » (donnée non disponible).
- **Graphiques** : courbe par jour (info-bulle à la souris et au clavier, flèches gauche et droite, tableau des données), barres aux valeurs écrites, couleurs des jetons `chart`, un seul axe.
- **Index** (filtres par date) : `audit_log(event, created_at)`, `payment_attempts(status, completed_at)`, `payment_attempts(created_at)`, `request_messages(kind, created_at)`, `enrolment_events(event, created_at)`, `disputes(status)`.
- **Écarts avec la maquette** : ni variation par rapport à la période précédente ni mini-courbes dans les indicateurs ; pas de ligne « Expirées sans décision » ni « en attente du partenaire » (données absentes) ; files de travail avec nombre et ancienneté du plus ancien (pas de « au-delà de 24 h » par file) ; pas de bouton « Exporter le rapport » ; délais cibles « à fixer avec le client ».
- **Contrôles** : `supabase/tests/16_v2_tableau.sql` (24 vérifications : anon sans droit, utilisateur non personnel refusé, validateur sans les comptes des litiges, administrateur, période, fuseau ; comptes vérifiés par écart avant / après les données du test, donc indépendants des données déjà présentes).
- **Mise en œuvre** : `supabase/migrations/0059_v2_tableau_de_bord.sql`, `apps/web/src/features/tableau/`, page `/tableau-de-bord`.

## V2-8 — `apps/web/AGENTS.md` n’est pas suivi

- **Date** : 5 décembre 2026 (T8)
- **Choisi** : ce fichier est écrit par `next dev` (Next.js 16) et dépend de la version installée ; il est retiré du suivi et ignoré (`.gitignore`).

## V2-9 — Pièces de l’espace de vérification : état « consulté » écrit et lu

- **Date** : 12 décembre 2026 (T9e)
- **Constat** : la refonte n’a pas retiré l’état des pièces ni l’historique. La carte d’en-tête, les lignes de détail et la section Témoin ont fait descendre l’historique sous le pied fixe des décisions ; le bout en bout ne le trouvait plus sans défiler.
- **Choisi** : sous le nom de chaque pièce, « Consultée par vous le {date} » (en anglais « Opened by you on {date} »), au lieu de « Consultée le {date} ». La date est celle de la première consultation de l’utilisateur connecté (`viewedAt` : `actor_id = auth.uid()`), donc « par vous » est exact. Le nom accessible de la carte réunit le nom, l’état et, s’il y a lieu, la réutilisation (« Devis ou facture proforma, Consultée par vous le 12 déc. »). Sur l’écran de la pièce, « Votre consultation est enregistrée… » est annoncé (zone `polite`). L’historique garde « Pièce consultée par vous : {pièce} ».
- **Écart de maquette** : F5-02 montre la pièce avant consultation avec « Déposée le 20 nov. » et pas d’historique. L’application affiche « Non consultée, touchez pour l’ouvrir », puis « Consultée par vous le… », et garde l’historique (lot C, P-02). L’image de la maquette n’est pas régénérée : ses sources (`*.dc.html`) ne sont pas dans le dépôt.

## V2-10 — Revue du bout en bout mobile après la refonte : informations rétablies

- **Date** : 12 décembre 2026 (T9f)
- **Principe** : le code fait foi quand une maquette v2 omet une information ou une fonction. Seul un libellé changé volontairement modifie le script, sans l’affaiblir.
- **Devis (F5-07)** : la validité du devis (« Devis valable encore 4:56 ; au-delà, il est recalculé. ») passe sous le tableau des frais, visible sans défiler. Les cartes des moyens de paiement l’avaient poussée sous le pied fixe. Le compte à rebours n’est pas une zone annoncée : le lecteur d’écran le lit quand il y arrive (« 4 min 56 s »). À l’échéance, « Ce devis a expiré… » est annoncé une fois (zone `polite` toujours présente, vide avant) et le bouton devient « Recalculer le devis », comme avant.
- **Échéancier consolidé (F6-03)** : le mot « Total » était tombé (le total ne restait que sous la forme « / 450 000 FCFA ») ; la carte écrit « Total : … · Restant : … ».
- **Accueil** : les accès rapides portent de nouveau un nom accessible explicite (« Scanner un QR »), comme avant la refonte.
- **Témoin** : après l’invitation, l’espace de vérification défile jusqu’à la carte du témoin ; son état (« Invité, pas encore de réponse ») était sous le pied fixe.
- **Script** : dans le scénario d’échec, « Confirmer (Face ID, empreinte ou code) » devient « Confirmer avec le code du téléphone » (libellé changé en T4, déjà utilisé à l’étape 11).

## V2-11 — Bouton « Retour » toujours visible hors des onglets principaux

- **Date** : 12 décembre 2026 (T9g)
- **Règle** : tout écran qui n’est pas un onglet principal (Accueil, Transactions, Scanner, Alertes, Profil) a un bouton retour visible, dont le nom accessible est exactement « Retour ».
- **Constat** : l’en-tête faisait partie du contenu qui défile. Un écran laissé défilé (l’espace de vérification, après la lecture de l’historique) cachait son « Retour ».
- **Choisi** : `Screen` affiche l’en-tête hors du défilement. Un `TopBar` placé en premier y est placé tout seul ; sinon la propriété `header` le fournit (formulaire de profil, écran du QR de vente). Les écrans de fin (compte prêt, demande envoyée, demande du prestataire envoyée, identité vérifiée, vente payée, refusée ou annulée) ont un « Retour » qui mène à l’accueil, ou à la liste pour une demande envoyée. Le lecteur de QR en magasin remplace sa croix « Fermer » par « Retour ». L’écran d’ouverture d’une échéance a un en-tête pendant le chargement et en cas d’erreur.
- **Exceptions** : les onglets principaux, ainsi que le lancement, la présentation et la connexion, qui sont les premiers écrans et n’ont pas d’écran précédent.
- **Revue du bout en bout** : `docs/e2e-mobile-revue-v2.md` (étapes 16 à 49).

## V2-12 — Cases de l’invitation du témoin, contrôles accessibles

- **Date** : 12 décembre 2026 (T9h)
- **Constat** : les cases de l’invitation n’avaient pas disparu. Le champ « Lequel ? (facultatif) » s’ouvrait à l’intérieur de la case « J’ai un lien… » et poussait la case « Je comprends que ma déclaration n’est pas une certification officielle » sous le pied fixe. Un champ placé dans une case à cocher n’est pas non plus atteignable par un lecteur d’écran.
- **Choisi** : le champ est placé sous la case ; à son ouverture, l’écran descend jusqu’en bas. Le composant `Checkbox` n’accepte plus de contenu ; il annonce l’état par `aria-checked` et `accessibilityState`. La règle de conformité est inchangée : « Accepter et déclarer » reste inactif tant que le témoin n’a pas coché l’absence de lien ou déclaré un lien, ni reconnu que sa déclaration n’est pas une certification (`witnessAcceptError`, vérifiée aussi par le serveur).
- **Autres contrôles** : les consentements de la vérification d’identité utilisent `Checkbox` ; les deux lampes sont des interrupteurs nommés « Lampe » ; les groupes de la langue et du pays ont un nom ; une carte de choix sans action garde son rôle de radio.
- **Revue** : `docs/e2e-mobile-revue-v2.md`, sections T9h.

## V2-13 — Informations rétablies avant la fusion (T9i)

- **Date** : 13 décembre 2026 (T9i)
- **Constat** : la comparaison des textes de `pilote-rc2` et de la branche (22 retirés, 62 modifiés) a montré trois informations perdues avec les textes des maquettes : la biométrie protège aussi la confirmation de prestation (le code l’exige toujours) ; les données biométriques restent sur le téléphone (plus dit à l’inscription) ; les reçus et confirmations sont horodatés et vérifiables.
- **Rétabli** (textes de Jean-Baptiste, équivalents anglais) :
  - écran Sécurité de l’inscription : « Chaque paiement et chaque confirmation de prestation seront validés par {méthode} de votre téléphone, ou à défaut par son code. Vos données biométriques restent sur votre téléphone. » ({méthode} : Face ID, Touch ID, la reconnaissance faciale, l’empreinte digitale ou la biométrie, selon le téléphone) ;
  - Profil, Sécurité, sous l’interrupteur : « Demandé à chaque paiement et à chaque confirmation de prestation ; sinon, le code du téléphone. » ;
  - présentation, page 3 : « Le partenaire de paiement règle directement l’établissement ou le prestataire. Pour une prestation à venir, le paiement peut attendre la preuve de sa réalisation. », puis en petit « Reçus et confirmations sont horodatés et vérifiables. »
- **Refusé** : la phrase de `pilote-rc2` « L’argent est verrouillé chez un partenaire agréé jusqu’à ce que la prestation soit confirmée » n’est pas rétablie. Le paiement direct à l’établissement ou au prestataire est la règle par défaut, et l’agrément du partenaire n’est pas confirmé par écrit. Ne pas la réintroduire sans ces deux confirmations.
- **Tests** : aucun test (bout en bout mobile, Playwright, tests unitaires) ne cherche ces textes.

## V2-14 — Corrections avant la fusion (T9c à T9i) et règles retenues

- **Date** : 13 décembre 2026 ; fusion de `refonte-v2` dans `main`, étiquette `pilote-rc3`.
- **Résultats sur la base hébergée avant T9i** : SQL 00 à 16 (16 : 24 sur 24), contrat 89 sur 89, Playwright du bureau 37 sur 37, bout en bout mobile 49 sur 49. T9i ne change que des textes qu’aucune suite ne cherche.
- **Corrections** :
  - T9c : test 16_v2_tableau mesuré par écart, indépendant des données présentes ; types régénérés ; mot de passe des tests lu dans le `.env.local` de la racine ;
  - T9d (bureau) : région « Agent connecté », filtre « Filtrer la liste », sous-titre des signalements (W-06) ;
  - T9e : état « Consultée par vous le {date} » de chaque pièce (V2-9) ;
  - T9f : validité du devis, « Total » de l’échéancier, nom « Scanner un QR », défilement vers la carte du témoin (V2-10) ;
  - T9g : bouton « Retour » toujours visible (V2-11) ;
  - T9h : cases de l’invitation du témoin et contrôles accessibles (V2-12) ;
  - T9i : informations rétablies (V2-13).
- **Règle « Retour »** : tout écran qui n’est pas un onglet principal a un bouton retour visible, hors du défilement, dont le nom accessible est exactement « Retour ». Exceptions : onglets principaux, lancement, présentation, connexion (V2-11).
- **Règle « cases accessibles »** : toute case, tout interrupteur et tout bouton radio a un rôle accessible (checkbox, switch, radio, dans un groupe nommé), un nom (le texte entier de la case) et un état annoncé (coché, désactivé) ; aucun champ à l’intérieur d’une case ; une case de consentement reste atteignable au premier plan avant le bouton qu’elle débloque (V2-12).
- **Revue des étapes** : `docs/e2e-mobile-revue-v2.md` (étapes 16 à 49, contrôles accessibles). Une étape ne compte comme vérifiée à l’écran que si elle est rejouée avec les données du script.

## RC4-1 — Correctifs après pilote-rc3 (branche `correctifs-rc3`, étiquette `pilote-rc4`)

- **Date** : 13 décembre 2026
- **Résultat** : bout en bout mobile sur la base hébergée depuis `correctifs-rc3`, 49 étapes sur 49 (Jean-Baptiste) ; tests unitaires du mobile 259 sur 259, typage vert.
- **Corrections** :
  1. **Date abrégée en fin de phrase** : « Payée le 12 déc.. » devient « Payée le 12 déc. ». Le formatage des dates garde l’abréviation (« déc. » est correct) ; c’est l’insertion d’une valeur dans un texte (`fillParams`) qui évite le doublon : une valeur qui finit par un point absorbe le point qui la suit. Vaut pour tous les textes, français et anglais ; un test le vérifie sur chacun.
  2. **Carte du témoin en texte agrandi** : à partir d’un facteur de taille du texte de 1,3, la pastille d’état passe sous le rôle ; le nom n’est jamais tronqué (`WitnessIdentity`).
  3. **Écrans de fin** : retour système et balayage d’iPhone dirigés vers l’onglet d’origine (règle ci-dessous).
  4. **Liste de tests sur téléphone** : ligne 11.5 (écrans de fin), ligne 11.11 (pastille du témoin), double point retiré des écarts connus, préparation et titre sur `pilote-rc4`.
- **Règle des écrans de fin** (demande envoyée, demande du prestataire envoyée, échéance payée, reçu ouvert juste après un paiement, vente payée, refusée ou annulée, identité vérifiée, compte prêt) :
  - le retour système d’Android (bouton ou geste) et le balayage d’iPhone mènent à l’onglet d’origine, sur sa première page (« Demande envoyée » : Transactions, « Envoyées », dossier mis en évidence ; « Compte prêt » : Accueil, la pile repart des onglets) ;
  - jamais vers un formulaire déjà envoyé, y compris en répétant le retour ; l’application ne se ferme pas ;
  - mise en œuvre : `useEndScreen` (`apps/mobile/src/features/nav/endScreen.ts`), avec l’API publique d’Expo Router 58 : `usePreventRemove`, `router.dismissTo`, et `router.dismissAll` puis `router.replace` quand aucun onglet n’est dans l’historique (la version installée refuse un RESET partiel) ;
  - « Retour » et « Revenir à l’accueil » de ces écrans prennent la même sortie ;
  - **rien n’est intercepté sur le web** (le crochet bloquerait aussi le rechargement de la page) ; le retour du navigateur suit l’historique, d’où les formulaires ont été retirés.
- **Reçu ouvert après un paiement** (décision de Jean-Baptiste, 13 décembre) : « Retour » continue de ramener à la demande, qui n’est pas un formulaire envoyé (contestation possible) ; le retour système mène à l’onglet d’origine. Ouvert depuis une demande, le reçu n’est pas un écran de fin.
- **Contestation ouverte** : inchangée ; le formulaire est retiré de la pile à l’envoi (retour à la demande).

## DEP-1 — Bureau de contrôle en ligne : préproduction protégée sur la base de test

- **Date** : 13 décembre 2026 (décision de Jean-Baptiste, révisable)
- **Décision** : première mise en ligne du bureau de contrôle (`apps/web`) sur Vercel en **préproduction protégée**, sur l’unique base Supabase, qui est la base de test (comptes d’agents de test, `mock_mode` actif, second facteur non exigé). L’accès est réservé à l’équipe par la protection de Vercel (Vercel Authentication, portée « All Deployments »). Une base de production distincte sera créée avant tout accès d’un tiers.
- **Configuration** : région des fonctions `pdx1` (AWS us-west-2, celle de la base) ; Node 22 ou plus (supabase-js 2.119) ; deux variables publiques seulement, jamais de clé secrète ni `service_role` ; le build échoue si l’une manque ; en-tête `X-Robots-Tag: noindex, nofollow` sur toutes les réponses ; aucune adresse de redirection Supabase (réinitialisation par code).
- **CSP** : non relâchée pour la barre d’outils de Vercel (`vercel.live`) ; la barre est désactivée dans le projet.
- **Aucun déploiement par l’assistant** : création du projet Vercel et saisie des variables par Jean-Baptiste, d’après `docs/deploiement-vercel.md`.
- **Avant tout accès d’un tiers** : `docs/deploiement-vercel.md` §6.
- **Complément du 13 décembre 2026** : Node fixé à `22.x` dans `engines` (48471e0) au lieu de « 22 ou plus », pour éviter un passage automatique à une version majeure non testée. Protection : sur l’offre Hobby, « All Deployments » est incluse (journal des changements de Vercel, 9 septembre 2026) et c’est le réglage obligatoire ; « Standard » laisse la production ouverte ; pas de mot de passe de déploiement sur Hobby ; accès ponctuel par l’unique lien de partage, révoqué après usage. Premier build Vercel depuis 8734023 arrêté par le garde-fou (variables absentes), corrigé dans Vercel par Jean-Baptiste.
