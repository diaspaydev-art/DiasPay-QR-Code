# DiasPayQR — Modèle de données

Nov 21, 2026 · @jb.nzudie

## Objet et statut

Ce document répond au livrable 5 de la section 7 du cahier d’extension (« le modèle de données complet »). **Validé par le Dr Dongmo et Jean-Baptiste Nzudie le 21 novembre 2026.** Il décrit les données telles qu’elles existent au 21 novembre 2026 (`main`, migrations 0001 à 0035), et signale ce que les lots suivants ajouteront.

**Limite** : la structure des migrations 0001 à 0023 a été relue en détail lors de l’audit du dépôt ; les migrations 0024 à 0035 ne sont connues que par les comptes rendus de l’assistant de code. Le détail colonne par colonne reste dans le dépôt (`supabase/migrations/` et `packages/api-client/src/supabase/database.types.ts`) ; ce document en donne la carte et les règles.

Sources : dépôt DiasPay (migrations, `docs/etat-des-lieux/annexes/base-de-donnees.md`), livrables 4, 6, 7, 8 et 9, cahier d’extension (§3.B, §3.C, §5.2, §5.3).

## En bref

**Toutes les données tournent autour d’une chaîne : une opération contient des demandes de paiement ; chaque demande reçoit des contributions ; chaque contribution est exécutée par des tentatives de paiement, confirmées par des événements du partenaire et reflétées dans le journal financier.** Autour de cette chaîne gravitent les personnes (profils, parties, enrôlement), les preuves (pièces, empreintes), la confiance (jetons, QR de présentation, événements de sécurité) et le journal d’audit, qui garde la trace de tout.

| Domaine | Ce qu’il garde | Tables principales |
| --- | --- | --- |
| Personnes | Qui sont les utilisateurs, à quel niveau, et quelle place ils ont dans chaque opération | `profiles`, `transaction_parties`, `enrolment_cases` |
| Opérations et demandes | Le dossier, ses demandes de paiement et leurs statuts | `transactions`, `tranches` (vue `payment_requests`) |
| Preuves | Les justificatifs, leurs empreintes et leurs consultations | `documents`, bucket `dossiers` |
| Confiance | Les TrustToken, les QR de présentation, les tentatives suspectes | `tranche_tokens`, `presentation_tokens`, `security_events` |
| Décisions et échanges | Questions du payeur, litiges, décisions du bureau | `request_messages`, `disputes`, `validations` |
| Argent | Devis, contributions, tentatives, événements du partenaire, remboursements, journal à double entrée | `payment_attempts`, `webhook_events`, `ledger_entries` |
| Traçabilité | L’historique de chaque action, en ajout seul et chaîné | `audit_log`, `notifications` |
| Réglages | Types de besoin, plafonds, réglages de la plateforme | `request_modules`, `enrolment_limits`, `app_config` |

La base compte une quarantaine de tables. Chacune est protégée par des droits ligne par ligne, et aucune n’est lisible par un visiteur non connecté.

## Le schéma des entités

**La demande de paiement est le centre du modèle : c’est elle qui porte le TrustToken, reçoit les contributions, peut être contestée, et que le payeur décide de payer.** L’opération la regroupe avec ses échéances sœurs, ses parties et ses pièces.

&#91;embedded content: entités principales et relations\]

Le journal d’audit n’apparaît pas sur le schéma parce qu’il touche tout : chaque création, décision, consultation de pièce ou changement de statut de ces entités y est inscrit, horodaté et rattaché à son auteur.

## Les tables, domaine par domaine

**Chaque table a un seul rôle ; les noms techniques datent parfois du premier modèle, mais leur sens a été aligné sur le modèle validé par le Dr.** Le vocabulaire du Dr est entre parenthèses quand il diffère.

### Personnes et enrôlement

| Table | Rôle |
| --- | --- |
| `profiles` | Un utilisateur : nom (figé dès N1), numéro vérifié (recopié de l’authentification, jamais modifiable par son titulaire), pays, rôle de plateforme, niveau d’enrôlement |
| `transaction_parties` | La place d’un utilisateur dans une opération : demandeur, payeur, prestataire ; un payeur peut être invité par son numéro avant d’avoir un compte |
| `enrolment_cases`, `enrolment_documents`, `enrolment_events` | Une demande de niveau (N1 à N3), ses pièces d’identité (bucket privé `identity`) et son historique |
| `providers` | L’annuaire des prestataires vérifiés (écoles, hôpitaux, bailleurs) |

### Opérations et demandes

