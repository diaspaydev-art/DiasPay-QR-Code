# 05 — État d'avancement au 22 novembre 2026

**Sources** : comptes rendus des lots A et B (fusions des 20 et 22 novembre), audit du dépôt (16 novembre), comptes rendus du lot X-C, migrations 0001 à 0023 et documents versés en connaissance. Les migrations 0024 à 0040 ne sont connues que par les comptes rendus.

Étiquettes : `[VÉRIFIÉ]` lu dans le code ou le dépôt ; `[EXÉCUTÉ]` commande lancée par l'assistant de code, résultat rapporté ; `[RAPPORTÉ]` affirmé dans un compte rendu ; `[INCONNU]`.

## 1. Dépôt

| Élément | État |
|---|---|
| Branche principale | **`main`**, poussée sur `origin` ; dernière fusion `572d880` (lot B), étiquettes `pre-passe3`, `lot-a`, `lot-b` `[RAPPORTÉ]` |
| Migrations | **0001 à 0040**, appliquées au projet de développement |
| Comptes externes | Google Cloud (identifiants Web, iOS, Android) et Brevo (e-mail de développement) **au nom du client** |
| Documents | `docs/client/` (documents du client et validation du Dr), `docs/sources-client.md` (hiérarchie), `docs/dossier/` (dossier du projet), `docs/dossier/livrables/` (seul le livrable 7-8 porte déjà la mention de validation) |
| Identité visuelle | **Le logo du dépôt fait foi** ; les maquettes de Claude doivent l'utiliser |
| Secrets | Aucun dans l'historique ; `Archive.zip` ignoré par Git ; `.env.local` vérifié par Jean-Baptiste ; **rotation du jeton et du mot de passe exposés dans une ancienne conversation : non confirmée** |

## 2. Ce qui fonctionne

| Bloc | Contenu | État |
|---|---|---|
| Lots 1 à 5 | Application mobile (connexion par téléphone, création d'un besoin, liste, détail, paiement, litige, reçu, alertes, profil) ; back-office (revue, preuves, litiges, journal) | Livrés ; back-office non déployé |
| Lots X, X v2, X-C | Noyau v2, TrustVault (empreintes), paiements idempotents, enrôlement N0–N3 côté serveur, TrustToken pour toute demande, corrections de sécurité | Livrés |
| **Lot B** | Connexion par Google, Apple, e-mail et mot de passe ou numéro ; e-mails par code, sans lien ; numéro vérifié exigé ; enrôlement N1 (pièces, selfie, consentement, reprise, KYC simulé) et N2 (revue interne, file « Enrôlements » du bureau) ; contrôle du second facteur du personnel sur des claims vérifiés | **Fusionné le 22 novembre** |
| **Lot A** | **Application branchée sur Supabase** sans données statiques ; simulateur du partenaire côté serveur (un paiement passe de « en cours » à « payée » en une quinzaine de secondes, sans démonstration) ; rôle tiré de l'opération ; libellés de suivi du Dr, « Programmée », « En retard » ; `draft_data` fermé ; vérification de l'appareil obligatoire avant paiement ; réémission refusée sur une demande terminée | **Fusionné le 20 novembre** |

**Sans écran à ce jour** : espace de vérification du payeur (DiasPay Link), devis et frais détaillés, acceptation de l'échéancier, tableau de bord du demandeur, demande d'un prestataire, commerçant et lecteur de QR, témoins, niveau N3 côté utilisateur. Tous sont dessinés dans le canevas de l'application cible.

## 3. Tests (sur `main`, 22 novembre)

| Suite | Résultat |
|---|---|
| SQL 00 à 09 et variantes éditeur | 94, 130, 143, 115, 140, 45, 119, 90, 80, 93 : tout passe `[EXÉCUTÉ par Jean-Baptiste]` |
| `pnpm -r test` | 573 réussis, 2 ignorés `[RAPPORTÉ]` |
| Contrat Supabase | Tout passe `[EXÉCUTÉ par Jean-Baptiste]` |
| Playwright (bureau web) | 31 réussis, 4 captures ignorées, dont le cookie falsifié (B-01) ; plus d'avertissement `getSession()` `[EXÉCUTÉ par Jean-Baptiste]` |
| Bout en bout mobile contre Supabase | 19 étapes, jusqu'à « Identité vérifiée » `[EXÉCUTÉ par Jean-Baptiste]` |
| Typage et builds | OK |
| **Téléphone réel** | À faire pour les lots A et B : vérification avant paiement, appareil photo, selfie, codes remplis automatiquement, Google et Apple (build de développement) |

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

1. **Lot C** (prompt prêt) : espace de vérification du payeur, devis, confirmation et paiement, authentification renforcée inactive. Exporter avant le lancement F5-01 à F5-10 et le prototype P3 dans `docs/maquette/lot-c/`.
2. **Tests sur téléphone** des lots A et B, en build de développement.
3. **Lots D, E, F** : suivi du demandeur et demande d'un prestataire ; commerçant ; témoins et compléments du TrustVault.
4. **Réponses attendues** : le Dr sur le téléphone obligatoire ; TrustPayWay et Amzara sur les quatorze questions du livrable 9.
5. **Lot 6** dès que les comptes de boutique et le domaine existent ; livrables 2 et 3 (UML, séquences) en parallèle.
