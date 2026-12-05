# 07 — Mémoire du projet

**Version du 27 novembre 2026.**

## 1. À ne jamais oublier

1. **Les documents du client font foi** : cahier d'extension, puis message du Dr, puis dossier institutionnel, puis ses réponses écrites, puis nos choix (`04` §1 ; `docs/sources-client.md` du dépôt). Une réponse écrite qui contredit le cahier se signale au Dr, elle ne se tranche pas en silence. Avant de poser une question au Dr, **chercher la réponse dans ses textes**.
2. **DiasPayQR ne détient jamais de fonds.** Paiement et séquestre sont exécutés par un partenaire habilité.
3. **Le TrustLink (DiasPay Link) ne sort jamais de l'application.** Les messages externes sont des textes fixes, sans lien, nom ni montant.
4. **Chaque demande et chaque échéance a son propre TrustToken**, quel que soit le mode de règlement. Supprimer le *lien partageable* ou l'*image du QR* ne veut pas dire supprimer le *jeton*.
5. **Le payeur décide.** Le bureau ne valide pas chaque demande ; il traite enrôlement, fraude, médiation et revue de risque facultative.
6. **Paiement direct par défaut** ; séquestre seulement pour les modules conditionnels.
7. **Un paiement exécuté reste exécuté** ; un remboursement est une nouvelle opération liée, avec contrepassation.
8. **Un témoin déclare, il ne certifie pas** ; un score n'est jamais une preuve ; l'IA n'autorise jamais seule ; l'urgence ne supprime aucun contrôle.
9. **Ne jamais inventer un chiffre** (plafonds, taux, frais, durées, seuils) : réglage configurable et `docs/open-parameters.md`.
10. **Ne jamais modifier une migration appliquée** ; jamais `service_role` dans un client ; aucune fonction ni table exécutable ou lisible par `anon`.
11. **Données de santé minimales** tant que l'atelier juridique n'a pas eu lieu.
12. **Aucun test sur téléphone** n'a été fait : ne rien présenter comme validé sur appareil.
13. **Le mode démonstration ne part jamais en boutique** ; `mock_mode` vaut `true` par défaut en base.
14. **Le design est validé avant le code.**
16. **Le logo DiasPay est celui du dépôt.** Les maquettes de Claude n’en inventent pas d’autre.
15. **Il n'y a pas eu de kickoff.** K1 à K14 sont nos propositions, auxquelles le Dr a répondu par écrit. K8 et K11 réduisent sa phase 1 : toujours les présenter comme telles.

## 2. Contexte historique utile

- Le projet est parti d'un résumé et du dossier institutionnel. J'en ai d'abord déduit un flux « paiement verrouillé puis débloqué » et une validation systématique par un bureau. Le cahier d'extension du Dr a corrigé cela après cinq lots livrés. Le dossier institutionnel avait été fourni dès le premier message et lu tardivement : l'écart est de ma responsabilité.
- Le Dr a proposé une réunion de kickoff ; elle n'a pas pu avoir lieu (indisponibilité). Les questions K1 à K14 lui ont été soumises par écrit et il y a répondu par écrit. **Le dossier du 13 novembre parlait à tort de « décisions du kickoff ».**
- Le Dr écrit comme si le développement n'avait pas commencé : toujours lui présenter l'existant avant toute discussion de périmètre.
- Le Dr attend les **14 livrables** de la section 7 de son cahier « à la suite de la réunion de cadrage ». Sans réunion, ces livrables sont le moyen de valider la vision par écrit. Le report de la documentation décidé en interne allait contre sa demande.
- **PAYQR** (présentiel, marchand vérifié, QR dynamique) et **DiasPayQR** (paiement documenté à distance) sont deux briques distinctes de l'écosystème ; DiasPay est l'interface de l'utilisateur.

## 3. Relations entre les fonctionnalités