| Table | Rôle |
| --- | --- |
| `transactions` (opération) | Le dossier : type de besoin, montant, mode de règlement (direct ou conditionnel), bénéficiaire, statut, revue éventuelle |
| `tranches` (demande de paiement ; vue `payment_requests`) | Une demande ou une échéance : montant, date, statut, échéance, état des fonds en mode conditionnel, première ouverture par le payeur |
| `recurrence_plans` | Le rythme d’un plan récurrent (hebdomadaire, mensuel, trimestriel) |
| `request_modules` (type de besoin) | Les types de besoin et leurs règles : pièces exigées, mode de règlement, revue, données de santé minimales |

### Preuves

| Table | Rôle |
| --- | --- |
| `documents` | Un justificatif : type, fichier dans le bucket privé `dossiers`, empreinte SHA-256, auteur ; immuable après soumission |

### Confiance

| Table | Rôle |
| --- | --- |
| `tranche_tokens` (TrustToken) | Le jeton de chaque demande : référence opaque, état, échéance, révocation motivée |
| `presentation_tokens` | Le QR de présentation d’un commerçant : seule l’empreinte est gardée, usage unique |
| `signing_keys` | Les identifiants de clés de signature (signature simulée jusqu’au TrustEngine) |
| `security_events` | Les comportements suspects (trop de références inconnues, pièce réutilisée) |

### Décisions et échanges

| Table | Rôle |
| --- | --- |
| `request_messages` | Les questions du payeur et les réponses du demandeur |
| `disputes`, `dispute_messages` | Les litiges, dossiers distincts, et leurs échanges |
| `validations` | Les décisions du bureau lors d’une revue de risque |

### Argent

| Table | Rôle |
| --- | --- |
| `fx_quotes` | Les devis : taux, frais, total, durée de validité ; à usage unique |
| `contributions` | La part qu’un payeur s’engage à verser sur une demande (une seule au pilote) |
| `payment_attempts` | Chaque essai d’exécution, avec sa clé d’idempotence |
| `webhook_events` | Chaque événement reçu du partenaire, valide ou non, unique par fournisseur et identifiant |
| `refunds` | Les remboursements, liés au paiement d’origine |
| `ledger_accounts`, `ledger_journals`, `ledger_entries` | Le journal financier à double entrée, miroir des mouvements du partenaire |

### Traçabilité et réglages

| Table | Rôle |
| --- | --- |
| `audit_log` | L’historique de chaque action, chaîné par empreintes, en ajout seul |
| `notifications` | Les alertes dans l’application |
| `app_config` | Les réglages de la plateforme (mode simulé, second facteur du personnel, durées) |
| `enrolment_limits` | Les plafonds par niveau et par devise (vides : aucun chiffre fourni) |
| `allowed_transitions`, `tranche_transitions` | Les transitions de statut permises, rôle par rôle |

## Les règles que la base impose d’elle-même

**Les règles importantes ne dépendent pas des applications : la base les refuse quel que soit l’appelant.** C’est ce qui permet d’affirmer qu’un paiement ne peut pas être déclaré par une personne, ou qu’une pièce ne peut pas être changée après coup.

| Règle | Comment la base la garantit |
| --- | --- |
| Statuts limités au modèle validé | Contraintes sur les statuts d’opération et de demande ; tables des transitions permises, rôle par rôle (livrable 6) |
| Montants exacts | Entiers en unités mineures (FCFA sans décimales) ; la somme des échéances égale le montant total |
| Un seul jeton actif par demande | Contrainte d’unicité ; révocation automatique aux statuts finaux et à l’annulation de l’opération |
| Pièces immuables après soumission | Déclencheur qui refuse toute modification ; empreinte enregistrée et figée |
| Journaux en ajout seul | Le journal d’audit et le journal financier refusent toute modification et toute suppression ; l’audit est chaîné par empreintes, et une chaîne rompue se détecte |
| Écritures équilibrées | Chaque journal financier doit être équilibré ; une correction se fait par contrepassation |
| Un événement du partenaire n’agit qu’une fois | Unicité par fournisseur et identifiant d’événement |
| Un paiement n’est exécuté qu’une fois | Clé d’idempotence unique par tentative ; au plus une tentative en cours ou confirmée par contribution |
| Un remboursement ne dépasse jamais le payé | Contrôle « payé moins déjà remboursé » à chaque remboursement |
| Un numéro, un compte | Unicité sur le numéro de téléphone normalisé |
| Identité protégée | Le titulaire ne peut modifier ni son numéro, ni son niveau, ni son nom à partir de N1 |
| Aucun visiteur anonyme | Aucune table lisible et aucune fonction exécutable sans connexion ; contrôle générique dans les tests |

