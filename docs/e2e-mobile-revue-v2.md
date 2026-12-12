# Bout en bout mobile : revue des étapes 16 à 49 après la refonte v2

Revue du 12 décembre 2026 (T9g) : chaque étape de `scripts/e2e-supabase.mjs` à partir de la 16, numérotée dans l’ordre des appels `step(…)`. Pour chaque étape, ce que le script attend, ce que l’interface v2 affiche et ce qui a été corrigé.

**Comment c’est vérifié**
- **Sim.** : écran ouvert dans l’export web de démonstration (`EXPO_PUBLIC_API=mock`), sur 390 × 844, avec le même contrôle que le script (élément au premier plan, sans défilement sauf `seeBelow`).
- **Code** : écran que le simulateur ne peut pas atteindre (confirmation par code, échec du partenaire, QR injecté, temps réel du commerçant, connexion par e-mail). Le texte et sa place ont été vérifiés dans le composant.

Le bouton « Retour » est maintenant fixe en haut de tout écran qui n’est pas un onglet principal (T9g, décision V2-11). Les boucles « Retour jusqu’aux onglets » des étapes 16, 19, 21, 24 et 43 en dépendent.

| Étape | Attendu par le script | Interface v2 | Vérifié | Correction |
|---|---|---|---|---|
| 16. Alertes, tout marquer lu | « Retour » au premier plan jusqu’à « Alertes » ; « Tout marquer lu » | Le « Retour » de l’espace de vérification défilait avec le contenu ; le script avait fait défiler cet écran à l’étape 10, et il gardait cette position | Sim. (suivi de contestation → opération → demande → accueil) | **Interface** : en-tête fixe pour tous les écrans hors onglets (`Screen`) |
| 17. Question au demandeur | Alerte « … vous adresse une demande de paiement » ; « Demande de paiement » ; « Demandeur » ; « Question » ; « Envoyer la question » ; « Votre question » ; « Informations complémentaires demandées » | Identique ; l’état apparaît en pastille d’en-tête | Sim. | Aucune |
| 18. Refus avec motif | « Refuser » ; « Le montant ne correspond pas » ; « Refuser la demande » ; « Refuser définitivement ? » ; « Rejetée » | Identique | Sim. | Aucune |
| 19. Échec du partenaire | « Accepter et payer » ; « Total débité » ; bouton « Payer … » ; bouton de confirmation ; « Le paiement n’a pas abouti » | Bouton de confirmation : « Confirmer avec le code du téléphone » (libellé changé en T4) | Code | **Script** (T9f) : libellé de confirmation |
| 20. Nouvel essai | « Réessayer » ; « Total débité » ; « Payer … » ; « Confirmer avec le code du téléphone » ; « Demande payée » | Identique ; « Réessayer » dans le pied | Code | Aucune |
| 21. Tableau de bord, question mise en avant | Onglets « Transactions », « Envoyées » ; filtre « … À traiter » ; « Informations complémentaires demandées » ; ligne « Bailleur E2E » ou « Loyer E2E » ; texte de la question | Filtres en tuiles (« 0 À traiter ») ; question dans un encadré sous les informations, visible | Sim. (filtres, ligne, fiche) ; code (encadré) | Aucune |
| 22. Réponse avec une pièce | Bouton « Répondre à … » ; « Votre réponse » ; « Joindre une pièce (facultatif) » ; « Ajoutée » ; « Envoyer la réponse » ; « Soumise » | Identique ; « Répondre à … » dans le pied | Code | Aucune |
| 23. Annulation | « Annuler la demande » ; « Annuler cette demande ? » ; « Annulée » | Identique ; « Annuler la demande » dans le pied | Sim. (bouton) ; code (feuille) | Aucune |
| 24. Échéancier consolidé | Filtre « … En cours » ; ligne « Scolarité E2E » ; « Voir l’échéancier (3 échéances) » ; « Total », « Payé », « Restant », « Programmée » | « Total » manquait (seulement « / 450 000 FCFA ») | Sim. | **Interface** (T9f) : « Total : … · Restant : … » |
| 25. Profil, langue, sécurité | Numéro ; « Langue » ; « English » ; « OK » ; « Language » ; « Français » ; « code de secours » ; « Sécurité » ; « Retour » | Identique | Sim. | Aucune |
| 26. Hors connexion | « Toutes » ; « Hors connexion · dernières données connues » ; « À payer par vous » | Bandeau inchangé (`ui/states.tsx`) | Code (le simulateur n’utilise pas le réseau) ; Sim. (liste) | Aucune |
| 27. Prestataire N2 : nouvelle demande | « Continuer avec mon numéro » ; « Envoyer au payeur » ; champs « Élève ou bénéficiaire », « Objet », « Montant (FCFA) », « Téléphone du payeur » ; « Joindre : … » ; « Ajoutée » ; « Demande envoyée » | Identique ; l’écran de fin a maintenant un « Retour » vers l’accueil | Sim. | Aucune pour le script |
| 28. Identité vérifiée du prestataire | Contrôle par l’API (`payer_request_view`) | Sans objet | API | Aucune |
| 29. Accueil du prestataire | « Nouvelle vente » | Identique | Sim. | Aucune |
| 30. Nouvelle vente, QR | « Le client verra votre nom et ce montant » ; « Montant (FCFA) » ; « Détail » ; « Afficher le QR » ; « Montrez ce QR au client » ; « usage unique » ; « Ce QR ne contient aucun lien » ; QR nommé « QR de présentation de la vente … » | Identique ; « Retour » de l’en-tête bleu nuit maintenant fixe | Sim. | Aucune pour le script |
| 31. Lecteur du client, QR étranger | Bouton nommé « Scanner un QR » ; « Seuls les QR DiasPayQR sont reconnus » ; aucun champ ; « Ce QR n’est pas un QR DiasPayQR de paiement en magasin. » ; « Scanner de nouveau » | Le nom explicite « Scanner un QR » manquait sur l’accès rapide ; la croix du lecteur s’appelait « Fermer » | Sim. (lecteur) ; code (message) | **Interface** (T9f) : nom accessible de l’accès rapide ; (T9g) : retour « Retour » au lieu de « Fermer » |
| 32. QR pris en charge | « Paiement en magasin » ; détail ; nom du commerçant ; « ils viennent du serveur DiasPayQR, pas du QR » | Identique (carte d’en-tête, encadré) | Code | Aucune |
| 33. Commerçant : client a scanné | « Le client a scanné le QR » | Titre de l’en-tête bleu nuit | Code | Aucune |
| 34. Paiement du client, reçu | « Payer … » ; « Total débité » ; « Confirmez le paiement » ; « Confirmer avec le code du téléphone » ; « Demande payée » ; « Voir le reçu » ; détail | Identique | Sim. (devis) ; code (suite) | Aucune |
| 35. Commerçant : vente payée | « Vente payée » ; « reçu envoyé au client » | Identique ; écran de fin avec « Retour » | Code | Aucune pour le script |
| 36. QR déjà utilisé | « Ce QR a déjà été utilisé. » ; « Scanner de nouveau » | Identique | Code | Aucune |
| 37. QR expiré | « Ce QR a expiré. » | Identique | Code | Aucune |
| 38. Refus par le client | « Nouvelle vente » ; « Refuser » ; « Vente refusée. Le commerçant en est informé. » ; « Refusée par le client » ; « Refaire la vente » ; détail repris | Identique | Code ; Sim. (écrans de vente) | Aucune |
| 39. Payeur : ajouter un témoin | « Témoin » ; « Facultatif. … » ; « Ajouter un témoin » ; « Un témoin confirme … » ; champs ; « Inviter le témoin » ; refus de soi-même ; « Invité, pas encore de réponse » ; « Le paiement attend … » ; « Accepter et payer » inactif | L’état du témoin était sous le pied fixe | Sim. | **Interface** (T9f) : défilement jusqu’à la carte après l’invitation |
| 40. Témoin : invitation | « Alertes » ; « Invitation à témoigner » ; « vous demande d’être témoin » ; objet ; établissement ; pas de « Pièces de la demande » ; « Accepter et déclarer » inactif ; deux cases ; « Lequel ? (facultatif) » ; « Votre déclaration » | Identique ; la case de consentement reste au premier plan après l’ouverture du champ | Sim. | Aucune |
| 41. Témoin : anomalie | « Je signale une anomalie » ; « Ce que j’ai constaté » ; « Joindre une photo ou un document » ; « Retirer … » ; « Envoyer ma déclaration » ; « Déclaration envoyée : vous signalez une anomalie. » ; « Pièces de la demande » | Identique (« Pièces de la demande » si la demande a des pièces) | Sim. | Aucune |
| 42. Payeur : bandeau du témoin | Bouton « Réponse de votre témoin. … » en haut, avec « Signale une anomalie » et « Lien déclaré : Voisin de la famille » ; appui → citation | Identique | Sim. | Aucune |
| 43. Payeur : déclaration lue | « Déclarations de témoins » ; « Signale une anomalie » ; puis en défilant : lien déclaré, citation, « pas une certification » ; « Accepter et payer » actif | Identique | Sim. | Aucune |
| 44. Connexion par e-mail | « Se connecter » ; « E-mail » ; choix « Se connecter » ; « Adresse e-mail » ; « Mot de passe » ; « Adresse ou mot de passe incorrect. » ; « Ajoutez votre numéro de téléphone » ; « Étape 1 sur 3 » | Identique | Sim. (écran de connexion) ; code (suite) | Aucune |
| 45. Numéro, puis profil | « Code de vérification » ; « Chiffre 1 sur 6 » ; « Valider » ; « Votre profil » ; « Étape 2 sur 3 » | Identique ; en-tête du profil fixe | Code | Aucune |
| 46. Vérification N1 | « Votre compte est prêt » ; « Vérifier mon identité » ; « Particulier » ; « Passer au niveau N1 » ; « Votre pièce d’identité » ; « Recto : » / « Verso : » ; « Photo prise » ; « Prendre le selfie » ; « Vérifiez avant d’envoyer » ; case ; « Envoyer pour vérification » ; « Votre identité est vérifiée » | Identique ; écrans de fin avec « Retour » | Code | Aucune pour le script |
| 47. Garde de publication | Contenu des exports | Sans objet | Script | Aucune |
| 48. Build de production sans configuration | « Build non conforme » ; « EXPO_PUBLIC_API est absente » | Identique | Code | Aucune |
| 49. Build interne sans configuration | « Configuration manquante » ; « EXPO_PUBLIC_API » | Identique | Code | Aucune |
