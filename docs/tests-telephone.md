# Tests sur téléphone : lots A à F et finition

Ce que les tests automatiques ne couvrent pas : la biométrie, la caméra, les fichiers du téléphone, le stockage sécurisé,
les modules natifs et le rendu réel. Chaque ligne se coche sur un **iPhone** et sur un **Android**. Si un résultat diffère,
noter le modèle, la version du système et une capture.

## Préparation

- **Build de développement** sur chaque téléphone : `npx expo run:ios` et `npx expo run:android` depuis `apps/mobile`.
  Expo Go ne suffit pas : Google, Apple, l’appareil photo et le stockage sécurisé exigent le build.
- `apps/mobile/.env.local` en mode `supabase` (projet de développement), migrations jusqu’à `0056` appliquées.
- **Comptes de démonstration** : indicatif `+33`, code fixe **123456**. Payeur **6 39 98 00 01**, demandeur
  **6 39 98 00 02**, prestataire **6 39 98 00 03**. Les numéros **04 à 06** servent de témoin ou de second client.
- **Deux téléphones** pour les parcours 9 (commerçant et client) et 10 (payeur et témoin).
- Bureau de contrôle ouvert sur un ordinateur pour les accords de niveau et les signalements.

## Parcours 1 : démarrage et connexion

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 1.1 | Première ouverture | Lancement, présentation en 3 pages, puis connexion | ☐ | ☐ |
| 1.2 | « Continuer avec mon numéro », numéro du payeur, code 123456 | Accueil, ou profil puis biométrie pour un nouveau compte | ☐ | ☐ |
| 1.3 | Saisie du code | Le clavier propose le code reçu par SMS (iOS) ; chaque case est lue par le lecteur d’écran (« Chiffre 1 sur 6 ») | ☐ | ☐ |
| 1.4 | Fermer complètement l’application, la rouvrir | Session gardée (stockage sécurisé) : accueil directement, sans code | ☐ | ☐ |
| 1.5 | Changer la langue sur la connexion, puis redémarrer | La langue choisie est gardée sur tous les écrans | ☐ | ☐ |
| 1.6 | Compte par e-mail : inscription, code à 6 chiffres reçu par e-mail | Adresse confirmée par le code (jamais par un lien), puis « Ajouter votre numéro » | ☐ | ☐ |
| 1.7 | Google (et Apple sur iPhone), si les identifiants sont posés | Connexion native, puis numéro obligatoire ; sans identifiants, boutons absents | ☐ | ☐ |
| 1.8 | Ouvrir un lien `https://…/t/…` ou une adresse quelconque vers l’application | Ignoré : l’application s’ouvre sur l’accueil (aucun lien de paiement accepté) | ☐ | ☐ |

## Parcours 2 : vérification d’identité

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 2.1 | Profil > Niveau de vérification > N1 : photo de la pièce, recto puis verso | Appareil photo ouvert ; aperçu ; nouvelle prise possible | ☐ | ☐ |
| 2.2 | Selfie | Caméra frontale ; consentement à cocher (lecteur d’écran : « case à cocher, cochée ») | ☐ | ☐ |
| 2.3 | Photo prise avec la localisation activée, puis récupérée depuis le bureau | Aucune coordonnée GPS : `exiftool -gps:all <fichier>` ne renvoie rien (liste de contrôle, point 7) | ☐ | ☐ |
| 2.4 | Refuser l’accès à l’appareil photo, puis l’accorder dans les réglages | Message qui explique quoi faire ; la prise fonctionne au retour | ☐ | ☐ |
| 2.5 | N2 (prestataire) : pièces d’activité, envoi ; accord depuis le bureau | Le niveau N2 s’affiche dans le profil, sans redémarrer | ☐ | ☐ |