## Données personnelles et conservation

**DiasPay garde le moins possible de données sensibles, et aucune durée de conservation n’est encore fixée : c’est l’objet de l’atelier juridique** \[Cahier §5.3\]. En attendant, rien n’est effacé automatiquement, et les données de santé sont réduites au strict nécessaire (K13).

| Donnée | Où | Sensibilité | Qui la lit | Conservation |
| --- | --- | --- | --- | --- |
| Nom, pays, numéro de téléphone | `profiles` | Personnelle | Le titulaire ; les parties de ses dossiers (nom seulement) ; le personnel | À fixer |
| Pièces d’identité, selfie | Bucket `identity` | Très sensible | Le titulaire ; le personnel pour une décision d’enrôlement, chaque ouverture journalisée | À fixer |
| Justificatifs (factures, attestations, baux) | Bucket `dossiers`, `documents` | Sensible | Les parties ; le personnel en revue ou en litige, journalisé | À fixer |
| Données de santé (devis, référence minimale du patient) | Bucket `dossiers` | Très sensible | Les parties ; le personnel en revue ou en litige seulement | À fixer ; jamais de nom de patient |
| Brouillon d’une demande (`draft_data`, numéros saisis) | `transactions` | Personnelle | L’initiateur seul | Brouillon jamais audité : supprimé ; sinon conservé |
| Paiements, remboursements, journal financier | Tables de l’argent | Financière | Les parties ; le personnel | À fixer ; probablement imposée par la réglementation financière |
| Journal d’audit, événements de sécurité | `audit_log`, `security_events` | Traçabilité | Le personnel ; chaque partie voit sa propre chronologie | À fixer |
| Consentements (lot B) | Table à créer | Preuve juridique | Le titulaire ; le personnel | À fixer |

**Ce que DiasPay ne garde jamais** : un numéro de carte, un numéro de compte bancaire, un mot de passe en clair, une adresse de géolocalisation tirée des photos (retirée à l’envoi : vérifié sur le web, à confirmer sur téléphone).

## Dette et évolutions prévues

**Quelques tables et noms hérités du premier modèle restent en place : ils ne gênent pas le fonctionnement, mais doivent être connus de quiconque lit la base.** Les renommer coûterait plus qu’il ne rapporte tant que le pilote n’est pas lancé (décision X6-v2).

| Élément | Situation | Traitement |
| --- | --- | --- |
| `tranches`, `vertical` | Noms techniques du premier modèle pour « demande de paiement » et « type de besoin » ; la vue `payment_requests` donne le bon vocabulaire | Conservés |
| `trust_tokens` | Ancien jeton au niveau de l’opération, remplacé par `tranche_tokens` | Historique, plus utilisé |
| `payments` | Table du premier lot, remplacée par `payment_attempts` et le journal financier | Historique |
| `_release_rules_0003`, `_required_documents_0005` | Anciennes tables renommées, remplacées par `request_modules` | Archivées, sans droit |
| Valeurs anciennes dans les types énumérés | Toujours présentes, mais interdites par des contraintes | Conservées |

**Ce que les lots suivants ajouteront** :

- **Lot B** : les consentements (objet, version du texte, date) ; le suivi détaillé des demandes de vérification (pièce à reprendre avec motif).
- **Lot F** : les témoins (désignation, consentement, déclaration, conflit d’intérêts déclaré).
- **Arrimage au partenaire** : les références de paiement de TrustPayWay et les relevés de rapprochement.
- **Phase 2** : contributions multiples sur une même demande (le remboursement suppose encore une seule tentative confirmée par demande), mandats de prélèvement, conservation des fonds par un partenaire habilité.

## Points à valider

**Deux décisions d’équipe et une dépendance externe.**

- [ ] **Garder les noms techniques hérités** (`tranches`, `vertical`) au lieu de les renommer avant le pilote ; la vue `payment_requests` porte le vocabulaire du Dr.
- [ ] **Aucune suppression automatique** tant que les durées de conservation ne sont pas fixées.
- [ ] **Durées de conservation** par catégorie de données (identité, santé, finances, journaux) : à fixer par l’atelier juridique.

### Sources

Dépôt DiasPay : migrations 0001 à 0035, `docs/etat-des-lieux/annexes/base-de-donnees.md`, `docs/decisions.md` (X6-v2, Xc, A) · Cahier d’extension fonctionnelle de DiasPayQR (§3.B TrustVault, §3.C TrustTimeline, §5.2, §5.3) · Réponse écrite du Dr à la question K13 · Livrables 4, 6, 7, 8 et 9.
