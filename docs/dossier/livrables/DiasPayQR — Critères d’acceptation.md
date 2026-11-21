# DiasPayQR — Critères d’acceptation

Nov 21, 2026 · @jb.nzudie

## Objet et statut

Ce document répond au livrable 13 de la section 7 du cahier d’extension (« les critères d’acceptation de chaque fonctionnalité »). **Validé par le Dr Dongmo et Jean-Baptiste Nzudie le 21 novembre 2026.** Il sert à deux choses : chaque prompt de lot reprend tels quels les critères de son périmètre, et la recette du pilote coche les mêmes critères avant l’ouverture.

Les critères traduisent les livrables déjà validés (4, 5, 6, 7, 8 et 9) et les maquettes de l’application cible. Ils ne fixent aucune valeur manquante (plafonds, frais, durées) : ils vérifient que le comportement est correct quand la valeur existe, et sûr quand elle manque.

## Comment lire les critères

**Chaque critère se lit comme une phrase vérifiable : dans telle situation, quand quelqu’un fait telle chose, alors tel résultat doit se produire.** Un critère qui ne peut pas être vérifié n’est pas un critère.

- **Identifiant** : une lettre par domaine et un numéro (par exemple `P-03` pour le troisième critère du paiement). Les prompts et les comptes rendus citent ces identifiants.
- **Preuve attendue** : `SQL` (test en base avec de vrais rôles), `Contrat` (même test sur le simulateur et sur le serveur), `E2E` (parcours de bout en bout), `Téléphone` (essai sur un appareil réel), `Revue` (relecture d’un document ou d’une configuration).
- **État au 21 novembre 2026** : **En place** (construit et testé sur le projet de développement), **Partiel** (le serveur existe, pas l’écran), **À construire** (avec le lot prévu).

Aucun critère n’est considéré comme acquis sur téléphone tant que le test sur appareil n’a pas été fait.

## Critères transversaux

**Ces critères valent pour toutes les fonctionnalités ; un lot n’est pas acceptable s’il en casse un seul.**

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| T-01 | Un visiteur non connecté ne lit aucune table et n’exécute aucune fonction | SQL (contrôle générique) | En place |
| T-02 | Une personne étrangère à un dossier reçoit la même réponse qu’un dossier inexistant | SQL, Contrat | En place |
| T-03 | Aucun message externe (SMS, e-mail, WhatsApp) ne contient de lien, de nom ni de montant | Revue des gabarits | En place pour les gabarits ; canaux à brancher |
| T-04 | Chaque changement de statut, décision et consultation de pièce est inscrit au journal d’audit, horodaté, avec son auteur ; la chaîne se vérifie | SQL | En place |
| T-05 | Un membre du personnel ne peut agir sur un dossier dont il est partie | SQL | En place |
| T-06 | Aucun build de boutique ne contient le mode démonstration ni le simulateur ; il refuse de démarrer sans configuration du serveur | Revue, E2E | Partiel : garde en place, simulateur encore dans le bundle (lot 6) |
| T-07 | Toute transition de statut absente du livrable 6 est refusée, quel que soit l’appelant | SQL | En place |
| T-08 | Aucun chiffre manquant n’est inventé : sans plafond, aucun paiement hors développement ; sans barème, les frais s’affichent « à fixer » | SQL, Revue | En place |
| T-09 | Les textes existent en français et en anglais, sans clé manquante | Tests unitaires | En place |
| T-10 | Zones tactiles d’au moins 44 px, contrastes AA, mouvement réduit respecté | Revue, Téléphone | À vérifier à chaque lot |

