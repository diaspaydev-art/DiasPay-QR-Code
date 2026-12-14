# Déploiement du bureau de contrôle sur Vercel (préproduction protégée)

Pas à pas pour mettre `apps/web` en ligne sur Vercel. Aucune valeur secrète ne figure ici : les valeurs se lisent dans
le tableau de bord de Supabase et se saisissent uniquement dans Vercel.

**Décision du 13 décembre 2026 (DEP-1, révisable)** : première mise en ligne en **préproduction protégée**, sur l’unique
base Supabase, qui est la base de test (comptes d’agents de test, mode simulé actif). L’accès est réservé à l’équipe par
la protection de Vercel. Une base de production distincte sera créée avant tout accès d’un tiers (§6).

Ce que le dépôt fixe déjà, sans réglage dans Vercel :

| Fichier | Contenu |
|---|---|
| `apps/web/vercel.json` | région des fonctions `pdx1` |
| `package.json` (racine) | `packageManager` `pnpm@9.12.0`, `engines.node` `22.x` |
| `apps/web/package.json` | `engines.node` `22.x` (lu par Vercel dans le Root Directory) |
| `turbo.json` | tâche `build` : sorties `.next/**`, variables `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` dans l’empreinte du cache |
| `apps/web/next.config.ts` | en-têtes de sécurité et `X-Robots-Tag: noindex, nofollow` sur toutes les réponses ; `next build` s’arrête si une variable manque |
| `apps/web/src/proxy.ts` | CSP à nonce, session, règles d’accès, `Cache-Control: private, no-store` |

## 1. Projet Vercel

1. Vercel → **Add New… → Project** → importer le dépôt GitHub `DiasPay`.
2. **Root Directory** : `apps/web`. Laisser cochée l’inclusion des fichiers hors du Root Directory (paquets
   `packages/*` du monorepo).
3. **Framework Preset** : Next.js (détecté seul).
4. **Commandes** : laisser les valeurs détectées.
   - **Install Command** : détectée par Vercel (`pnpm install`, d’après `pnpm-lock.yaml`, format 9).
   - **Build Command** : `turbo run build` ; le filtre `@diaspay/web` est déduit du Root Directory (vérifié en local :
     `cd apps/web && pnpm exec turbo build` ne construit que le bureau).
   - **Output Directory** : par défaut (`.next`).
5. **Node.js Version** : rien à régler. `engines.node` (`22.x`) prime sur le réglage du projet : Vercel reste sur la
   dernière version 22, sans passer seul à une version majeure non testée. Minimum : Node 22 (supabase-js 2.119) ; un
   passage à une autre version majeure se décide et se teste avant de changer `engines`.
6. **Branche de production** : `main` (Settings → Environments → Production → Branch Tracking). Les autres branches
   donnent des déploiements *Preview*.
7. **Ignored Build Step** (facultatif) : `npx turbo-ignore --fallback=HEAD^1`, pour ne pas reconstruire le bureau quand
   seule l’application mobile change.

## 2. Variables (Settings → Environment Variables)

Deux variables, ni plus ni moins. Elles sont **intégrées au build** : après un changement, redéployer.

