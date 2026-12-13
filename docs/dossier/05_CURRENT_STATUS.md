# 05 — État d'avancement au 13 décembre 2026

**Sources** : comptes rendus des lots A à F, de la finition et du correctif de sécurité (du 20 au 27 novembre), audit du dépôt (16 novembre), comptes rendus du lot X-C, migrations 0001 à 0023 et documents versés en connaissance. Les migrations 0024 à 0058 ne sont connues que par les comptes rendus.

Étiquettes : `[VÉRIFIÉ]` lu dans le code ou le dépôt ; `[EXÉCUTÉ]` commande lancée par l'assistant de code, résultat rapporté ; `[RAPPORTÉ]` affirmé dans un compte rendu ; `[INCONNU]`.

## 1. Dépôt

| Élément | État |
|---|---|
| Branche principale | **`main`**, poussée sur `origin` ; dernière fusion : identité visuelle v2 (`refonte-v2`, T1 à T9i), étiquettes `lot-a` à `lot-f`, `pilote-rc1`, `pilote-rc2` et **`pilote-rc3`** (version candidate actuelle, 13 décembre) `[EXÉCUTÉ]` |
| Migrations | **0001 à 0059**, appliquées au projet de développement (0059 : tableau de bord du bureau) |
| Comptes externes | Google Cloud (identifiants Web, iOS, Android) et Brevo (e-mail de développement) **au nom du client** |
| Documents | `docs/client/` (documents du client et validation du Dr), `docs/sources-client.md` (hiérarchie), `docs/dossier/` (dossier du projet), `docs/dossier/livrables/` (seul le livrable 7-8 porte déjà la mention de validation) |
| Identité visuelle | **Charte et logo DiasPayQR v2** (planche validée le 4 décembre), fusionnés dans `main` (`pilote-rc3`) ; SVG officiel du logo attendu |
| Secrets | Aucun dans l'historique ; `Archive.zip` ignoré par Git ; `.env.local` vérifié par Jean-Baptiste ; **rotation du jeton et du mot de passe exposés dans une ancienne conversation : non confirmée** |

## 2. Ce qui fonctionne