## Parcours 3 : accueil et navigation

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 3.1 | Onglet Transactions | Trois filtres : Toutes, À payer, Envoyées (F3-02) | ☐ | ☐ |
| 3.2 | Lignes de « Toutes » | « Scolarité, échéance 1 sur 3 » ou « Loyer, objet » ; « À payer par vous » ou « Envoyée à … » ; pastille de suivi et « En retard » à part ; montant à droite | ☐ | ☐ |
| 3.3 | Tirer vers le bas | Actualisation ; liste à jour | ☐ | ☐ |
| 3.4 | Mode avion, ouvrir Transactions | Bandeau « Hors connexion · dernières données connues » ; données affichées | ☐ | ☐ |
| 3.5 | Réglage « Réduire les animations » activé, puis chargement d’une liste et ouverture d’une feuille | Squelette fixe (sans pulsation), feuille sans glissement | ☐ | ☐ |
| 3.6 | Texte agrandi au maximum (réglages d’accessibilité) | Aucun texte coupé sur l’accueil, les transactions et l’espace de vérification | ☐ | ☐ |
| 3.7 | VoiceOver ou TalkBack sur l’onglet Transactions | Filtres annoncés comme boutons radio, avec leur état ; chaque ligne lue en entier | ☐ | ☐ |
| 3.8 | Français à l’écran, en fin de ligne | Jamais un « : », « ? » ou « ! » seul en début de ligne | ☐ | ☐ |

## Parcours 4 : créer une demande (demandeur)

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 4.1 | Nouvelle demande : type, détails, établissement, plan | Sélecteur de date natif ; plan en échéances (jamais « tranche ») | ☐ | ☐ |
| 4.2 | Pièce depuis l’appareil photo, depuis la galerie, puis un PDF depuis Fichiers | Les trois s’envoient ; une image est réencodée (sans métadonnées) | ☐ | ☐ |
| 4.3 | Photo de plus de 10 Mo, ou format non accepté | Refus avec un message qui dit quoi faire | ☐ | ☐ |
| 4.4 | Soumettre | « Demande envoyée », puis retour sur **Envoyées**, groupe du dossier ouvert, dossier mis en évidence | ☐ | ☐ |
| 4.5 | Quitter l’assistant au milieu, rouvrir l’application | Brouillon retrouvé, repris à la bonne étape | ☐ | ☐ |

## Parcours 5 : payer une demande (payeur)

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 5.1 | Ouvrir la demande depuis l’alerte | Espace de vérification : identité vérifiée du demandeur, montant, pièces | ☐ | ☐ |
| 5.2 | Ouvrir une image, puis un PDF | Image dans l’application ; PDF dans le lecteur du téléphone ; retour sans perte | ☐ | ☐ |
| 5.3 | « Accepter et payer » avec Face ID ou l’empreinte | Vérification biométrique, puis « Paiement en cours », puis « payée » en temps réel | ☐ | ☐ |
| 5.4 | Biométrie désactivée, code du téléphone seul | Le code du téléphone est demandé | ☐ | ☐ |
| 5.5 | Téléphone sans aucun verrouillage | Paiement refusé avec l’explication pour activer un code | ☐ | ☐ |
| 5.6 | Double appui rapide sur « Payer » | Un seul paiement | ☐ | ☐ |
| 5.7 | Échec du simulateur (`sim_payment_scenario = FAILURE`, posé à la main) | « Réessayer » ; nouvel essai possible | ☐ | ☐ |
| 5.8 | Seuil d’authentification posé à la main (`step_up_threshold`), montant au-dessus | Code SMS demandé avant le paiement ; puis retirer le seuil | ☐ | ☐ |
| 5.9 | QR de confirmation d’une demande payée en déblocage conditionnel : faire une capture d’écran | Capture bloquée (écran noir ou refus) ; autorisée de nouveau en quittant l’écran | ☐ | ☐ |
| 5.10 | Demander des informations, refuser avec un motif | Le demandeur reçoit l’alerte ; « Informations complémentaires demandées » | ☐ | ☐ |

