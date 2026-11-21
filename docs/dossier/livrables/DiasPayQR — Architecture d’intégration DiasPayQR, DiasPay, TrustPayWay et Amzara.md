# DiasPayQR — Architecture d’intégration DiasPayQR, DiasPay, TrustPayWay et Amzara

Nov 21, 2026 · @jb.nzudie

## Objet et statut

Ce document répond au livrable 9 de la section 7 du cahier d’extension (« l’architecture d’intégration DiasPayQR – DiasPay – TrustPayWay – Amzara »). **Validé provisoirement par le Dr Dongmo et Jean-Baptiste Nzudie le 21 novembre 2026, en attendant les retours de TrustPayWay et d’Amzara.** Elle décrit ce qui existe au 21 novembre 2026 (`main`, étiquette `lot-a`, migrations 0001 à 0035) et propose le contrat d’échange avec TrustPayWay ; ce contrat reste à confirmer avec le partenaire, dont la documentation n’a pas encore été transmise.

Il sert aussi de base aux premiers échanges avec TrustPayWay : la dernière section liste les questions à leur poser.

Sources : cahier d’extension (cas 2 C du message du Dr, §5.2, §5.4, cas 5, 13, 15, points essentiels), dossier institutionnel (DiasPay, Trust Operating System), réponses écrites aux questions K1, K7, K10 et K12, dépôt DiasPay (`docs/decisions.md`, migrations 0010, 0021, 0033).

## En bref

**DiasPayQR décide de ce qui peut être payé, et pourquoi ; TrustPayWay exécute le paiement ; Amzara ouvre les moyens de paiement internationaux. DiasPay ne détient jamais les fonds.** C’est le partage fixé par le Dr \[Message, cas 2 C\].

| Acteur | Son rôle, en une phrase |
| --- | --- |
| **DiasPayQR** | Crée, documente, authentifie et fait vérifier les demandes de paiement (TrustToken, DiasPay Link, justificatifs, décision du payeur) |
| **DiasPay** | L’environnement où tout cela se passe : l’application mobile, le bureau de contrôle, le serveur et le journal financier |
| **TrustPayWay** | La passerelle qui orchestre et exécute le paiement par le moyen choisi : mobile money MTN et Orange, cartes, comptes bancaires locaux |
| **Amzara** | L’infrastructure partenaire, reliée à TrustPayWay, qui permet de payer depuis une carte internationale ou un compte bancaire à l’étranger |

Concrètement, quand le payeur appuie sur « Payer », DiasPay vérifie tout ce qui le concerne (identité, jeton, plafonds, devis), puis **demande** le paiement à TrustPayWay. Le résultat revient sous forme d’un **événement signé** que DiasPay vérifie avant de marquer la demande « payée ». Aucun bouton, aucune personne, pas même un administrateur, ne peut déclarer un paiement à la place du partenaire.

## Le schéma d’ensemble

**Deux flèches seulement traversent la frontière entre DiasPay et TrustPayWay : la demande de paiement, qui part, et l’événement signé, qui revient.** Tout le reste se passe d’un côté ou de l’autre.

&#91;embedded content: architecture d’intégration · phase 1 et arrimage\]

Les applications n’échangent jamais directement avec un partenaire : elles appellent les fonctions contrôlées du serveur DiasPay, qui seul parle à TrustPayWay et au partenaire de vérification d’identité.

## Qui fait quoi, et qui ne le fait jamais

**La frontière la plus importante passe entre la décision et l’argent : DiasPay garde la décision et la preuve, les partenaires gardent les fonds.** Le cahier l’exige pour le séquestre \[Cahier, cas 5\] et le Dr l’a confirmé pour tous les paiements (K1).

