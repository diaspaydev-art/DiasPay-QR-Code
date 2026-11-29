# Finition avant le pilote

Prompt à coller dans Claude Code à la racine du dépôt `diaspay`.

## Prérequis

- `main` à l’étiquette `lot-f` (ou après), suites vertes, arbre de travail propre ; le dossier `docs/dossier/` commité sur `main` avant la création de la branche.
- Les suites qui lisent `.env.local` sont lancées par Jean-Baptiste, l’une après l’autre, avec `scripts/db.sh seed-staff` avant chacune ; donne-lui les commandes exactes, avec le chargement de l’environnement.

## Objectif

Le périmètre du pilote est construit (lots A à F). Cette passe ne crée **aucune fonctionnalité nouvelle** : elle règle les points notés en chemin, rend l’application cohérente d’un écran à l’autre, et la prépare aux tests sur téléphone et à la démonstration au client.

## Règles impératives

- Branche `finition` depuis `main` ; un commit par tâche : `fin(Tn): résumé`. Jamais `--amend` ni réécriture d’historique ; commandes enchaînées avec `&&`, jamais `;`.
- **Ne modifie jamais une migration appliquée, même pour un commentaire.** Nouvelles migrations à partir de `0055`.
- Nouveau script `supabase/tests/14_finition.sql` et sa variante éditeur, s’il y a des contrôles serveur nouveaux.
- Tests indépendants de l’ordre et de la vitesse.
- **Aucune fonctionnalité absente des documents du client**, aucune valeur inventée, aucun paquet nouveau sans justification préalable.
- Tout contrôle de test modifié est justifié dans `docs/lotx2-controles-sql.md`.
- N’ouvre et n’utilise aucun fichier `.env*`.
- **La documentation se termine avant la fusion.**
- **Trois points d’arrêt** : après T1, après T7, avant la fusion (T9).

---

## T0 — Préparation

Branche `finition` depuis `main`.

## T1 — Inventaire (lecture seule, point d’arrêt)

1. **Points notés pendant les lots**, avec l’état actuel de chacun :
   - six filtres dans l’onglet Transactions, contre trois sur la maquette F3-02 ;
   - réponse d’un témoin visible seulement après défilement (point 77 de la liste de contrôle) ;
   - empreinte non exigée par le serveur pour toutes les pièces (point 76) ;
   - écran des signalements du bureau de contrôle à compléter (W-06 de la maquette du bureau) ;
   - points techniques connus : un seul remboursement confirmé par demande (`_create_refund`), `accepted_at` jamais lu, position GPS des photos vérifiée sur le web seulement, textes de traduction inutilisés, avertissements de compilation.
2. **Relecture de cohérence**, écran par écran :
   - un même état ou une même action porte le même nom partout (libellés de suivi du Dr, boutons, titres) ;
   - typographie française : apostrophe ’ et guillemets « » dans les textes affichés, espaces insécables avant « : ; ? ! » ;
   - états vides, messages d’erreur et messages de refus : chacun dit ce qui se passe et quoi faire ;
   - parité et qualité de la traduction anglaise ;
   - écarts restants avec les maquettes du canevas.
3. **Accessibilité** : libellés pour lecteur d’écran sur les boutons sans texte, les cases à cocher, les codes à 6 chiffres et les icônes ; zones tactiles d’au moins 44 points ; contrastes ; respect du mouvement réduit.
4. **Ligne de base** des suites que tu peux lancer.

Pour chaque point : ce que tu proposes, et s’il touche le serveur, l’application, ou seulement les tests.

**Arrêt** : envoie ce relevé ; rien n’est modifié avant ma réponse.

## T2 — Onglet Transactions

Ramener les filtres à ceux de la maquette F3-02, sans perdre ce qui sert au retour après l’envoi d’un dossier (proposé en T1). Tests unitaires et bout en bout.

## T3 — Réponse du témoin signalée

En haut de l’espace de vérification, dès qu’un témoin a répondu, un bandeau court (nature de la déclaration, lien déclaré s’il y en a un) qui mène à la carte complète. Tests unitaires et bout en bout.

## T4 — Empreinte obligatoire pour toutes les pièces

Mettre à jour les jeux d’essai des suites 00 à 08 et `supabase/seed-evidence.sql` pour qu’ils joignent une empreinte ; adapter le contrôle de la suite 04 sur la valeur par défaut ; puis, par une nouvelle migration, passer `require_content_hash` à `true` par défaut. Toutes les suites doivent rester vertes.

## T5 — Écran des signalements

Compléter l’écran du bureau de contrôle selon la maquette W-06 : liste des signalements, détail, « Suspendre l’opération » ou « Classer sans suite » avec motif, l’ensemble journalisé. Tests Playwright.

## T6 — Cohérence, textes et accessibilité

Appliquer les corrections retenues en T1, regroupées par nature (textes, typographie, traduction, accessibilité), un commit chacune. Les points techniques connus ne sont traités que si je l’ai décidé en T1.

## T7 — Vérification complète (point d’arrêt)

Toutes les suites que tu peux lancer, la liste exacte des suites à lancer par Jean-Baptiste avec leurs commandes, et une **liste de tests sur téléphone consolidée pour les lots A à F**, ordonnée par parcours, prête à être suivie sur un iPhone et un Android.

## T8 — Documentation (avant la fusion)

`docs/decisions.md` (FIN-1 et suivantes), `docs/release-checklist.md` (points 76 et 77 cochés ou mis à jour), `docs/lotx2-controles-sql.md`, README.

## T9 — Fusion (point d’arrêt, avec accord de Jean-Baptiste)

Après ses résultats et son accord : fusion de `finition` dans `main` sans réécriture d’historique, étiquette `pilote-rc1`, `git push` de `main` et de l’étiquette.

---

## Critères d’acceptation

1. L’onglet Transactions a les filtres de la maquette, sans perte de fonction.
2. Un payeur voit qu’un témoin a répondu sans avoir à faire défiler l’écran.
3. Le serveur refuse toute pièce sans empreinte, et toutes les suites restent vertes.
4. Le bureau de contrôle traite les signalements depuis son écran.
5. Les écrans emploient les mêmes mots pour les mêmes choses, en français comme en anglais, avec une typographie correcte.
6. Les éléments interactifs sont utilisables au lecteur d’écran.
7. Toutes les suites sont vertes, et la liste de tests sur téléphone est prête.

## Hors périmètre

Toute fonctionnalité nouvelle, la sollicitation d’un témoin par le demandeur, le partenaire de paiement réel, les builds de boutique, les canaux SMS et e-mail de production (lot 6).
