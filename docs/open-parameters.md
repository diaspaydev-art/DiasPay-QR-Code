# Paramètres ouverts (à ne pas inventer)

Les valeurs ci-dessous ne sont pas fournies par le client, le partenaire de paiement ou le conseil juridique. Elles existent comme **réglages sans valeur par défaut inventée** : tant qu’un réglage manque, la fonction concernée refuse par prudence, ou bien la fonctionnalité reste inactive. Une valeur de développement, quand il y en a une, est posée seulement si `mock_mode = 'true'` et marquée comme telle. Source : `docs/specs/modele-cible-v2.md`, section 6.

| # | Paramètre | Où | Sans valeur | Valeur de développement | À fournir par |
|---|---|---|---|---|---|
| 1 | Plafonds par niveau d’enrôlement et devise (par paiement, jour, mois), et période (civile UTC aujourd’hui, ou glissante) | `enrolment_limits` (0020) ; réglage `limits_when_missing` | `LIMITS_NOT_CONFIGURED` : paiement refusé (REFUSE par défaut) | lignes `dev_only` sans aucun plafond (valeurs nulles), mock_mode seulement | client, partenaire, conseil juridique |
| 2 | Durée de vie du QR de présentation d’une vente (lot E : renouvelé automatiquement à l’expiration par l’écran du commerçant, usage unique) | `app_config.presentation_token_ttl_seconds` | `issue_presentation_token` et `create_sale` répondent `NOT_CONFIGURED` : aucune vente | `90` s (mock_mode, posé par 0016 ; simulateur : option `presentationTtlSeconds`, 90 par défaut) | client (après essais en magasin) |
| 3 | Durée d’expiration d’une demande soumise, par type de besoin | `request_modules.request_expiry_days` | aucune expiration (`expires_at` vide) ; en `DIRECT`, le TrustToken de la demande n’expire pas non plus (il en hérite dès qu’une durée est fixée, Xc-7) | — | client |
| 4 | Seuil du mode `RISK_BASED` (montant, par devise) | `app_config.risk_review_threshold` (JSON, par exemple `{"XAF": 1000000}`) | revue par le bureau (`THRESHOLD_NOT_CONFIGURED`) | — | bureau de contrôle |
| 5 | Rétrofacturation : délais et recours selon le rail (carte, mobile money) | conditions générales ; plan de comptes (`docs/specs/ledger.md`) | remboursement manuel par un administrateur seulement | — | partenaire, conseil juridique |
| 6 | Durées de conservation des données (santé en particulier), et pièces d’identité de l’enrôlement | `request_modules.retention_days` (0022) ; `enrolment_documents` (0020) | conservation sans purge automatique (colonne vide) | — | atelier juridique |
| 7 | Disponibilité des cotations de change auprès du partenaire | `fx_quotes` (0021) ; taux du simulateur `simulated_fx_rates` | devise de la demande seulement ; autre devise : `QUOTE_UNAVAILABLE` (aucun taux inventé) | parité fixe EUR/XAF 655,957 seulement, devis marqué `simulated` (mock_mode) | partenaire |
| 8 | Durée de vie d’un devis (« expiration courte ») | `app_config.fx_quote_ttl_seconds` | `get_quote` répond `NOT_CONFIGURED` : aucun paiement | `300` (mock_mode, posé par 0021) | partenaire, essais |
| 9 | Frais : barème par poste (service, change, moyen de paiement), payeur des frais, arrondi | `app_config.fee_schedule` (JSON en points de base : `serviceBps`, `fxBps`, `methodBps` par moyen) | lot C (0043) : chaque frais absent et le total s’affichent « À fixer » (`null`, jamais 0) ; hors `mock_mode`, paiement refusé (`FEES_NOT_CONFIGURED`) | aucun barème ; débit sans frais marqué `dev_only` (`devOnlyTotalMinor`) en `mock_mode` | client, partenaire |
| 10 | Texte du consentement au traitement des pièces (DiasPay et son partenaire de vérification), par langue | `consent_texts` (0038), version `identite-2026-11-21` ; `IDENTITY_CONSENT` (`@diaspay/domain`) | — (texte posé par le lot B d’après la maquette F2-04) | — | conseil juridique (validation du texte ; une nouvelle rédaction = nouvelle version) |
| 11 | Validité du code reçu par e-mail ; délai avant un nouvel envoi | `supabase/config.toml` : `otp_expiry` (3 600 s, valeur par défaut de Supabase, non choisie), `max_frequency` (60 s, aligné sur le minuteur de l’application) | — | — | client, sécurité |
| 12 | Formats officiels du RCCM et du NIU | `_check_enrolment_data` (0040), `checkBusinessData` (`@diaspay/domain`) | forme prudente seulement : 3 à 40 caractères (lettres, chiffres, espace, « / », « . », « - ») | — | client, conseil juridique |
| 13 | Types d’activité d’un dossier N2 | `businessType` : `COMMERCE`, `SERVICE_PROVIDER` (repris de la maquette W-03) | — | — | client |
| 14 | Nombre d’e-mails d’authentification par heure, et service d’e-mail de production | `[auth.rate_limit] email_sent` (30, défaut de Supabase avec un SMTP personnalisé, développement) ; `[auth.email.smtp]` (Brevo) | — | 30 (développement) | client (volume attendu), exploitation |
| 15 | Moyens de paiement proposés, par devise débitée | `app_config.payment_methods` (JSON, 0043), lu par `payment_methods()` | aucun moyen : `PAYMENT_METHOD_UNAVAILABLE` | carte, compte à l’étranger, mobile money pour XAF, EUR et USD (`dev_only`, mock_mode) | partenaire (TrustPayWay) |
| 16 | Seuil de l’authentification renforcée (code SMS récent), par devise | `app_config.step_up_threshold` (JSON, 0046) | mécanisme inactif : aucun changement de comportement | — (absent, même en développement) | client, conseil juridique |
| 17 | Fenêtre de « code récent » de l’authentification renforcée | `app_config.step_up_window_seconds` (0046, 0047) | sans seuil : sans effet ; seuil défini sans fenêtre : `NOT_CONFIGURED` | `300` (mock_mode) | client, partenaire |
| 18 | Délai de réponse d’un témoin (lot F : invitation, puis déclaration) | aucun réglage : à créer quand la valeur sera fournie | aucune expiration : l’invitation reste ouverte tant que la demande attend sa décision ; le payeur peut retirer le témoin ou ne plus l’attendre (décision F-5) | — | client |
| 19 | Texte du consentement du témoin (`WITNESS_DECLARATION`, version `temoin-2026-11-22`, français et anglais) | `consent_texts` (0054) ; `WITNESS_CONSENT_TEXT` (`@diaspay/domain`) | texte provisoire repris de la maquette, en vigueur en développement ; une version validée se publie sous un nouveau numéro, l’ancienne ne change pas (décision F-6) | texte provisoire | conseil juridique |
| 20 | Longueur minimale des mots de passe en production (comptes par e-mail ; le bureau impose 12 caractères à la réinitialisation du personnel) | Supabase Auth `minimum_password_length` (`supabase/config.toml` en développement) et `app_config.password_min_length` (0036), toujours égaux | valeur du projet Supabase (6 par défaut de Supabase) : à ne pas laisser en production | `10` (lot B, écrans validés) | client, sécurité |

