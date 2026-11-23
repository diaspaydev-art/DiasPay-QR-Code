# 05 — État d'avancement au 25 novembre 2026

**Sources** : comptes rendus des lots A à E (fusions du 20 au 25 novembre), audit du dépôt (16 novembre), comptes rendus du lot X-C, migrations 0001 à 0023 et documents versés en connaissance. Les migrations 0024 à 0053 ne sont connues que par les comptes rendus.

Étiquettes : `[VÉRIFIÉ]` lu dans le code ou le dépôt ; `[EXÉCUTÉ]` commande lancée par l'assistant de code, résultat rapporté ; `[RAPPORTÉ]` affirmé dans un compte rendu ; `[INCONNU]`.

## 1. Dépôt

| Élément | État |
|---|---|
| Branche principale | **`main`**, poussée sur `origin` ; dernière fusion `0e09e43` (lot E), étiquettes `pre-passe3`, `lot-a` à `lot-e` `[RAPPORTÉ]` |
| Migrations | **0001 à 0053**, appliquées au projet de développement |
| Comptes externes | Google Cloud (identifiants Web, iOS, Android) et Brevo (e-mail de développement) **au nom du client** |
| Documents | `docs/client/` (documents du client et validation du Dr), `docs/sources-client.md` (hiérarchie), `docs/dossier/` (dossier du projet), `docs/dossier/livrables/` (seul le livrable 7-8 porte déjà la mention de validation) |
| Identité visuelle | **Le logo du dépôt fait foi** ; les maquettes de Claude doivent l'utiliser |
| Secrets | Aucun dans l'historique ; `Archive.zip` ignoré par Git ; `.env.local` vérifié par Jean-Baptiste ; **rotation du jeton et du mot de passe exposés dans une ancienne conversation : non confirmée** |

## 2. Ce qui fonctionne

| Bloc | Contenu | État |
|---|---|---|
| Lots 1 à 5 | Application mobile (connexion par téléphone, création d'un besoin, liste, détail, paiement, litige, reçu, alertes, profil) ; back-office (revue, preuves, litiges, journal) | Livrés ; back-office non déployé |
| Lots X, X v2, X-C | Noyau v2, TrustVault (empreintes), paiements idempotents, enrôlement N0–N3 côté serveur, TrustToken pour toute demande, corrections de sécurité | Livrés |
| **Lot E** | Vente d'un commerçant N2, QR de présentation `DPP1` renouvelé et à usage unique, lecteur du client sans saisie, décision et paiement par le parcours du lot C, vente payée en temps réel, refus et « Refaire la vente » | **Fusionné le 25 novembre** (documentation à compléter) |
| **Lot D** | Tableau de bord du demandeur en trois groupes, fiche de suivi, réponse avec pièce, annulation, échéancier consolidé ; demande créée par un prestataire N2 ou N3 ; accueil refait | **Fusionné le 24 novembre** |
| **Lot C** | Espace de vérification du payeur (DiasPay Link) : identité vérifiée, pièces consultées et journalisées, chronologie ; quatre décisions avec motif ; principe de l'échéancier ; devis détaillé (« à fixer » sans barème, moyens déclarés par le serveur, délai) ; confirmation et vérification de l'appareil ; paiement en cours, payé, échec et nouvel essai ; un message par refus ; authentification renforcée inactive | **Fusionné le 23 novembre** |
| **Lot B** | Connexion par Google, Apple, e-mail et mot de passe ou numéro ; e-mails par code, sans lien ; numéro vérifié exigé ; enrôlement N1 (pièces, selfie, consentement, reprise, KYC simulé) et N2 (revue interne, file « Enrôlements » du bureau) ; contrôle du second facteur du personnel sur des claims vérifiés | **Fusionné le 22 novembre** |
| **Lot A** | **Application branchée sur Supabase** sans données statiques ; simulateur du partenaire côté serveur (un paiement passe de « en cours » à « payée » en une quinzaine de secondes, sans démonstration) ; rôle tiré de l'opération ; libellés de suivi du Dr, « Programmée », « En retard » ; `draft_data` fermé ; vérification de l'appareil obligatoire avant paiement ; réémission refusée sur une demande terminée | **Fusionné le 20 novembre** |

**Sans écran à ce jour** : témoins, niveau N3 côté utilisateur. Tous sont dessinés dans le canevas de l'application cible.

## 3. Tests (sur `main`, 23 novembre)

| Suite | Résultat |
|---|---|
| SQL 00 à 12 et variantes éditeur | tout passe (12 : lot E, 54 vérifications) |
| Contrat Supabase | 85 sur 85 `[EXÉCUTÉ par Jean-Baptiste]` |
| Bout en bout mobile contre Supabase | 44 étapes : payeur, demandeur, prestataire, commerçant et client en magasin, inscription et vérification N1, gardes de publication `[EXÉCUTÉ par Jean-Baptiste]` |
| Playwright (bureau web) | 31 réussis, 4 captures ignorées `[EXÉCUTÉ par Jean-Baptiste]` |
| Tests unitaires, typage, builds | verts `[RAPPORTÉ]` |
| **Téléphone réel** | À faire pour les lots A à E (dont caméra réelle et renouvellement du QR) (liste du lot C : pièces, devis, confirmation par Face ID, empreinte ou code, temps réel, échec, double appui, seuil d'authentification posé à la main) |

## 4. Risques et restes

| Sujet | Gravité | Traitement |
|---|---|---|
| Code du simulateur et jeu de démonstration présents dans le bundle | Bloquant pour la boutique | Lot 6 (point 47 de la liste de contrôle) |
| Google sans nonce (B-2) | Moyenne | À réexaminer avant l'ouverture au public (liste de contrôle, point 52) |
| Quatre livrables pas encore réexportés avec la mention de validation | Faible | Jean-Baptiste |
| `mock_mode = true` et `require_staff_mfa = false` par défaut | Importante | Liste de contrôle, `prod-readiness.sql`, décision de production |
| Plafonds, barème, durées absents : tout paiement refusé en production | Voulu | Valeurs du client |
| Authentification selon le risque absente | Importante | Lot C |
| `_create_refund` suppose une seule tentative confirmée par demande | À traiter avant les contributions multiples | Phase 2 |

## 5. Blocages hors développement

| Blocage | Qui |
|---|---|
| Documentation et bac à sable TrustPayWay et Amzara | Client, partenaires |
| Partenaire KYC | Client |
| Atelier juridique (agrément, KYC/AML, santé, conservation, consentements) | Client |
| Comptes Apple Developer et Google Play, nom de domaine, fournisseur SMS de production, service d'e-mail de production | Client |
| Valeurs : plafonds, durées, seuils d'authentification, barème, taux | Client, partenaires |
| Validation : **téléphone obligatoire** (resserre K3) | Dr (question posée) |

## 6. Prochaines étapes

1. **Documentation du lot E** sur `main` (oubliée avant la fusion).
2. **Lot F** : témoins (désignation, consentement, conflit d'intérêts, déclaration, vue du payeur) et compléments du TrustVault. Prototype puis prompt.
3. **Tests sur téléphone** des lots A à E, en build de développement.
4. **Finition avant le pilote** : six filtres de l'onglet Transactions ramenés à trois ; relecture de cohérence des écrans.
5. **Réponses attendues** : le Dr sur le téléphone obligatoire ; TrustPayWay et Amzara ; le client sur le barème, les plafonds, le seuil d'authentification renforcée et la durée du QR de présentation.
6. **Lot 6** dès que les comptes de boutique et le domaine existent.