## Connexion et compte (lot B)

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| C-01 | Avec un numéro et le bon code SMS, l’utilisateur se connecte ; un mauvais code affiche un message, sans compteur ni verrouillage côté application | Contrat, Téléphone | En place |
| C-02 | Avec une adresse et un mot de passe d’au moins 10 caractères, l’utilisateur crée son compte ; il reçoit un **code** à 6 chiffres, jamais un lien | Contrat, E2E, Revue | À construire |
| C-03 | Quand on demande à réinitialiser un mot de passe, le message est identique que l’adresse ait un compte ou non | Contrat | À construire |
| C-04 | Les boutons Google et Apple n’apparaissent que si leurs identifiants sont configurés ; Apple seulement sur iPhone ; la connexion n’ouvre aucune adresse d’entrée nouvelle vers l’application | Revue, Téléphone | À construire |
| C-05 | Quand un utilisateur entré par e-mail, Google ou Apple n’a pas de numéro vérifié, l’étape du téléphone s’impose avant le profil | E2E | À construire |
| C-06 | Sans numéro vérifié (réglage `require_phone` actif), l’utilisateur peut consulter mais ne peut agir comme partie | SQL, Contrat | À construire |
| C-07 | Un numéro déjà vérifié sur un autre compte est refusé, sans rien révéler de cet autre compte | SQL | À construire |
| C-08 | Après vérification d’un numéro ajouté après coup, les demandes qui l’attendaient apparaissent | SQL, E2E | À construire |
| C-09 | Le titulaire ne peut pas modifier son numéro, ni son nom à partir du niveau N1 | SQL | En place |
| C-10 | Un paiement est refusé si l’appareil n’a ni biométrie ni code de verrouillage | Tests de l’application, Téléphone | En place, à tester sur appareil |

## Vérification d’identité (lot B)

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| V-01 | Un utilisateur N0 qui veut créer une demande voit ce que le niveau requis permet et comment l’obtenir, au lieu d’une erreur | E2E | À construire |
| V-02 | La demande N1 n’est envoyable qu’avec la pièce complète (recto et verso, ou page avec photo pour un passeport), le selfie et le consentement coché | Contrat, E2E | À construire |
| V-03 | Chaque consentement est enregistré avec son objet, la version du texte et la date | SQL | À construire |
| V-04 | Les pièces d’identité vont dans le stockage privé ; seuls le titulaire et le personnel décidant de l’enrôlement les ouvrent, chaque ouverture journalisée | SQL | En place côté serveur |
| V-05 | Quand une pièce est à reprendre, le motif s’affiche et les autres pièces acceptées sont conservées | SQL, E2E | À construire |
| V-06 | À l’acceptation, le niveau passe à N1 et le nom affiché aux payeurs est figé | SQL | En place côté serveur |
| V-07 | Une demande N2 exige le niveau N1 du représentant ; un validateur non partie l’accorde, demande une pièce ou la refuse avec un motif | SQL, Playwright | Partiel |
| V-08 | Le KYC simulé n’existe qu’en mode de développement | SQL | En place |

## Créer une demande

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| D-01 | Seul un utilisateur au niveau requis (N1 en particulier, N2 en commerçant ou prestataire) peut soumettre une demande | SQL | En place |
| D-02 | La soumission est refusée tant que les pièces obligatoires du type de besoin manquent | SQL, Contrat | En place |
| D-03 | La somme des échéances égale le montant total ; les montants sont des entiers en FCFA | SQL | En place |
| D-04 | À la soumission, un TrustToken est émis pour la demande, et « TrustToken généré » entre dans la chronologie | SQL | En place |
| D-05 | Après soumission, les pièces ne peuvent plus être modifiées ; une pièce déjà utilisée dans une autre demande est signalée au payeur | SQL | En place côté serveur ; signalement à afficher au lot C |
| D-06 | Un brouillon n’est lisible et modifiable que par son initiateur ; les autres parties ne voient jamais les numéros qu’il contient | SQL, Contrat | En place |
| D-07 | Pour la santé, aucun nom de patient n’est accepté : seulement un devis ou une facture et une référence minimale | SQL | En place |
| D-08 | Une échéance datée est soumise automatiquement avant sa date, et s’affiche « Programmée » d’ici là | SQL, tests de l’application | En place |

## Payer une demande (lot C)