| Acteur | Fait | Ne fait jamais |
| --- | --- | --- |
| DiasPayQR (règles, dans DiasPay) | Émet et révoque les TrustToken ; garde les justificatifs et leurs empreintes ; enregistre la décision du payeur ; vérifie identité, niveau, plafonds et devis avant toute demande de paiement | Toucher aux fonds ; marquer une demande payée sans événement signé du partenaire |
| DiasPay (serveur et applications) | Présente la demande au payeur ; demande le paiement au partenaire ; reçoit, vérifie et applique ses événements ; tient le journal financier miroir et le journal d’audit ; notifie les parties | Détenir un solde ; conserver des numéros de carte ou de compte |
| TrustPayWay | Calcule le devis (taux, frais) ; exécute le paiement par le moyen choisi ; verse au bénéficiaire ; envoie un événement signé à chaque changement d’état ; exécute les remboursements ; fournit les relevés de rapprochement | Décider à la place du payeur ; recevoir des justificatifs |
| Amzara | Donne accès aux cartes internationales et aux comptes bancaires étrangers, via TrustPayWay | Échanger directement avec DiasPay (à confirmer) |
| Partenaire habilité au séquestre (phase 2) | Conserve les fonds d’un paiement conditionnel, puis les libère ou les rend sur instruction | — (à désigner ; peut être TrustPayWay si son agrément le permet) |
| Partenaire KYC | Vérifie les pièces d’identité et le selfie, renvoie un résultat | Décider seul d’un niveau N3 (revue humaine du bureau) |

Cette répartition évite aussi à DiasPay une dépendance à un seul prestataire : tout passe par une couche d’adaptation, et un autre partenaire pourrait remplacer TrustPayWay sans toucher aux règles \[Cahier, point essentiel\].

## Ce qui existe aujourd’hui côté DiasPay

**En phase 1, le serveur de DiasPay est Supabase : toutes les règles y sont écrites en base, et les applications ne font qu’appeler des fonctions contrôlées.** Le TrustEngine, prévu en phase 2, reprendra la signature des jetons et l’échange avec les partenaires.

| Composant | Rôle | État |
| --- | --- | --- |
| Application mobile DiasPay (React Native, Expo) | Payeurs, demandeurs, prestataires, commerçants | En place, branchée sur Supabase (lot A) |
| Bureau de contrôle web (Next.js) | Revue, enrôlements, litiges, signalements, journal | En place, non déployé |
| Base PostgreSQL (Supabase) | Règles métier, statuts, droits par ligne, journal d’audit chaîné, journal financier à double entrée | En place |
| Stockage privé | Justificatifs et pièces d’identité, ouverts par autorisation de courte durée, chaque ouverture journalisée | En place |
| Authentification | Numéro et code SMS ; e-mail, Google et Apple au lot B | En place, étendue au lot B |
| Temps réel | Met à jour les écrans quand un statut change | En place |
| Tâches planifiées | Soumission des échéances, expiration, libération des fonds conditionnels, simulateur du partenaire | En place |
| Point d’entrée des événements du partenaire | Reçoit les événements signés de TrustPayWay | **À créer** : aujourd’hui seul le simulateur l’utilise, en interne |
| TrustEngine | Signature réelle des jetons, gestion des clés, adaptateurs des partenaires | Phase 2, non démarré |

**Les ports et adaptateurs.** Les applications ne connaissent pas TrustPayWay : elles parlent à quatre interfaces stables, et chaque partenaire réel y sera branché par un adaptateur.

| Port | Ce qu’il fait | Adaptateur actuel | Adaptateur prévu |
| --- | --- | --- | --- |
| Paiement | Devis, paiement, événements, remboursement | Simulateur côté serveur (même chemin que les vrais événements) | TrustPayWay |
| Vérification d’identité | Pièce, selfie, résultat | Simulé | Partenaire KYC à désigner |
| Journal financier | Écritures miroir des mouvements du partenaire | Interne | Interne, rapproché avec les relevés du partenaire |
| Notifications | Messages externes fixes, sans lien | Alertes dans l’application seulement | Fournisseurs SMS, e-mail, WhatsApp |

## Le contrat d’échange proposé avec TrustPayWay

**Le contrat tient en six opérations demandées par DiasPay et cinq types d’événements envoyés par TrustPayWay.** C’est ce que le simulateur reproduit déjà ; les noms exacts, formats et codes suivront la documentation du partenaire. Rien ici n’est confirmé par TrustPayWay.

### Ce que DiasPay demande