| Bloc | Contenu | État |
|---|---|---|
| Lots 1 à 5 | Application mobile (connexion par téléphone, création d'un besoin, liste, détail, paiement, litige, reçu, alertes, profil) ; back-office (revue, preuves, litiges, journal) | Livrés ; back-office non déployé |
| Lots X, X v2, X-C | Noyau v2, TrustVault (empreintes), paiements idempotents, enrôlement N0–N3 côté serveur, TrustToken pour toute demande, corrections de sécurité | Livrés |
| **Identité visuelle v2** | Charte v2, Poppins, logo v2 ; parcours F1 à F10 et écrans hérités repris des maquettes ; bureau : coque, connexion, écrans de traitement et tableau de bord (0059) ; corrections avant fusion T9c à T9i (bouton « Retour » toujours visible, cases accessibles, informations rétablies) | **Fusionnée dans `main`, étiquette `pilote-rc3`, 13 décembre** |
| **Finition et sécurité** | Trois filtres, bandeau du témoin, empreinte obligatoire, écran des signalements, vocabulaire et typographie unifiés, accessibilité ; droits dangereux retirés et purge des journaux refusée | **`pilote-rc1` puis `pilote-rc2`, 27 novembre** |
| **Lot F** | Témoins : désignation par le payeur, invitation, consentement, liens déclarés, déclaration en quatre natures avec pièces, paiement en attente si le payeur l'a choisi ; sollicitation par le demandeur reportée | **Fusionné le 26 novembre** |
| **Lot E** | Vente d'un commerçant N2, QR de présentation `DPP1` renouvelé et à usage unique, lecteur du client sans saisie, décision et paiement par le parcours du lot C, vente payée en temps réel, refus et « Refaire la vente » | **Fusionné le 25 novembre** |
| **Lot D** | Tableau de bord du demandeur en trois groupes, fiche de suivi, réponse avec pièce, annulation, échéancier consolidé ; demande créée par un prestataire N2 ou N3 ; accueil refait | **Fusionné le 24 novembre** |
| **Lot C** | Espace de vérification du payeur (DiasPay Link) : identité vérifiée, pièces consultées et journalisées, chronologie ; quatre décisions avec motif ; principe de l'échéancier ; devis détaillé (« à fixer » sans barème, moyens déclarés par le serveur, délai) ; confirmation et vérification de l'appareil ; paiement en cours, payé, échec et nouvel essai ; un message par refus ; authentification renforcée inactive | **Fusionné le 23 novembre** |
| **Lot B** | Connexion par Google, Apple, e-mail et mot de passe ou numéro ; e-mails par code, sans lien ; numéro vérifié exigé ; enrôlement N1 (pièces, selfie, consentement, reprise, KYC simulé) et N2 (revue interne, file « Enrôlements » du bureau) ; contrôle du second facteur du personnel sur des claims vérifiés | **Fusionné le 22 novembre** |
| **Lot A** | **Application branchée sur Supabase** sans données statiques ; simulateur du partenaire côté serveur (un paiement passe de « en cours » à « payée » en une quinzaine de secondes, sans démonstration) ; rôle tiré de l'opération ; libellés de suivi du Dr, « Programmée », « En retard » ; `draft_data` fermé ; vérification de l'appareil obligatoire avant paiement ; réémission refusée sur une demande terminée | **Fusionné le 20 novembre** |

**Périmètre du pilote construit.** Sans écran à ce jour : niveau N3 côté utilisateur (sur dossier, par le bureau), sollicitation d'un témoin par le demandeur (reportée). Tous sont dessinés dans le canevas de l'application cible.

## 3. Tests (branche `refonte-v2` sur la base hébergée, 12 et 13 décembre, avant `pilote-rc3`)

| Suite | Résultat |
|---|---|
| SQL 00 à 16 et variantes éditeur | tout passe (14 : finition, 67 ; 15 : sécurité, 12 ; 16 : tableau de bord v2, 24 sur 24, mesuré par écart) `[EXÉCUTÉ par Jean-Baptiste]` |
| Contrat Supabase | 89 sur 89 `[EXÉCUTÉ par Jean-Baptiste]` |
| Bout en bout mobile contre Supabase | 49 sur 49 après la refonte (revue : `docs/e2e-mobile-revue-v2.md`) : payeur, demandeur, prestataire, commerçant et client en magasin, témoin, inscription et vérification N1, gardes de publication `[EXÉCUTÉ par Jean-Baptiste]` |
| Playwright (bureau web) | 37 sur 37 (tableau de bord compris) `[EXÉCUTÉ par Jean-Baptiste]` |
| Tests unitaires, typage, builds | verts ; mobile : 235 tests après T9i `[EXÉCUTÉ]` |
| **Téléphone réel** | À faire pour les lots A à F (caméra réelle, renouvellement du QR, parcours du témoin sur deux téléphones) (liste du lot C : pièces, devis, confirmation par Face ID, empreinte ou code, temps réel, échec, double appui, seuil d'authentification posé à la main) |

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

1. **Tests sur téléphone** de `pilote-rc3`, en build de développement, selon `docs/tests-telephone.md` (60 lignes, iPhone et Android).
2. **Message au Dr** avec le cahier fonctionnel : deux questions (téléphone obligatoire pour toutes les connexions, proposition d'un témoin par le demandeur), valeurs à fournir, validation des textes de consentement, démonstration sur téléphone.
3. **Partenaires** : réponses de TrustPayWay et d'Amzara, et accès à leur environnement de test, puis lot de raccordement au partenaire réel.
4. **Lot 6** dès que les comptes de boutique, le domaine, le fournisseur SMS et le service d'e-mail de production existent au nom du client ; la bascule suit `scripts/prod-readiness.sql`.