| Nom | Côté | Lue | Production | Preview | Où trouver la valeur |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | navigateur et serveur | au build (intégrée), et par le proxy à chaque requête | oui | oui | Supabase → Project Settings → API → **Project URL** (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | navigateur et serveur | idem | oui | oui | Supabase → Project Settings → API Keys → **clé publique** (`sb_publishable_…`, ou l’ancienne clé `anon`) |

- **Jamais** la clé secrète (`sb_secret_…`) ni la clé `service_role` : le bureau n’en a pas besoin, ni côté navigateur ni
  côté serveur. Le build s’arrête s’il en reçoit une (`apps/web/src/lib/buildEnv.ts`), avant qu’elle soit intégrée aux
  fichiers publics.
- Variable absente, vide ou adresse invalide : le build échoue avec le message « Build du bureau de contrôle arrêté :
  configuration incomplète », suivi de la liste des variables en cause.
- Tant que la base de test est la seule base, Production et Preview reçoivent les mêmes valeurs.
- `NODE_ENV` est posé par Next.js ; aucune autre variable n’est lue par le bureau.

## 3. Région `pdx1`

`apps/web/vercel.json` fixe `"regions": ["pdx1"]` (Portland, AWS us-west-2), la région de la base Supabase. Chaque page
du personnel interroge la base plusieurs fois par requête : des fonctions dans la même région évitent un aller-retour
transcontinental à chaque requête. Une seule région suffit (offre Hobby : une seule région ; Pro : jusqu’à 5).

Limite connue : d’après la documentation Vercel (« Configuring function regions »), le proxy de Next.js (Routing
Middleware) est déployé dans toutes les régions, quel que soit ce réglage. Ses appels à Supabase (session, rôle,
exigence du second facteur) partent donc de la région la plus proche du visiteur. Rien à régler ; à mesurer si les pages
semblent lentes.

## 4. Protection de l’accès

Tant que la base de test est utilisée (comptes d’agents de test au mot de passe partagé, second facteur non exigé) :

1. Settings → **Deployment Protection** → **Vercel Authentication** : activé, portée **All Deployments** (Production et
   Preview). **C’est le réglage obligatoire.** « Standard Protection » ne suffit pas : elle laisse le domaine de
   production ouvert. Sur l’offre Hobby (compte actuel), « All Deployments » est incluse (journal des changements de
   Vercel, 9 septembre 2026).
   - La protection par mot de passe de déploiement (*Password Protection*) n’existe pas sur l’offre Hobby : ne pas la
     chercher, Vercel Authentication suffit.
2. Ne pas activer « Protection Bypass for Automation » sans besoin ; si elle l’est (tests automatiques), le secret reste
   dans Vercel et ne s’écrit nulle part.
3. **Accès ponctuel pour une démonstration** : par l’**unique lien de partage** (*Shareable Link*, bouton *Share* du
   déploiement), seul moyen d’accès ponctuel sur l’offre Hobby.
   - Le lien donne accès sans compte Vercel : le transmettre à la seule personne concernée, ne jamais le publier.
   - **Le révoquer après usage** (même bouton *Share*), puis vérifier qu’il ne donne plus accès.
   - La personne se connecte ensuite au bureau avec un compte du personnel, comme en local.
4. **Ne pas lancer la suite Playwright** contre ce projet pendant une démonstration : un test passe quelques secondes
   `require_staff_mfa` à `'true'` (`docs/backoffice.md`, Tests de bout en bout).

**Barre d’outils Vercel** : la CSP stricte du bureau (scripts et styles avec nonce, `connect-src` limité à Supabase) bloque
la barre d’outils et les commentaires de Vercel (`vercel.live`). La CSP **n’est pas relâchée** pour elle : la
désactiver plutôt (Project Settings → General → Vercel Toolbar → *Off* pour Preview et Production), ce qui évite aussi
des violations de CSP dans la console.

## 5. Supabase

- **Aucune adresse de redirection n’est nécessaire.** Le bureau se connecte par mot de passe puis code TOTP, et la
  réinitialisation du mot de passe se fait **par code** (`resetPasswordForEmail`, puis `verifyOtp` de type `recovery`) :
  le modèle d’e-mail `supabase/templates/recovery.html` ne contient aucun lien. Il n’existe pas de route `/auth/confirm`.
- **Site URL** (Authentication → URL Configuration) : rien à changer pour le bureau. Elle n’apparaît dans aucun e-mail
  de DiasPay (codes seuls) et sert aussi à l’application mobile. Le jour d’un domaine personnalisé, on pourra y mettre
  son adresse, sans effet sur la connexion.
- **CSP** : seule l’origine de `NEXT_PUBLIC_SUPABASE_URL` (`https://` et `wss://`) est autorisée ; rien ne dépend du
  domaine Vercel.

## 6. Avant tout accès d’un tiers (à cocher)

- [ ] Base de production distincte créée, migrations appliquées, variables de Production de Vercel pointées vers elle
      (Preview reste sur la base de test).
- [ ] `require_staff_mfa = 'true'` sur la base de production, TOTP activé dans Supabase Auth (liste de contrôle, point 17).
- [ ] Aucun compte d’agent de test : `seed-staff.sql` jamais exécuté, comptes du personnel nominatifs (point 18).
- [ ] `mock_mode` selon l’état des partenaires (`'false'` dès qu’un partenaire réel est branché ; le badge « Bac à
      sable » suit ce réglage).
- [ ] Clé publique de production dans Vercel ; contrôle de `.next/static` vert (point 19).
- [ ] Protection de Vercel revue : retirer la protection du domaine de production seulement après ces points.
- [ ] Liste de contrôle `docs/release-checklist.md` (points 17 à 24 et section « Déploiement sur Vercel »).

## 7. Après un déploiement

- `curl -sI https://<déploiement>/connexion` (avec un accès autorisé) : CSP à nonce, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store`.
- Se connecter avec un compte du personnel ; badge « Bac à sable » visible tant que `mock_mode = 'true'`.

## 8. Revenir en arrière

- Tableau de bord du projet → tuile **Production Deployment** → **Instant Rollback** → choisir le déploiement →
  **Confirm Rollback**. Ou onglet Deployments → menu ⋮ du déploiement → **Instant Rollback**.
- Offre Hobby : seulement le déploiement de production précédent ; Pro : n’importe quel déploiement éligible.
- Le retour en arrière reprend le build précédent **avec ses variables** (intégrées au build) : un changement de variable
  ne s’annule pas ainsi, il faut corriger la variable et redéployer.
- Après un retour en arrière, l’attribution automatique du domaine de production est suspendue : la rétablir par
  **Manage** sur la tuile (ou promouvoir un déploiement) une fois la correction déployée.