| Opération | Envoyé par DiasPay | Attendu en retour |
| --- | --- | --- |
| Obtenir un devis | Montant et devise de la demande, devise et moyen du payeur | Taux, frais détaillés, total débité, durée de validité, identifiant du devis |
| Lancer un paiement | Identifiant du devis, référence de la tentative, **clé d’idempotence**, bénéficiaire (compte du prestataire chez le partenaire) | Identifiant du paiement chez le partenaire, statut initial |
| Consulter un paiement | Identifiant du paiement | Statut courant (sert de secours si un événement se perd) |
| Rembourser | Paiement d’origine, montant, motif, clé d’idempotence | Identifiant du remboursement, statut |
| Conserver puis libérer ou rendre des fonds (phase 2, mode conditionnel) | Paiement, instruction de libération ou de retour | Statut de la conservation |
| Obtenir un relevé | Période | Liste des mouvements, pour le rapprochement |

### Ce que TrustPayWay envoie

Chaque événement porte un **identifiant unique**, son type, la référence de la tentative, le montant, la devise, l’horodatage, et une **signature** vérifiable par DiasPay.

| Événement | Effet dans DiasPay |
| --- | --- |
| Paiement en attente | La tentative reste en cours ; la demande affiche « Paiement en cours » |
| Paiement confirmé | La tentative est confirmée ; si les contributions atteignent le montant, la demande passe à « payée » ; écriture au journal financier ; jeton révoqué en mode direct |
| Paiement échoué | La tentative échoue ; si aucune autre n’est en cours, la demande redevient « soumise » et le payeur peut réessayer |
| Remboursement exécuté | La demande passe à « remboursée » (partiellement ou totalement) ; contrepassation au journal |
| Fonds libérés ou rendus (phase 2) | État des fonds conservés mis à jour |

### Règles que DiasPay applique à chaque événement (déjà en place)

- **Signature invalide** : l’événement est enregistré, jamais appliqué.
- **Doublon** (même fournisseur, même identifiant) : aucun second effet ; le résultat d’origine est renvoyé.
- **Ordre inversé** : un événement « en attente » reçu après un état final est ignoré ; un événement qui contredit un état final est signalé.
- **Montant différent** de la tentative : refusé et signalé.
- **Demande qui n’attend plus de paiement** (suspendue, annulée, échue) : refusé et signalé.

## Les parcours d’intégration

**Quatre parcours couvrent les échanges : le paiement direct, son échec, le remboursement et, en phase 2, le paiement conditionnel.** Le paiement direct est celui du pilote ; les autres en sont des variantes.

### Paiement direct (pilote)

1. Le payeur appuie sur « Accepter et payer » dans l’espace de vérification ; DiasPay demande un **devis** à TrustPayWay et l’affiche (montant indicatif, taux, frais, total).
2. Le payeur confirme par biométrie ou par le code de son téléphone.
3. DiasPay contrôle : jeton actif, demande non échue, opération non suspendue, plafonds du niveau, devis valide. Puis il crée la tentative avec sa clé d’idempotence et **lance le paiement** chez TrustPayWay.
4. TrustPayWay débite le moyen du payeur (par Amzara pour une carte ou un compte étranger) et verse au bénéficiaire.
5. TrustPayWay envoie l’événement **« paiement confirmé »**, signé. DiasPay le vérifie, l’applique, passe la demande à « payée », écrit au journal financier, révoque le jeton et notifie les deux parties.

### Échec du paiement

À l’étape 5, l’événement est **« paiement échoué »** : la tentative échoue, la demande redevient « soumise », et le payeur peut réessayer avec un nouveau devis. Si aucun événement n’arrive, DiasPay **consulte** le paiement chez le partenaire ; il ne conclut jamais seul.

### Remboursement

1. Un remboursement est décidé, par une médiation ou par accord des parties ; un paiement exécuté n’est jamais annulé automatiquement \[Cahier, cas 16\].
2. DiasPay vérifie qu’il ne dépasse pas « payé moins déjà remboursé », crée une opération de remboursement liée à l’originale et **demande le remboursement** au partenaire (au pilote, l’exécution est manuelle).
3. L’événement **« remboursement exécuté »** passe la demande à « remboursée » et contrepasse l’écriture au journal financier.