## Décisions de configuration également en attente

| Réglage | Valeur actuelle | Remarque |
|---|---|---|
| `eqr_image_enabled` | `false` | QR retiré du parcours par défaut (DIRECT) ; à décider pour CONDITIONAL |
| `request_modules.platform_review` | `NEVER` partout (K2) | `ALWAYS` ou `RISK_BASED` par module, si le bureau le demande |
| `request_modules.settlement_mode` | DIRECT (vague 1), CONDITIONAL (vague 2) | séquestre en phases 2 et 3 (K1) |
| `app_config.payment_provider` | `SIMULATED` | TrustPayWay quand l’adaptateur réel existera |
| `app_config.kyc_simulated_result` | `APPROVED` (mock_mode seulement, **dev_only**) | résultat de l’adaptateur KYC simulé : `APPROVED`, `REJECTED`, `REVIEW` ou `RESUBMIT_BACK` (lot B : verso à reprendre) ; absent en production, où l’adaptateur réel (à choisir) appelle `apply_kyc_result` (`scripts/prod-readiness.sql` le signale) |
| `app_config.require_phone` | `true` (lot B, 0036) | numéro vérifié exigé pour agir comme partie ; `false` seulement après la réponse du Dr sur K3 (décision B-1) |
| `app_config.password_min_length` | `10` (lot B, 0036) | doit rester égal à `minimum_password_length` de `supabase/config.toml` |
| `app_config.limits_when_missing` | absent (REFUSE) | ALLOW seulement par décision explicite (ligne 1) |
| `app_config.sim_payment_scenario`, `sim_payment_delay_seconds`, `sim_payment_late_seconds` | `SUCCESS`, `5`, `60` (mock_mode seulement, 0033) | simulateur du partenaire côté serveur (lot A, `docs/supabase-setup.md` §10) ; absents en production |
| `app_config.dashboard_timezone` | `Africa/Douala` (refonte v2, 0059) | fuseau du découpage par jour du tableau de bord du bureau ; nom inconnu de PostgreSQL : repli sur `Africa/Douala` |
| `app_config.dashboard_max_days` | `92` (0059) | plafond de la période d’un tableau de bord (`PERIOD_INVALID` au-delà) ; par défaut, les 14 derniers jours |
| `app_config.dashboard_chain_check_max` | `200` (0059) | nombre maximal d’opérations dont la chaîne du journal est vérifiée par `bo_dashboard_services` (le plafond s’affiche à côté du résultat) |