## Parcours 6 : suivi du demandeur

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 6.1 | Envoyées : trois groupes (À traiter, En cours, Terminées) | Mise à jour en temps réel quand le payeur ouvre ou paie | ☐ | ☐ |
| 6.2 | Répondre à une question avec une photo prise sur le moment | Réponse envoyée ; la demande redevient « Soumise » | ☐ | ☐ |
| 6.3 | Annuler la demande avant tout paiement | Confirmation, puis « Annulée » | ☐ | ☐ |
| 6.4 | Échéancier consolidé d’un plan de trois échéances | Total, payé, restant ; état de chaque échéance | ☐ | ☐ |

## Parcours 7 : demande d’un prestataire

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 7.1 | Prestataire N2 : accueil | Décomptes réels (en attente de décision, payées ce mois) | ☐ | ☐ |
| 7.2 | « Nouvelle demande de paiement » au numéro du payeur | Le payeur la reçoit avec l’identité vérifiée du prestataire | ☐ | ☐ |

## Parcours 8 : contestation

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 8.1 | Sur une demande payée : « Ouvrir une contestation », motif, description | « Contestée » ; suivi « Contestation ouverte », « Examen par l’équipe DiasPay » | ☐ | ☐ |
| 8.2 | Décision depuis le bureau (administrateur) | Alerte « Contestation résolue » ; suivi à jour | ☐ | ☐ |

## Parcours 9 : commerçant (deux téléphones)

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 9.1 | Commerçant : Nouvelle vente, « Afficher le QR » | QR lisible, sans lien ni montant ; suivi de la vente à l’écran | ☐ | ☐ |
| 9.2 | Attendre l’expiration (90 s en développement) | QR renouvelé seul ; l’ancien est refusé (« remplacé ») | ☐ | ☐ |
| 9.3 | Client : Scanner, en lumière faible, avec la lampe | Lecture du QR ; vibration à la lecture | ☐ | ☐ |
| 9.4 | Client : refuser l’accès à la caméra, puis l’accorder dans les réglages | Message clair ; la lecture fonctionne au retour | ☐ | ☐ |
| 9.5 | Client : payer | « Vente payée » chez le commerçant en temps réel ; reçu chez le client | ☐ | ☐ |
| 9.6 | Onglet Scanner | Absent pour un client, présent pour un prestataire | ☐ | ☐ |

## Parcours 10 : témoins (deux téléphones)

| # | Action | Résultat attendu | iPhone | Android |
|---|---|---|---|---|
| 10.1 | Payeur : « Ajouter un témoin » (numéro 04 à 06), « Attendre sa déclaration » | « Accepter et payer » inactif tant que le témoin n’a pas déclaré | ☐ | ☐ |
| 10.2 | Témoin : ouvrir l’invitation depuis l’alerte | Payeur vérifié, demande, montant, ce qu’il faut confirmer | ☐ | ☐ |
| 10.3 | Témoin N0 : « Vérifier mon identité » depuis l’invitation | Vérification N1 (parcours 2), puis retour à l’invitation | ☐ | ☐ |
| 10.4 | Témoin : lien déclaré, consentement, « Je signale une anomalie », photo prise sur le moment | Déclaration envoyée ; photo réencodée, avec empreinte | ☐ | ☐ |
| 10.5 | Payeur : rouvrir l’espace de vérification | **Bandeau en haut, sans défiler** : nature de la réponse et lien déclaré ; un appui mène à la carte | ☐ | ☐ |
| 10.6 | Témoin qui décline l’invitation | Bandeau chez le payeur ; « Accepter et payer » de nouveau actif | ☐ | ☐ |

## Après les tests

- Remettre le simulateur à `SUCCESS` et retirer tout seuil posé à la main (5.7, 5.8).
- Reporter les écarts dans le dossier, avec le numéro de la ligne (par exemple « 9.2, Android 14 : … »).