**C’est le cœur du pilote : ces critères décident si le payeur sait pourquoi il paie, à qui, sur quelles preuves, et si le paiement est sûr.**

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| P-01 | Le payeur ouvre la demande depuis l’application seulement (DiasPay Link) ; il y voit l’identité vérifiée du demandeur, le montant, l’objet, le bénéficiaire, les pièces et l’historique | E2E | Partiel : serveur en place, espace de vérification à construire |
| P-02 | Chaque ouverture d’une pièce par le payeur est journalisée, et la demande passe à « En cours de vérification » | SQL, E2E | Partiel |
| P-03 | Avant de payer, le payeur voit le montant indicatif dans sa devise, le taux, chaque frais et le total débité ; sans barème, les frais s’affichent « à fixer » | Contrat, E2E | Partiel |
| P-04 | Le paiement exige la biométrie ou le code du téléphone, et la confirmation du montant et du bénéficiaire | Tests de l’application, Téléphone | En place, à tester sur appareil |
| P-05 | Le paiement est refusé si le jeton est révoqué, la demande échue, l’opération suspendue, le plafond dépassé ou le devis expiré, avec un message qui dit pourquoi | SQL, Contrat | En place |
| P-06 | Un même paiement ne peut pas être exécuté deux fois, même si le payeur appuie deux fois ou si un événement arrive en double | SQL, Contrat | En place |
| P-07 | La demande ne passe à « payée » que sur un événement signé du partenaire ; aucune personne ne peut la déclarer payée | SQL | En place |
| P-08 | En cas d’échec du paiement, la demande redevient « soumise » et le payeur peut réessayer | SQL, Contrat | En place |
| P-09 | Demander des informations ou refuser exige un motif ; le demandeur le voit | SQL, E2E | Partiel |
| P-10 | Accepter le principe d’un échéancier n’autorise aucun paiement à l’avance : chaque échéance attend un nouvel accord | SQL | En place |
| P-11 | Après paiement, le reçu indique le bénéficiaire, le demandeur, l’objet, la référence et la date ; il se partage en PDF | E2E, Téléphone | En place |

## Suivi du demandeur et demande d’un prestataire (lot D)

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| S-01 | Le demandeur voit pour chaque demande le libellé de suivi du Dr qui correspond à son état réel (livrable 6), mis à jour sans recharger | Tests unitaires, E2E | Partiel : libellés en place dans la liste et le détail, tableau de bord à construire |
| S-02 | Une échéance impayée après sa date est signalée « En retard » | Tests unitaires | En place |
| S-03 | Quand le payeur pose une question, le demandeur la voit, répond par un texte et une pièce, et la demande redevient « soumise » | SQL, E2E | Partiel |
| S-04 | Le demandeur peut annuler une demande avant tout paiement ; sa référence est alors révoquée | SQL | En place |
| S-05 | La vue d’un échéancier montre le total, le payé, le restant, et l’état de chaque échéance | E2E | À construire |
| S-06 | Un prestataire N2 ou une institution N3 adresse une demande à un payeur par son numéro ; le payeur la voit avec l’identité vérifiée du prestataire | SQL, E2E | Partiel |
| S-07 | Les actions proposées dépendent de la place de l’utilisateur dans l’opération, jamais de son profil | Contrat | En place |

## Contestation et remboursement

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| L-01 | Une partie ouvre une contestation avec un motif et des preuves ; un dossier de litige distinct est créé | SQL, E2E | En place |
| L-02 | Avant paiement, une contestation suspend l’opération : aucun paiement ni aucune libération de fonds n’est possible | SQL | En place |
| L-03 | Après paiement, une contestation ne change ni le statut de la demande ni l’argent versé | SQL | En place |
| L-04 | Seul un administrateur non partie rend la décision, toujours motivée, avec une issue (aucune action, remboursement total ou partiel) | SQL | En place |
| L-05 | Un remboursement ne dépasse jamais « payé moins déjà remboursé », crée une opération liée et contrepasse l’écriture au journal financier | SQL | En place |
| L-06 | Le libellé « Contestée » s’affiche aux deux parties tant que le litige n’est pas résolu | Tests unitaires, E2E | En place |
| L-07 | Délais de réponse et procédure d’appel | — | À définir (non fixés) |