### Paiement conditionnel (phase 2)

1. Le paiement est exécuté comme en mode direct, mais les fonds sont **conservés** par le partenaire habilité au lieu d’être versés.
2. Après la livraison, le prestataire scanne le QR de confirmation présenté par le payeur ; ou bien le délai de contestation expire sans litige.
3. DiasPay donne l’instruction de **libérer** les fonds au prestataire ; en cas de litige tranché en faveur du payeur, l’instruction de les **rendre**.

## Sécurité des échanges

**Chaque échange avec un partenaire est authentifié dans les deux sens, rejouable sans effet, et tracé.** Ce sont les exigences 5.2 et 5.4 du cahier : signatures des partenaires, idempotence, webhooks sécurisés, reprise des transactions interrompues.

| Mesure | Sens | État |
| --- | --- | --- |
| Signature de chaque événement reçu, vérifiée avant toute application (le simulateur utilise déjà une signature HMAC-SHA256) | TrustPayWay vers DiasPay | En place pour le simulateur ; schéma réel à confirmer avec le partenaire |
| Fenêtre de validité de l’horodatage et identifiant unique de chaque événement, contre le rejeu | TrustPayWay vers DiasPay | Identifiant unique en place ; fenêtre à fixer avec le partenaire |
| Clé d’idempotence sur chaque demande de paiement et de remboursement | DiasPay vers TrustPayWay | En place côté DiasPay ; à confirmer côté partenaire |
| Authentification de DiasPay auprès du partenaire (clé d’API, certificat client ou jeton) | DiasPay vers TrustPayWay | À définir selon le partenaire |
| Liste des adresses autorisées pour le point d’entrée des événements, si le partenaire la fournit | TrustPayWay vers DiasPay | À définir |
| Secrets hors du dépôt et hors des applications ; aucune clé de service dans un client | Les deux | En place |
| Aucune donnée de carte ni de compte bancaire conservée par DiasPay ; seules des références opaques du partenaire | — | En place par conception |
| Chaque événement reçu, valide ou non, conservé et consultable par le bureau | — | En place |

Le point d’entrée des événements doit être **séparé des applications** et n’accepter que des événements signés ; il sera créé au moment de l’arrimage (Edge Function de Supabase, puis TrustEngine).

## Rapprochement et journal financier

**Le journal financier de DiasPay est un miroir : il ne crée pas d’argent, il reflète ce que le partenaire a exécuté, et il doit toujours pouvoir être rapproché de ses relevés.** C’est le journal à double entrée et le rapprochement automatique demandés par le cahier \[§5.2\].

- **Écritures** : chaque événement appliqué produit des écritures équilibrées (débit et crédit). Un remboursement ne modifie jamais une écriture : il la **contrepasse** par une écriture inverse liée.
- **Rapprochement** : une vue compare les tentatives confirmées et les écritures du journal ; avec les relevés de TrustPayWay, elle comparera aussi ce que le partenaire a réellement exécuté. Tout écart (paiement connu d’un seul côté, montant différent) devient un signalement pour le bureau.
- **Fréquence** : à fixer avec le partenaire, selon la forme de ses relevés (fichier quotidien, API de consultation).
- **Devises** : la devise de la demande fait foi (FCFA au pilote) ; le montant dans la devise du payeur, le taux et les frais viennent du devis du partenaire et sont conservés avec la tentative \[Cahier, cas 13\].
- **Frais** : aucun barème n’a été fourni ; sans barème, aucun frais n’est appliqué en développement, et les écrans affichent « à fixer ».

## Feuille de route de l’intégration

**Trois étapes, sans date : chacune dépend d’un accès que seul le client et ses partenaires peuvent ouvrir.** L’application ne change pas d’une étape à l’autre ; seul l’adaptateur de paiement change.