- **Opération → demandes de paiement → contributions → tentatives → événements du partenaire → journal financier** ; une demande est `PAID` quand les contributions confirmées atteignent le montant cible.
- **Demande soumise → TrustToken → DiasPay Link (dans l'application) → espace de vérification du payeur → quatre actions**.
- **Litige** : avant paiement, `on_hold` + opération `SUSPENDED` ; après paiement, statut financier inchangé, éventuel remboursement lié avec contrepassation.
- **Enrôlement N0–N3 → plafonds → `accept_and_pay`** ; N1 pour initier, N2 pour un commerçant ; plafonds absents → refus.
- **Module (`request_modules`)** → pièces requises, mode de règlement, revue plateforme, mode du bénéficiaire, conservation ; un nouveau module est **une ligne de données**.
- **`platform_review`** (`NEVER` par défaut) ↔ file du back-office (`PENDING_REVIEW`).
- **Jeton** (révocable, lié à la demande) ↔ consultations journalisées ↔ journal d'audit chaîné ↔ reçu.
- **Numéro de téléphone** du profil ↔ invitations ↔ prise en charge du jeton de présentation : la sécurité de la liaison dépend de l'impossibilité de modifier ce numéro.
- **Simulateur et Supabase** implémentent la même interface ; la suite de contrat reste commune ; tout écart est listé dans `docs/supabase-setup.md` §9.

## 4. Erreurs passées et pièges

| Piège | Cause et correction |
|---|---|
| **Poser au client des questions auxquelles ses documents répondent** | Le 16 novembre, j'ai proposé une fiche de cinq questions au Dr ; le cahier y répondait déjà. Toujours relire les documents du client avant de solliciter le client |
| **Attribuer au client une décision qui est la nôtre** | « Décisions du kickoff » alors qu'il n'y a pas eu de kickoff. Toujours indiquer la source (`04` §1) |
| **Un prompt mal formulé fait perdre une exigence** | « Pas de lien partageable ni de QR » a conduit l'assistant à supprimer le TrustToken en direct (0014, 0018). Écrire explicitement ce qu'il faut **conserver** |
| **Relire un compte rendu sans le confronter au cahier du client** | L'écart du TrustToken n'a été vu que le 16 novembre |
| **Un complément de prompt perdu** | Deux compléments envoyés pendant T7 ne sont jamais parvenus à l'assistant. Coller chaque complément dans la session de Claude Code dès qu'il est rédigé, et vérifier dans le compte rendu suivant qu'il a été traité |
| **Inventer un logo dans les maquettes** | Le canevas du 20 novembre utilisait un bouclier comme logo ; le dépôt a son propre logo, qui fait foi. Demander les éléments de marque existants avant de dessiner |
| **Un secret lu à plusieurs endroits** | Au lot B, le mot de passe de test était lu dans trois fichiers ; les suites échouaient sans raison apparente. Une seule source, et un échec immédiat et clair si elle manque |
| **Placeholder pris au pied de la lettre** | « E2E_STAFF_PASSWORD=… » a été tapé tel quel. Dans une commande à lancer, écrire explicitement « remplace par ta valeur » |
| **Fusion avant la vérification d’une correction** | Au lot B, la correction de `getSession()` a été fusionnée avant que Playwright la vérifie. Exiger le résultat des suites sur la correction avant l’accord de fusion |
| **Suites qui lisent `.env.local`** | L’assistant de code ne peut pas les lancer (classifieur) : elles passent par Jean-Baptiste, avec des commandes exactes depuis la racine |
| **Tests dépendants de l’ordre ou de la vitesse** | Au lot C, des suites échouaient selon ce qui avait tourné avant, ou sur la limite de fréquence de Supabase. Chaque test remet lui-même l’état qu’il suppose, et attend le délai indiqué avant de réessayer. Lancer les suites l’une après l’autre |
| **`--amend` sur une branche de lot** | Un amendement involontaire a réécrit le premier commit du lot C. Commiter le dossier sur `main` avant que l’assistant crée sa branche ; jamais `--amend` sur une branche de lot |
| **Ne voir qu’une suite sur trois** | Plusieurs fois, seul Playwright était renvoyé ; le contrat et le bout en bout ont pourtant trouvé de vrais défauts (règle de stockage du lot D). Exiger les trois résultats avant tout accord de fusion |
| **Documentation sautée avant la fusion** | Au lot E, T8 n’a pas été écrite avant la fusion. Le prompt la place avant la fusion : la vérifier au point d’arrêt final |
| **Commandes enchaînées après un échec** | Au lot E, la fusion a échoué mais l’étiquette, sur une ligne séparée, a été créée et poussée sur le mauvais commit. Une étape qui échoue arrête la suite |
| **Ralentissement passager du projet** | Une suite deux à trois fois plus lente que d’habitude, avec des erreurs inattendues, se relance une fois avant toute correction |
| **Base locale différente de la base hébergée** | Au lot F, les tests ont d’abord tourné sur PostgreSQL 15 en local ; seule l’exécution sur le projet de développement (version 17) fait foi |
| **Commandes enchaînées** | Toujours avec `&&`, jamais `;`, pour qu’un échec arrête la suite (leçon du lot E, appliquée au lot F) |
| **Droits par défaut de Supabase** | Toute nouvelle table reçoit des droits larges pour `anon` et `authenticated`, ce qu’une base locale ne reproduit pas ; chaque migration retire explicitement les droits, et `15_securite.sql` le vérifie |
| **Fichiers de test identiques** | Un même fichier envoyé par tous les tests remplit la file des signalements de faux doublons ; chaque test produit un fichier unique, sauf ceux qui testent la réutilisation |
| **Annoncer un travail entre deux messages** | J'ai écrit deux fois « j'avance pendant ce temps » : je ne travaille que lorsque je réponds |
| **Ne pas transmettre un document de référence à l'assistant** | `ALIGNEMENT-CAHIER-EXTENSION.md` n'a jamais été copié dans `docs/` ; l'assistant a travaillé sans les questions K |
| **Politiques RLS sans restriction de colonnes** | `tx_update_draft` et `profiles_self_update` laissaient modifier toute colonne : passer par des fonctions, ou `grant update (colonnes)` |
| **Contrôle de droits à liste fermée** | Le test de `00_smoke` ne voyait pas une fonction nouvelle sans révocation : contrôle générique |
| **Client qui appelle une fonction de démonstration** | `SupabaseApi` appelait `demo_settle_payment` : le paiement réel échouait hors `mock_mode` |
| Migrations SQL jamais exécutées avant le lot 4 | pgcrypto inaccessible depuis `SECURITY DEFINER` (→ `sha256()`, `gen_random_uuid()`), politiques manquantes, transitions manquantes |
| L'éditeur SQL de Supabase découpe les scripts | Variante « éditeur » : un seul bloc `DO`, erreur volontaire finale |
| **La RLS filtre en silence** | Tester la valeur ou le nombre de lignes, pas une exception |
| `ALTER TYPE … ADD VALUE` | Valeur inutilisable dans la même transaction : fichier de migration séparé |
| Supabase accorde `EXECUTE` à `anon` par défaut | Retrait explicite et `alter default privileges` |
| Comptes créés par SQL | Colonnes de jetons à `''`, pas NULL |
| Numéros de téléphone | Stockés sans « + » ; comparer sur les chiffres normalisés ; unicité sur la forme normalisée |
| Temps réel dans le navigateur | Poser le jeton avant de rejoindre le canal |
| Pooler Supabase | Une session de test interrompue reste ouverte |
| Publication du canevas de design | Une sauvegarde faite sur la page invalide la publication : relire, fusionner, republier |
| Rendu de maquettes | Chromium (`@sparticuz/chromium` + `puppeteer-core`) plutôt que WeasyPrint |
| Mon bac à sable | Les services lancés s'arrêtent entre deux appels |
| Dates seules | Décalage d'un jour selon le fuseau |
| « Purpose Locked Money » | Affectation à un objet documenté, pas blocage généralisé |
| Archive dans le dépôt | `Archive.zip` (261 Mo, deux `.env.local`) non ignorée : `*.zip` dans `.gitignore` |

## 5. Outils et accès

- **Ce projet** : bac à sable avec bash, Python, `pdftotext` ; npm et pip via les domaines autorisés ; PostgreSQL non installé à ce jour (installable par apt pour émuler Supabase si besoin) ; artefacts (Claude Docs, canevas de design) ; mémoire du projet active, mais **les fichiers de connaissance restent la référence**.
- **Aucun accès** au dépôt, à Supabase, à Vercel : tout passe par les comptes rendus et les fichiers que Jean-Baptiste verse en connaissance.

## 6. Où se trouvent les livrables (16 novembre)

- **Documents du client** : cahier d'extension (PDF), dossier institutionnel (Markdown) en connaissance ; **message du Dr et réponses écrites à K1–K14 : à verser en connaissance**. Dans le dépôt : `docs/client/` (à remplir) et `docs/sources-client.md` (hiérarchie).
- **État du dépôt** : `ETAT-DES-LIEUX.md`, `RESUME-POUR-CLAUDE.md` et annexes, en connaissance et dans `docs/etat-des-lieux/` du dépôt.
- **Prompts** : `LOT-1` à `LOT-5`, `LOT-3BIS`, `LOT-X` (remplacé), `LOT-X-PROMPT-v2` (remplacé par les lots A à F), `LOT-XC-PROMPT` (fusionné le 17 nov.), `LOT-A-PROMPT` (fusionné le 20 nov.), `LOT-B-PROMPT` (fusionné le 22 nov.), `LOT-C-PROMPT` (fusionné le 23 nov.), `LOT-D-PROMPT` (fusionné le 24 nov.), `LOT-E-PROMPT` (fusionné le 25 nov.), `LOT-F-PROMPT` (fusionné le 26 nov.), `FINITION-PROMPT` (fusionné le 27 nov., `pilote-rc1`), correctif de sécurité des droits (`pilote-rc2`).
- **Maquettes de l’application cible** : canevas « DiasPayQR — Lot B : création de compte complète » (68 écrans, 11 schémas de parcours, prototypes P1 et P2, système de design) ; logo à remplacer par celui du dépôt.
- **Livrables du cahier validés par le Dr** : Claude Docs (livrables 1, 4, 6, 7-8, 12) ; copies Markdown dans `docs/dossier/livrables/` (seul le 7-8 porte déjà la mention de validation).
- **Spécifications** : `SPEC-MODELE-CIBLE-v2.md` (= `docs/specs/modele-cible-v2.md`), `ALIGNEMENT-CAHIER-EXTENSION.md` (à remplacer par le livrable 1).
- **Cahier des charges v1.0** : Claude Doc privé, **périmé** sur le flux, les statuts et les liens ; à exporter pour archive.
- **Maquettes** : canevas privé (33 écrans, v5) ; exports PDF et PNG ; périmées pour le parcours du payeur, les frais, le commerçant.
- **SQL historique** : `supabase-pack.zip` (0001–0004) **obsolète**.