## Commerçant (lot E)

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| M-01 | Un commerçant N2 crée une vente (montant, détail) et affiche un QR de présentation renouvelé en continu, à usage unique | SQL, E2E | Partiel : serveur en place |
| M-02 | Le QR ne contient aucun lien ; seule l’application DiasPay le reconnaît | Revue, Téléphone | Partiel |
| M-03 | Le client scanne depuis l’application ; il voit le nom du commerçant et le montant venant du serveur avant de décider | E2E, Téléphone | À construire |
| M-04 | Scanner ne déclenche jamais de paiement : le client paie comme pour toute demande (biométrie, devis) | Contrat | En place côté serveur |
| M-05 | Si un payeur a été désigné par son numéro, seul le titulaire de ce numéro peut prendre la demande ; un autre porteur reçoit une réponse nulle | SQL | En place |
| M-06 | Un QR expiré ou déjà utilisé est refusé, et le commerçant en affiche aussitôt un nouveau | SQL, E2E | Partiel |
| M-07 | La saisie manuelle d’une référence est refusée en paiement direct | SQL | En place |
| M-08 | Le commerçant voit la vente payée et le client reçoit son reçu | E2E | À construire |

## Témoins (lot F)

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| W-01 | Le payeur désigne un témoin par son numéro ; le demandeur peut en solliciter un, mais seulement parmi des personnes approuvées par le payeur | SQL, E2E | À construire |
| W-02 | Le témoin a une identité vérifiée et donne son consentement explicite avant de déclarer | SQL | À construire |
| W-03 | Le témoin déclare l’absence de conflit d’intérêts ; un lien avec le demandeur peut être signalé | SQL, E2E | À construire |
| W-04 | Le témoin confirme, confirme en partie, signale une anomalie ou refuse, et peut joindre ses propres pièces | Contrat, E2E | À construire |
| W-05 | La déclaration est toujours présentée comme une déclaration, jamais comme une certification | Revue | À construire |
| W-06 | Si le payeur l’a demandé, le paiement attend la déclaration du témoin | SQL | À construire |
| W-07 | Le témoin ne voit que la demande et les pièces utiles à sa déclaration, chaque ouverture journalisée | SQL | À construire |

## Bureau de contrôle

| Id | Critère | Preuve | État |
| --- | --- | --- | --- |
| B-01 | L’accès exige l’e-mail, le mot de passe et le code d’une application d’authentification, quand le second facteur est imposé (obligatoire en production) | SQL, Playwright | En place ; réglage à activer en production |
| B-02 | La file de revue ne contient que les opérations soumises à une revue de risque ; la décision exige la case « montant vérifié » et un motif en cas de refus | SQL, Playwright | En place |
| B-03 | Chaque ouverture de pièce par un agent dure peu et est journalisée | SQL | En place |
| B-04 | Un validateur suspend une opération signalée ; tant qu’elle est suspendue, aucun paiement ni libération n’a lieu | SQL | En place côté serveur ; écran des signalements à construire |
| B-05 | Le journal d’audit se lit, se vérifie (chaîne intacte ou rompue) et s’exporte | SQL, Playwright | En place |
| B-06 | Les enrôlements N2 et N3 se décident depuis une file dédiée | Playwright | À construire (N2 au lot B) |
| B-07 | Le bureau n’est jamais déployé ni utilisé en production avec le mode simulé actif | Revue (script de préparation) | En place |

## Conditions de lancement du pilote

**Le pilote s’ouvre à de vrais utilisateurs quand tous les critères de son périmètre sont « En place » et vérifiés sur téléphone, et que les conditions externes ci-dessous sont réunies.**

- [ ] Tous les critères transversaux (T) et ceux des domaines C, V, D, P, S, L, M, W et B du périmètre validé du pilote, vérifiés sur iPhone et sur Android.
- [ ] Paiement réel testé de bout en bout dans le bac à sable de TrustPayWay, puis en production avec de petits montants.
- [ ] Plafonds par niveau, barème des frais et durées fixés et saisis.
- [ ] Mode simulé désactivé, second facteur du personnel imposé, simulateur absent du build (script de préparation de la production sans alerte).
- [ ] Partenaire de vérification d’identité branché ; fournisseurs SMS et e-mail en production.
- [ ] Avis de l’atelier juridique : agrément, KYC et lutte anti-blanchiment, données de santé, durées de conservation, consentements.

### Points à valider

- [ ] Cette liste comme définition de « fait » pour chaque lot et pour le pilote.
- [ ] La vérification sur téléphone obligatoire avant de déclarer un critère acquis.

### Sources

Livrables validés 1, 4, 5, 6, 7, 8 et 9 · Canevas de l’application cible · Cahier d’extension fonctionnelle de DiasPayQR (§5.1 à §5.4, §6) · Comptes rendus des lots X-C et A.