| Étape | Ce qui se passe | Dépend de | État |
| --- | --- | --- | --- |
| 1. Simulateur | Un simulateur côté serveur joue le rôle de TrustPayWay, par le même chemin que les vrais événements : succès, échec, réponse tardive, doublon, désordre | — | **Fait** (lot A) |
| 2. Arrimage au bac à sable | Adaptateur TrustPayWay ; point d’entrée des événements (Edge Function de Supabase) ; tests de bout en bout avec de faux moyens de paiement ; rapprochement avec les relevés | Documentation et bac à sable de TrustPayWay et d’Amzara ; schéma de signature ; identifiants de test | Bloqué |
| 3. TrustEngine | Signature réelle des TrustToken ; gestion et rotation des clés ; adaptateurs des partenaires déplacés dans un service dédié | Décision de lancer la phase 2 | Non démarré |

La mise en production suppose en plus : un contrat avec TrustPayWay, la désignation du partenaire habilité pour le séquestre (phase 2), les plafonds par niveau, le barème des frais, et l’avis de l’atelier juridique.

## Questions à poser à TrustPayWay et à Amzara

**Quatorze questions, rangées par sujet, à transmettre au premier échange technique.** Chacune débloque une partie précise de l’arrimage.

### Accès et documentation

1. Pouvez-vous transmettre la documentation de l’API et ouvrir un **bac à sable** avec des moyens de paiement de test ?
2. Comment DiasPay s’authentifie-t-il auprès de vous : clé d’API, certificat client, jeton ?
3. Quels environnements existent (test, pré-production, production), et à quelles adresses ?

### Paiements et événements

4. Quels **moyens de paiement** sont disponibles au lancement : MTN Mobile Money, Orange Money, cartes, comptes locaux ; et, par Amzara, quelles cartes et quels pays ?
5. Comment les **événements** sont-ils signés (algorithme, en-têtes, rotation des clés) ? Les renvoyez-vous en cas d’échec, et selon quel calendrier ?
6. Quels **statuts** un paiement peut-il prendre, et lesquels sont définitifs ?
7. Acceptez-vous une **clé d’idempotence** sur les demandes de paiement et de remboursement ?

### Devises, frais et versements

8. Fournissez-vous un **devis ferme** (taux et frais garantis pendant une durée) ? Quelle durée ?
9. Quel est le **barème des frais** par moyen de paiement et par corridor (par exemple EUR vers XAF, USD vers XAF) ?
10. Comment les **bénéficiaires** (écoles, hôpitaux, commerçants) sont-ils enregistrés chez vous pour recevoir les fonds, et sous quel délai les recevront-ils ?

### Remboursements, séquestre et rapprochement

11. Comment se font les **remboursements**, partiels ou totaux, et la rétrofacturation selon chaque moyen ? Quels moyens sont irréversibles ?
12. Pouvez-vous **conserver des fonds** pour un paiement conditionnel (séquestre), ou faut-il un autre partenaire habilité ?
13. Sous quelle forme fournissez-vous les **relevés** pour le rapprochement (fichier, API, fréquence) ?

### Conformité

14. Quelles **limites réglementaires** et quelles vérifications d’identité (KYC, lutte anti-blanchiment) appliquez-vous de votre côté, et lesquelles attendez-vous de DiasPay ?

## Points à valider

**Trois choix d’architecture sont de notre fait ; tout le reste découle des documents du client ou attend la réponse des partenaires.**

- [ ] **Point d’entrée des événements dans Supabase** (Edge Function) pour l’arrimage, avant le TrustEngine, afin de ne pas attendre la phase 2 pour le paiement réel.
- [ ] **Consultation de secours** : si un événement n’arrive pas, DiasPay interroge le partenaire ; il ne conclut jamais seul.
- [ ] **Amzara uniquement à travers TrustPayWay**, sans échange direct avec DiasPay, sauf indication contraire des partenaires.

### Sources

Message du Dr préparant le kickoff (cas 2 C) · Cahier d’extension fonctionnelle de DiasPayQR (cas 5, 13, 15, 16 ; §5.2, §5.4 ; point essentiel sur l’indépendance vis-à-vis d’un prestataire) · Dossier institutionnel Diaspora Business Hub 237 (DiasPay, Trust Operating System) · Réponses écrites du Dr aux questions K1, K7, K10 et K12 · Dépôt DiasPay : migrations 0010, 0021, 0033 ; `docs/decisions.md` (X5-v2, A-2) · Livrables 6, 7 et 8.
