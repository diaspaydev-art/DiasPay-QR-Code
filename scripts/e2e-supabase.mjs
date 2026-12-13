#!/usr/bin/env node
/**
 * Lot A (T7) : test de bout en bout de l’application mobile contre le projet Supabase de développement (pas le simulateur).
 *
 *   pnpm test:e2e:supabase            # construit l’export web (EXPO_PUBLIC_API=supabase), puis parcourt l’application
 *   pnpm test:e2e:supabase --no-build # réutilise l’export précédent
 *
 * Parcours principal : connexion par téléphone et code, création d’un besoin en six étapes (pièce envoyée avec son
 * empreinte), soumission, détail (« Reçue par le payeur »), paiement (« Paiement en cours »), demande « Payée » par le
 * simulateur du partenaire côté serveur (tâche planifiée, mock_mode du projet), reçu. Sans aucun mode démonstration.
 * Lot C : alerte → espace de vérification → pièce consultée ; devis (frais « À fixer »), confirmation, « Paiement en cours »,
 * « Demande payée », reçu « Demandé par » ; demande d’un autre compte (+33 6 39 98 00 12) : question puis refus motivé ;
 * scénario « échec » du simulateur (posé par scripts/db.sh) avec double appui, puis nouvel essai réussi.
 * Puis : écran « Configuration manquante » d’un export sans configuration.
 *
 * - Compte de test réservé aux tests automatisés : +33 6 39 98 00 11 (code fixe), données effacées avant et après
 *   (demo_reset, permis en mock_mode seulement), comme la suite de contrat.
 * - Variables lues dans l’environnement (pnpm test:e2e:supabase les prend dans apps/mobile/.env.local) :
 *   SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY (clé publique). Jamais affichées.
 * - Chrome installé, piloté par playwright-core (aucun navigateur téléchargé ; CHROME_PATH pour un autre exécutable).
 * - Lot B : E2E_STAFF_PASSWORD obligatoire, lu dans l’environnement seulement (comptes de test e-mail créés par
 *   `scripts/db.sh seed-staff` ; lotb.e2e@diaspay.test est remis sans numéro au début de son étape par `scripts/db.sh
 *   reset-account`), connexion par e-mail puis étape du téléphone (+33 6 39 98 00 22, code fixe).
 * - Erreur de fréquence de Supabase (« only request this after N seconds ») : attente du délai puis nouvel essai.
 *   L’inscription avec code reçu par e-mail n’est pas couverte ici : le service d’e-mail de développement ne livre pas
 *   les codes (suite de contrat sur le simulateur).
 * - Lot E : vente en magasin. Le commerçant (compte 12, N2) crée la vente dans l’interface ; le client (compte 11, second
 *   contexte du navigateur) lit le QR par la fonction d’injection des tests (EXPO_PUBLIC_E2E_SCAN, export interne seulement :
 *   aucun champ à l’écran), la référence étant obtenue par l’API du commerçant (le QR affiché n’est pas lu par une caméra).
 *   Vente, prise en charge, paiement par le parcours du lot C, « Vente payée » chez le commerçant en temps réel, reçu ; QR
 *   déjà utilisé, QR expiré, QR étranger ; refus par le client et « Refaire la vente ». Garde de publication : un export de
 *   production qui contient l’injection est bloqué ; un export de production sans la variable ne la contient pas.
 * - Lot F : témoins. Le payeur (compte 11) crée par l’API une demande pour lui-même (Éducation, une pièce) ; dans
 *   l’interface, il ajoute le compte 12 comme témoin bloquant (lui-même refusé) ; le témoin (compte 12, second contexte)
 *   ouvre l’alerte, déclare un lien, consent, signale une anomalie avec une photo ; le payeur lit la déclaration, et le
 *   paiement n’attend plus.
 * - Ne couvre pas : biométrie, caméra (scan), réencodage des photos, stockage sécurisé, notifications : tests sur téléphone.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'apps/mobile');
const FIXTURES = path.join(ROOT, 'scripts/fixtures');
/**
 * Finition : copie du PDF de test au contenu unique (une ligne de commentaire PDF aléatoire ajoutée), même nom de fichier :
 * chaque envoi a sa propre empreinte et la file des signalements ne se remplit pas de « pièces réutilisées » d’une exécution
 * à l’autre. (La photo n’est pas concernée : l’application la réencode, et les pièces des témoins ne sont pas comparées.)
 */
function uniquePdf(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diaspay-e2e-piece-'));
  const file = path.join(dir, name);
  fs.writeFileSync(file, Buffer.concat([fs.readFileSync(path.join(FIXTURES, name)), Buffer.from(`\n%${randomBytes(8).toString('hex')}\n`)]));
  return file;
}
const OUT = path.join(os.tmpdir(), 'diaspay-e2e-supabase');
const DIST = path.join(OUT, 'dist');
const DIST_EMPTY = path.join(OUT, 'dist-unconfigured');
const DIST_EMPTY_INTERNAL = path.join(OUT, 'dist-unconfigured-internal');
const DIST_SCAN_PROD = path.join(OUT, 'dist-e2e-scan-production');
const SUPABASE_URL = process.env.SUPABASE_TEST_URL;   // pas « URL » : masquerait l’objet URL standard
const KEY = process.env.SUPABASE_TEST_ANON_KEY;
const PHONE = '+33639980011';
/** Lot B : mot de passe des comptes de test e-mail (seed-staff), fourni par celui qui lance le test ; jamais lu dans un fichier. */
const STAFF_PASSWORD = process.env.E2E_STAFF_PASSWORD ?? '';
if (!SUPABASE_URL || !KEY) { console.error('SUPABASE_TEST_URL et SUPABASE_TEST_ANON_KEY sont requis (pnpm test:e2e:supabase).'); process.exit(2); }
if (!STAFF_PASSWORD) { console.error('E2E_STAFF_PASSWORD absent de l’environnement. Depuis la racine : ( set -a; . ./.env.local; set +a; pnpm test:e2e:supabase )'); process.exit(2); }

const { createClient } = createRequire(path.join(ROOT, 'packages/api-client/package.json'))('@supabase/supabase-js');

/** Session du compte de test, côté test (lecture du serveur et nettoyage). */
/**
 * Erreur de fréquence de Supabase (« For security purposes, you can only request this after N seconds ») : attendre le délai
 * indiqué puis réessayer, deux fois au plus. Les suites ne dépendent ni de leur vitesse ni de leur ordre.
 */
const RATE_LIMIT = /only request this after (\d+) seconds?/i;
async function withRateLimitRetry(label, fn) {
  for (let i = 0; ; i++) {
    const { error, ...rest } = await fn();
    const m = error && RATE_LIMIT.exec(error.message ?? '');
    if (!error) return rest;
    if (!m || i >= 2) throw new Error(`${label} : ${error.message}`);
    await new Promise((r) => setTimeout(r, (Number(m[1]) + 1) * 1000));
  }
}

async function testSession(phone = PHONE) {
  const sb = createClient(SUPABASE_URL, KEY, { auth: { persistSession: false } });
  await withRateLimitRetry('connexion du compte de test', () => sb.auth.signInWithOtp({ phone }));
  const { data, error: e2 } = await sb.auth.verifyOtp({ phone, token: '123456', type: 'sms' });
  if (e2 || !data.session) throw new Error(`code du compte de test : ${e2?.message}`);
  return { sb, uid: data.session.user.id };
}

/** Pièces des dossiers du compte : empreinte SHA-256 enregistrée par le serveur. */
async function documentHashes() {
  const { sb, uid } = await testSession();
  const { data: txs } = await sb.from('transactions').select('id').eq('created_by', uid);
  const { data: docs } = await sb.from('documents').select('content_hash').in('tx_id', (txs ?? []).map((t) => t.id));
  await sb.auth.signOut();
  return (docs ?? []).map((d) => d.content_hash);
}

/** Efface les dossiers du compte de test (fichiers du bucket, puis demo_reset), comme resetDemoData. */
async function resetAccount(phone = PHONE) {
  const { sb, uid } = await testSession(phone);
  const { data: txs } = await sb.from('transactions').select('id').eq('created_by', uid);
  for (const t of txs ?? []) {
    const { data: docs } = await sb.from('documents').select('storage_path').eq('tx_id', t.id);
    if (docs?.length) await sb.storage.from('dossiers').remove(docs.map((d) => d.storage_path));
  }
  const { error: e3 } = await sb.rpc('demo_reset');
  if (e3) throw new Error(`demo_reset : ${e3.message}`);
  await sb.auth.signOut();
}

/** Lot C (T4) : compte demandeur des tests automatisés (+33 6 39 98 00 12), qui adresse une demande au compte de test. */
const REQUESTER_PHONE = '+33639980012';
/** providerName distinct par demande : l’alerte (« {type} · {provider} vous adresse… ») désigne alors sans ambiguïté la bonne demande. */
async function requestFromOther(purpose, providerName, from = REQUESTER_PHONE, to = PHONE, instalments = 1) {
  const { sb } = await testSession(from);
  const id = crypto.randomUUID();
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const due = day(3);
  // Lot D (T6) : plan de plusieurs échéances (la première due bientôt, les suivantes programmées).
  const tranches = Array.from({ length: instalments }, (_, i) => ({ label: `Échéance ${i + 1}`, amountMinor: '95000', dueDate: day(3 + 60 * i) }));
  const draft = { id, vertical: 'HEALTH', creatorRole: 'REQUESTER', counterpartyPhone: to, amountMinor: String(95000 * instalments), currency: 'XAF', purpose,
    beneficiaryReference: 'RM-34', desiredDate: due, planType: instalments > 1 ? 'INSTALLMENTS' : 'SINGLE', provider: { name: providerName, invitedPhone: '+237699000002' },
    tranches };
  for (const [fn, args] of [['save_draft', { p_draft: draft }],
    // Finition (T4) : empreinte obligatoire (0055) ; aléatoire, pour ne jamais signaler une pièce réutilisée entre deux exécutions.
    ['add_document', { p_tx: id, p_kind: 'QUOTE', p_path: `${id}/QUOTE/devis.pdf`, p_name: 'devis.pdf', p_mime: 'application/pdf', p_size: 1000,
      p_hash: randomBytes(32).toString('hex') }],
    ['submit_operation', { p_tx: id }]]) {
    const { error } = await sb.rpc(fn, args);
    if (error) throw new Error(`demande du demandeur (${fn}) : ${error.message}`);
  }
  // Plusieurs échéances possibles (plan, lot D T6) : la première, par numéro (.single() échouait au-delà d’une).
  const { data: trs, error: e } = await sb.from('tranches').select('id').eq('tx_id', id).order('seq').limit(1);
  await sb.auth.signOut();
  if (e || !trs?.[0]) throw new Error(`demande créée sans échéance lisible : ${e?.message ?? 'aucune'}`);
  return { txId: id, trancheId: trs[0].id };
}
/** Lot D (T4) : question posée par le compte payeur indiqué (par l’API, comme le ferait son application). */
async function askInfo(phone, trancheId, question) {
  const { sb } = await testSession(phone);
  const { error } = await sb.rpc('request_info', { p_tranche: trancheId, p_message: question });
  await sb.auth.signOut();
  if (error) throw new Error(`question du payeur : ${error.message}`);
}
/** Lot D (T4) : pièces jointes aux réponses d’une demande, vues par l’initiateur (compte de test). */
async function infoAnswerDocuments(trancheId) {
  const { sb } = await testSession();
  const { data } = await sb.from('documents').select('kind, content_hash').eq('tranche_id', trancheId).eq('kind', 'INFO_ANSWER');
  await sb.auth.signOut();
  return data ?? [];
}
/** Dernier message d’une demande, lu par le demandeur (motif du refus). */
async function requesterLastMessage(trancheId) {
  const { sb } = await testSession(REQUESTER_PHONE);
  const { data } = await sb.from('request_messages').select('kind, reason_code, body').eq('tranche_id', trancheId).order('created_at', { ascending: false }).limit(1);
  await sb.auth.signOut();
  return data?.[0];
}

/** Remet un compte de test du lot B à son état initial (scripts/db.sh reset-account). */
function resetTestAccount(email) {
  const r = spawnSync(path.join(ROOT, 'scripts/db.sh'), ['reset-account', email], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) throw new Error(`remise à zéro de ${email} impossible`);
}
/** Lot C (T6) : scénario du partenaire simulé côté serveur (app_config.sim_payment_scenario, mock_mode), par scripts/db.sh. */
function simulatorScenario(scenario) {
  const r = spawnSync(path.join(ROOT, 'scripts/db.sh'), ['psql', '-q', '-c', `update app_config set value = '${scenario === 'FAILURE' ? 'FAILURE' : 'SUCCESS'}' where key = 'sim_payment_scenario'`],
    { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) throw new Error(`scénario du simulateur (${scenario}) non posé`);
}
/** Nombre de tentatives de paiement d’une demande, vues par le payeur (lecture permise aux parties). */
async function payerAttempts(trancheId) {
  const { sb } = await testSession();
  const { data } = await sb.from('payment_attempts').select('id').eq('tranche_id', trancheId);
  await sb.auth.signOut();
  return (data ?? []).length;
}

// ——— Lot E : vente en magasin (API des comptes de test) ———
/** Nouveau QR de présentation d’une vente, émis par le commerçant (l’ancien est révoqué) : la référence que lirait la caméra. */
async function merchantQr(trancheId) {
  const { sb } = await testSession(REQUESTER_PHONE);
  const { data, error } = await sb.rpc('issue_presentation_token', { p_request: trancheId });
  await sb.auth.signOut();
  if (error || !data?.reference) throw new Error(`QR du commerçant : ${error?.message ?? 'aucune référence'}`);
  return data.reference;
}
/** Vente créée par le commerçant par l’API (scénarios du QR expiré). */
async function saleByApi(detail, amountMinor = 4000) {
  const { sb } = await testSession(REQUESTER_PHONE);
  const { data, error } = await sb.rpc('create_sale', { p_amount_minor: amountMinor, p_detail: detail });
  await sb.auth.signOut();
  if (error || !data?.qr?.reference) throw new Error(`vente par l’API : ${error?.message ?? 'aucun QR'}`);
  return data;
}
/** Nom affiché du commerçant (compte 12), lu dans son profil. */
async function merchantName() {
  const { sb, uid } = await testSession(REQUESTER_PHONE);
  const { data } = await sb.from('profiles').select('full_name').eq('id', uid).single();
  await sb.auth.signOut();
  return (data?.full_name ?? '').trim();
}
/**
 * Lot E (T7) : profil du compte (primary_role, modifiable par son titulaire comme dans l’application). Le compte 12 est
 * « Demandeur » N2 : son accueil n’a pas « Nouvelle vente » ; il est mis en « Prestataire » le temps des étapes du
 * commerçant, puis remis en « Demandeur » (le contrat l’utilise comme demandeur).
 */
async function setPrimaryRole(phone, role) {
  const { sb, uid } = await testSession(phone);
  const { error } = await sb.from('profiles').update({ primary_role: role }).eq('id', uid);
  await sb.auth.signOut();
  if (error) throw new Error(`profil ${role} non posé : ${error.message}`);
}
/**
 * Lot F (T6) : demande du payeur pour lui-même (compte 11, module Éducation, une pièce avec son empreinte) : le compte 12
 * n’en est pas partie et peut être son témoin (comme la suite de contrat).
 */
async function ownRequest(purpose) {
  const { sb } = await testSession(PHONE);
  const id = crypto.randomUUID();
  const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const draft = { id, vertical: 'EDUCATION', creatorRole: 'PAYER', amountMinor: '150000', currency: 'XAF', purpose, beneficiaryName: 'Junior (test e2e)',
    desiredDate: due, planType: 'SINGLE', provider: { name: 'Collège Les Palmiers (test e2e)', invitedPhone: '+237699000003' },
    tranches: [{ label: 'Scolarité', amountMinor: '150000', dueDate: due }] };
  for (const [fn, args] of [['save_draft', { p_draft: draft }],
    ['add_document', { p_tx: id, p_kind: 'ENROLMENT_CERTIFICATE', p_path: `${id}/ENROLMENT_CERTIFICATE/certificat.pdf`, p_name: 'certificat.pdf',
      p_mime: 'application/pdf', p_size: 1000, p_hash: randomBytes(32).toString('hex') }],
    ['submit_operation', { p_tx: id }]]) {
    const { error } = await sb.rpc(fn, args);
    if (error) throw new Error(`demande du payeur (${fn}) : ${error.message}`);
  }
  const { data: trs, error: e } = await sb.from('tranches').select('id').eq('tx_id', id).order('seq').limit(1);
  await sb.auth.signOut();
  if (e || !trs?.[0]) throw new Error(`demande créée sans échéance lisible : ${e?.message ?? 'aucune'}`);
  return { txId: id, trancheId: trs[0].id };
}
/** Lot F (T6) : témoins de la demande, lus par le payeur (payer_request_view). */
async function payerWitnesses(trancheId) {
  const { sb } = await testSession(PHONE);
  const { data, error } = await sb.rpc('payer_request_view', { p_tranche: trancheId });
  await sb.auth.signOut();
  if (error) throw new Error(`lecture du payeur : ${error.message}`);
  return { witnesses: data.witnesses ?? [], pending: data.witnessPending, documents: data.documents ?? [] };
}
/** Connexion d’un compte de test par numéro et code, dans la page courante (contexte neuf). */
async function signInByPhone(digits) {
  await page.goto(main.base, { waitUntil: 'networkidle' });
  await sleep(1500);
  if (await byText('Passer').isVisible().catch(() => false)) await tap('Passer');
  await click(page.getByRole('button', { name: 'Continuer avec mon numéro' }));
  await fill('Numéro de téléphone', digits);
  await requestCodeInUi();
  await visible(page.locator('input[aria-label="Chiffre 1 sur 6"]')).click();
  await page.keyboard.type('123456'); await sleep(200);
  await tap('Valider');
  await passBiometricsIfShown('Nouvelle demande');
}
/** Fait expirer les QR d’une vente (développement seulement, par scripts/db.sh). */
function expireSaleQr(trancheId) {
  if (!/^[0-9a-f-]{36}$/.test(trancheId)) throw new Error('identifiant de demande invalide');
  const r = spawnSync(path.join(ROOT, 'scripts/db.sh'), ['psql', '-q', '-c', `update presentation_tokens set expires_at = now() - interval '1 second' where tranche_id = '${trancheId}'`],
    { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) throw new Error('expiration du QR non posée');
}
/** Le lecteur du client « lit » un QR : fonction d’injection des tests (aucun champ à l’écran). */
async function injectScan(text) {
  await page.waitForFunction(() => typeof globalThis.__diaspayE2EScan === 'function', undefined, { timeout: 20_000 });
  await page.evaluate((t) => globalThis.__diaspayE2EScan(t), text);
}

function exportWeb(outDir, env) {
  const r = spawnSync('pnpm', ['exec', 'expo', 'export', '--platform', 'web', '--output-dir', outDir], { cwd: APP, stdio: 'inherit', env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// ——— 1. Exports web : relié au projet de développement, et sans configuration ———
if (!process.argv.includes('--no-build')) {
  fs.rmSync(OUT, { recursive: true, force: true });
  console.log('Export web relié au projet Supabase de développement…');
  const base = { ...process.env, EXPO_PUBLIC_DEMO: '', EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE: '', EXPO_PUBLIC_WEB_SKIP_DEVICE_AUTH: '', EXPO_PUBLIC_E2E_SCAN: '' };
  // Lot A (T8b) : le navigateur ne peut pas vérifier le propriétaire (biométrie ou code) ; l’export de test le déclare.
  // Export interne déclaré (ALLOW_DEMO_IN_RELEASE) : sinon la garde de publication bloque ce réglage (deviceAuthReleaseViolation).
  // Lot E (T6) : injection d’un QR lu (EXPO_PUBLIC_E2E_SCAN), permise dans cet export interne déclaré seulement.
  exportWeb(DIST, { ...base, EXPO_PUBLIC_WEB_SKIP_DEVICE_AUTH: '1', EXPO_PUBLIC_E2E_SCAN: '1', EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE: '1', EXPO_PUBLIC_API: 'supabase', EXPO_PUBLIC_SUPABASE_URL: SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY: KEY });
  console.log('Export web sans configuration…');
  // EXPO_NO_DOTENV : aucun fichier .env lu ; variables vidées.
  const unconfigured = { ...base, EXPO_NO_DOTENV: '1', EXPO_PUBLIC_API: '', EXPO_PUBLIC_SUPABASE_URL: '', EXPO_PUBLIC_SUPABASE_ANON_KEY: '' };
  exportWeb(DIST_EMPTY, unconfigured);
  // Build interne déclaré : la garde de boutique le laisse passer ; c’est alors l’écran « Configuration manquante ».
  exportWeb(DIST_EMPTY_INTERNAL, { ...unconfigured, EXPO_PUBLIC_ALLOW_DEMO_IN_RELEASE: '1' });
  // Lot E (T6) : export de production (sans build interne déclaré) qui contient l’injection : la garde doit le bloquer.
  console.log('Export de production avec l’injection de QR des tests…');
  exportWeb(DIST_SCAN_PROD, { ...base, EXPO_NO_DOTENV: '1', EXPO_PUBLIC_E2E_SCAN: '1', EXPO_PUBLIC_API: 'supabase', EXPO_PUBLIC_SUPABASE_URL: SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY: KEY });
}
/** Lot E (T6) : un export contient-il la fonction d’injection des tests ? (recherche dans les fichiers JavaScript produits) */
function bundleHasInjection(dir) {
  const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.js'));
  return files.some((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('__diaspayE2EScan'));
}

// ——— 2. Serveurs statiques (repli sur index.html pour les routes) ———
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf' };
async function serve(dir) {
  const server = http.createServer((req, res) => {
    let p = path.join(dir, decodeURIComponent((req.url ?? '/').split('?')[0]));
    if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(dir, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] ?? 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  return { server, base: `http://localhost:${server.address().port}` };
}

// ——— 3. Parcours ———
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
let page = await context.newPage();   // lot E : réassignée (commerçant, puis client dans un second contexte)
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = [];
const step = (name) => { steps.push(name); console.log('  ✓', name); };

const visible = (loc) => loc.filter({ visible: true }).first();
const byText = (text, exact = true) => visible(page.getByText(text, { exact }));
/** Finition (Q6) : l’application met une espace insécable avant « : ; ? ! » ; le sélecteur accepte les deux écritures. */
const nbsp = (label) => label.replace(/ ([:;?!»])/g, '\u00A0$1').replace(/« /g, '«\u00A0');
const byLabel = (label) => visible(page.locator(`[aria-label="${label}"], [aria-label="${nbsp(label)}"]`));
async function topmost(locator) {
  const n = await locator.count();
  for (let i = n - 1; i >= 0; i--) {
    const el = locator.nth(i);
    const box = await el.boundingBox().catch(() => null);
    if (!box || box.width === 0 || box.y < 0 || box.y > 844) continue;
    const onTop = await el.evaluate((node, [x, y]) => { const hit = document.elementFromPoint(x, y); return !!hit && (node === hit || node.contains(hit)); },
      [box.x + box.width / 2, box.y + box.height / 2]);
    if (onTop) return el;
  }
  return null;
}
/** Attend qu’un élément correspondant soit au premier plan, puis clique dessus (les écrans précédents restent montés). */
async function click(locator, timeout = 20_000) {
  const end = Date.now() + timeout;
  for (;;) {
    const el = await topmost(locator);
    if (el) { await el.click(); await sleep(500); return; }
    if (Date.now() > end) throw new Error(`introuvable au premier plan : ${locator}`);
    await sleep(300);
  }
}
const tap = (text, exact = true) => click(page.getByText(text, { exact }));
/** Attend un texte au premier plan (temps réel : jusqu’à timeout). */
async function see(text, timeout = 20_000, exact = true) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await topmost(page.getByText(text, { exact }))) return;
    if (Date.now() > end) throw new Error(`texte attendu absent : « ${text} »`);
    await sleep(500);
  }
}
/** Lot F : texte placé plus bas dans l’écran (sous le pied fixe) : défiler jusqu’à lui, puis l’attendre au premier plan. */
async function seeBelow(text, timeout = 20_000, exact = true) {
  await visible(page.getByText(text, { exact })).scrollIntoViewIfNeeded({ timeout });
  await see(text, 5_000, exact);
}
/** « Recevoir le code » ; si l’application répond « Patientez… » (fréquence de Supabase), attendre puis réessayer (deux fois). */
async function requestCodeInUi() {
  for (let i = 0; ; i++) {
    await tap('Recevoir le code');
    await sleep(1500);
    if (!(await topmost(page.getByText('Patientez avant de demander un nouveau code.', { exact: true }))) || i >= 2) return;
    await sleep(6000);
  }
}
/**
 * Après « Continuer » sur le profil : attendre que l’application ait quitté l’écran (enregistrement du profil, appel réseau),
 * puis passer l’écran de biométrie s’il s’affiche. Un contrôle instantané de l’adresse tombait parfois avant la navigation.
 */
async function passBiometricsIfShown(next, timeout = 20_000) {
  const end = Date.now() + timeout;
  for (;;) {
    if (page.url().includes('biometrics') && (await topmost(page.getByText('Confirmez vos paiements par votre visage ou votre empreinte', { exact: true })))) { await tap('Continuer'); return; }
    if (await topmost(page.getByText(next, { exact: false }))) return;
    if (Date.now() > end) throw new Error(`ni l’écran de biométrie ni « ${next} » après le profil`);
    await sleep(300);
  }
}
async function fill(label, value) {
  const el = visible(page.locator([label, nbsp(label)].map((l) => `input[aria-label="${l}"], textarea[aria-label="${l}"]`).join(', ')));
  await el.waitFor({ timeout: 20_000 });
  await el.fill(''); await el.pressSequentially(value); await sleep(200);
}

let failed = false;
const main = await serve(DIST);
const empty = await serve(DIST_EMPTY);
const emptyInternal = await serve(DIST_EMPTY_INTERNAL);
try {
  await resetAccount();
  await resetAccount(REQUESTER_PHONE);
  step('comptes de test remis à zéro (demo_reset)');

  // Connexion par téléphone et code (Supabase Auth, numéro de test).
  await page.goto(main.base, { waitUntil: 'networkidle' });
  await sleep(1500);
  if (await byText('Passer').isVisible().catch(() => false)) await tap('Passer');
  // Lot B : choix du mode de connexion (F1-05), puis le numéro.
  await see('Payez directement les dépenses de vos proches');
  if (await topmost(page.getByText('Continuer avec Google'))) throw new Error('bouton Google affiché sur le web');
  if (await topmost(page.getByText('Continuer avec Apple'))) throw new Error('bouton Apple affiché sur le web');
  await click(page.getByRole('button', { name: 'Continuer avec mon numéro' }));
  await fill('Numéro de téléphone', '6 39 98 00 11');
  await requestCodeInUi();
  await visible(page.locator('input[aria-label="Chiffre 1 sur 6"]')).click();
  await page.keyboard.type('123456'); await sleep(200);
  await tap('Valider');
  await sleep(2500);
  if (page.url().includes('profile-setup')) {
    await fill('Nom complet', 'Test de contrat payer'); await tap('Choisir un pays'); await tap('France'); await tap('Continuer');
  }
  await passBiometricsIfShown('Nouvelle demande');
  await see('Nouvelle demande');
  step('connexion par téléphone et code (Supabase Auth), accueil');

  // Aucune donnée de démonstration en usage normal : compte vide.
  for (const demo of ['École Les Palmiers', 'Studio Bastos', 'Marie N.']) {
    if (await topmost(page.getByText(demo, { exact: false }))) throw new Error(`donnée de démonstration affichée : ${demo}`);
  }
  step('aucune donnée statique de démonstration affichée');

  // Création d’un besoin en six étapes.
  const purpose = `Soins E2E ${Date.now()}`;
  await tap('Nouvelle demande');
  await tap('Santé');
  await tap('Continuer');
  await fill('Montant', '180000');
  await fill('Objectif', purpose);
  await fill('Référence du patient', 'RM-12');
  // Échéance dans 3 jours : une demande n’est soumise que 7 jours avant son échéance (activation_lead_days, activate_due_tranches).
  const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await visible(page.locator('input[aria-label="Date souhaitée"]')).fill(due); await sleep(300);
  await tap('Continuer');
  await fill('Rechercher un prestataire', 'Clinique'); await sleep(1500);
  await tap('Clinique Sainte-Élise', false);
  await tap('Continuer');
  await tap('Continuer');   // plan : paiement unique (défaut)
  await click(page.locator('[aria-label^="Ajouter"][aria-label$=": Devis ou facture proforma"]'));   // espace insécable avant « : » (finition)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tap('Choisir un document')]);
  await chooser.setFiles(uniquePdf('devis_hopital.pdf'));
  await see('devis_hopital.pdf', 30_000, false);
  await sleep(2500);
  await tap('Continuer');
  step('création d’un besoin : type, détails, prestataire, plan, pièce envoyée (empreinte), récapitulatif');
  await tap('Soumettre le dossier');
  await tap('Voir mes transactions', true);
  step('soumission (submit_operation)');
  const hashes = await documentHashes();
  if (hashes.length !== 1 || !/^[0-9a-f]{64}$/.test(hashes[0] ?? '')) throw new Error(`empreinte de la pièce absente : ${JSON.stringify(hashes)}`);
  step('pièce enregistrée avec son empreinte SHA-256 (serveur)');

  // Finition (T2) : retour après l’envoi vers « Envoyées » (tableau de bord du demandeur, P4), le groupe du dossier ouvert
  // (« En cours ») et le dossier mis en évidence ; trois filtres seulement (F3-02).
  await see(purpose, 20_000, false);
  await see('Soumise', 10_000, false);
  // Groupe ouvert : l’état « sélectionné » (accessibilityState) est annoncé par VoiceOver et TalkBack, mais react-native-web
  // 0.21 ne le traduit pas en attribut ARIA dans l’export web : le test le constate par le contenu. Le tableau s’ouvre sur
  // « À traiter » par défaut ; le dossier soumis (« Soumise ») n’est visible sans appui que si « En cours » a été ouvert.
  if (!new URL(page.url()).searchParams.get('filter')?.startsWith('SENT')) throw new Error(`retour après l’envoi : ${page.url()}, attendu filter=SENT`);
  if (!(await topmost(page.getByRole('radio', { name: /^1\s*En cours$/ })))) throw new Error('retour après l’envoi : groupe « 1 En cours » absent');
  for (const gone of ['À valider', 'Clôturées']) if (await topmost(page.getByRole('radio', { name: gone, exact: true }))) throw new Error(`filtre « ${gone} » encore présent`);
  step('retour après l’envoi : « Envoyées », groupe « En cours », dossier mis en évidence ; libellé du Dr [S-01]');

  // Liste « Toutes » (F3-02) : titre avec le type, place dans l’opération, pastille de suivi, montant à droite.
  await tap('Toutes');
  await see('À payer par vous', 20_000, false);
  await see(`Santé, ${purpose}`, 10_000, false);
  step('liste « Toutes » : « Santé, objet », « À payer par vous »');

  // Lot C (T3) : depuis l’alerte, espace de vérification (DiasPay Link dans l’application), pièce consultée [P-01, P-02].
  await tap('Alertes');
  await tap('Paiement prêt', false);
  await see('Demande de paiement', 20_000);
  await see(purpose, 20_000, false);
  await see('Reçue par le payeur', 20_000, false);   // mark_received à la première ouverture par le payeur
  await see('Non consultée, touchez pour l’ouvrir', 10_000);
  step('alerte → espace de vérification : montant, objet, « Reçue par le payeur », pièce non consultée');
  await tap('Devis ou facture proforma');
  await see('Votre consultation est enregistrée dans l’historique de la demande.', 20_000);
  await see('Ouvrir le PDF', 20_000);
  await click(page.locator('[aria-label="Retour"]'));
  await see('En cours de vérification', 20_000, false);
  // Refonte v2 (T9e) : l’état de la pièce dit qui l’a consultée ; nom et état forment le nom accessible de la carte.
  await see('Consultée par vous le', 20_000, false);
  if (!(await topmost(page.getByRole('button', { name: /^Devis ou facture proforma, Consultée par vous le / })))) {
    throw new Error('carte de la pièce : nom accessible « Devis ou facture proforma, Consultée par vous le … » attendu');
  }
  // L’historique est sous la carte de l’émetteur, les pièces et le témoin (charte v2) : défiler jusqu’à lui.
  await seeBelow('Pièce consultée par vous : Devis ou facture proforma');
  step('pièce ouverte (journalisée) : « Consultée par vous », « En cours de vérification », historique');

  // Lot C (T5, T6) : devis détaillé, confirmation, paiement en cours, payée par le simulateur du serveur, reçu [P-03, P-04, P-07, P-11].
  await tap('Accepter et payer');
  await see('Total débité', 20_000);
  await see('Frais de service', 5_000);
  if (!(await topmost(page.getByText('À fixer', { exact: true })))) throw new Error('frais sans barème : « À fixer » attendu');
  await see('Carte bancaire', 10_000);
  await see('Devis valable encore', 10_000, false);
  step('devis : frais « À fixer », moyens déclarés par le serveur, durée de validité');
  await click(page.getByRole('button', { name: /^Payer / }));
  await see('Confirmez le paiement', 10_000);
  await see('Clinique Sainte-Élise', 5_000);
  await tap('Confirmer avec le code du téléphone');
  await see('Paiement en cours de confirmation', 20_000);
  step('confirmation (montant, bénéficiaire), puis « Paiement en cours de confirmation »');
  await see('Demande payée', 120_000);
  step('« Demande payée » par l’événement signé du simulateur du serveur (temps réel)');
  await tap('Voir le reçu');
  await see(purpose, 20_000, false);
  await see('Demandé par', 20_000);
  step('reçu (« Demandé par »)');

  // Contestation après paiement : ouverture, libellé « Contestée », suivi.
  await click(page.locator('[aria-label="Retour"]'));
  await tap('Voir l’opération');
  await tap('Contester la demande');
  await fill('Expliquez', 'Les soins prévus n’ont pas eu lieu (test de bout en bout).');
  await tap('Ouvrir la contestation');
  await see('Contestée', 20_000, false);
  await tap('Voir la contestation');
  await see('Contestation ouverte', 20_000);
  await see('Prestation non réalisée', 5_000);
  if (await topmost(page.getByText('Payeur (payeur)'))) throw new Error('« Ouvert par » affiche « Payeur (payeur) »');
  step('contestation : ouverture, « Contestée », suivi');
  // Retour jusqu’aux onglets (la pile contient le détail, le paiement remplacé par le détail, le litige).
  for (let i = 0; i < 5 && !(await topmost(page.getByText('Alertes', { exact: true }))); i++) await click(page.locator('[aria-label="Retour"]'));

  // Alertes : celles du serveur (paiement, litige), tout marquer comme lu.
  await tap('Alertes');
  await see('Tout marquer lu', 20_000);
  await tap('Tout marquer lu');
  step('alertes du serveur, tout marquer comme lu');

  // Lot C (T4) : demande reçue d’un autre compte : question, puis refus avec un motif stable [P-09].
  const other = await requestFromOther(`Consultation E2E ${Date.now()}`, 'Cabinet Refus E2E (test)');
  await tap('Cabinet Refus E2E (test) vous adresse une demande de paiement', false);
  await see('Demande de paiement', 20_000);
  await see('Demandeur', 20_000, false);
  await tap('Question');
  if (!(await topmost(page.getByText('Envoyer la question', { exact: true })))) throw new Error('bouton « Envoyer la question » absent');
  await fill('Votre question', 'Pouvez-vous joindre le devis signé ?');
  await tap('Envoyer la question');
  await see('Informations complémentaires demandées', 20_000, false);
  step('demande reçue : question au demandeur, « Informations complémentaires demandées »');
  await tap('Refuser');
  await tap('Le montant ne correspond pas');
  await tap('Refuser la demande');
  await see('Refuser définitivement ?', 10_000);
  await tap('Refuser la demande');
  await see('Rejetée', 20_000, false);
  const motif = await requesterLastMessage(other.trancheId);
  if (motif?.reason_code !== 'AMOUNT_MISMATCH') throw new Error(`motif du refus côté demandeur : ${JSON.stringify(motif)}`);
  step('refus avec motif stable, vu par le demandeur (AMOUNT_MISMATCH)');

  // Lot C (T6) : scénario « échec » du partenaire, double appui sans double paiement, puis nouvel essai réussi [P-06, P-08].
  for (let i = 0; i < 5 && !(await topmost(page.getByText('Alertes', { exact: true }))); i++) await click(page.locator('[aria-label="Retour"]'));
  const failing = await requestFromOther(`Échec E2E ${Date.now()}`, 'Cabinet Échec E2E (test)');
  simulatorScenario('FAILURE');
  try {
    await tap('Alertes');
    // L’alerte de CETTE demande (la précédente, refusée, a la même « Nouvelle demande de paiement » pour titre).
    await tap('Cabinet Échec E2E (test) vous adresse une demande de paiement', false);
    await see('Demande de paiement', 20_000);
    await tap('Accepter et payer');
    await see('Total débité', 20_000);
    await click(page.getByRole('button', { name: /^Payer / }));
    // Refonte v2 (T4) : libellé de la maquette F5-08 (« Confirmer avec le code du téléphone » sur le web, sans biométrie).
    const confirm = visible(page.getByText('Confirmer avec le code du téléphone', { exact: true }));
    await confirm.waitFor({ timeout: 10_000 });
    await Promise.all([confirm.click(), confirm.click({ delay: 30 }).catch(() => undefined)]);   // double appui
    await see('Le paiement n’a pas abouti', 120_000);
    if ((await payerAttempts(failing.trancheId)) !== 1) throw new Error('double appui : plus d’une tentative');
    step('échec du partenaire : « Le paiement n’a pas abouti », aucun débit ; double appui : une seule tentative');
  } finally {
    simulatorScenario('SUCCESS');
  }
  await tap('Réessayer');
  await see('Total débité', 20_000);
  await click(page.getByRole('button', { name: /^Payer / }));
  await tap('Confirmer avec le code du téléphone');
  await see('Demande payée', 120_000);
  step('réessayer avec un nouveau devis : « Demande payée »');

  // Lot D (T4) : le compte de test est l’initiateur d’une demande adressée au compte 12, qui pose une question ; réponse
  // depuis la fiche de suivi, avec une pièce nouvelle [S-01, S-03].
  for (let i = 0; i < 5 && !(await topmost(page.getByText('Transactions', { exact: true }))); i++) await click(page.locator('[aria-label="Retour"]'));
  const sentReq = await requestFromOther(`Loyer E2E ${Date.now()}`, 'Bailleur E2E (test)', PHONE, REQUESTER_PHONE);
  await askInfo(REQUESTER_PHONE, sentReq.trancheId, 'Pouvez-vous joindre la quittance d’octobre ?');
  await tap('Transactions');
  await tap('Envoyées');
  await click(page.getByRole('radio', { name: /À traiter$/ }));
  await see('Informations complémentaires demandées', 20_000, false);
  await click(page.locator('[aria-label*="Bailleur E2E"], [aria-label*="Loyer E2E"]'));
  await see('Pouvez-vous joindre la quittance d’octobre ?', 20_000, false);
  step('tableau de bord : « À traiter » ; fiche de suivi : question du payeur mise en avant');
  await click(page.getByRole('button', { name: /^Répondre à / }));
  await fill('Votre réponse', 'Voici la quittance d’octobre, signée par le bailleur.');
  const [answerChooser] = await Promise.all([page.waitForEvent('filechooser'), tap('Joindre une pièce (facultatif)')]);
  await answerChooser.setFiles(uniquePdf('devis_hopital.pdf'));
  await see('Ajoutée', 30_000);
  await tap('Envoyer la réponse');
  await see('Soumise', 20_000, false);   // le payeur (API) n’a pas ouvert la demande : « Soumise »
  const added = await infoAnswerDocuments(sentReq.trancheId);
  if (added.length !== 1 || !/^[0-9a-f]{64}$/.test(added[0]?.content_hash ?? '')) throw new Error(`pièce de la réponse absente côté serveur : ${JSON.stringify(added)}`);
  step('réponse avec une pièce nouvelle (empreinte) : la demande redevient « Soumise » [S-03]');

  // Lot D (T5) : annulation depuis la fiche, avant tout paiement : confirmation, référence révoquée [S-04].
  await tap('Annuler la demande');
  await see('Annuler cette demande ?', 10_000);
  await tap('Annuler la demande');
  await see('Annulée', 20_000, false);
  step('annulation avant tout paiement : « Annulée » [S-04]');

  // Lot D (T6) : échéancier consolidé d’un plan de trois échéances [S-05].
  await requestFromOther(`Scolarité E2E ${Date.now()}`, 'Collège E2E (test)', PHONE, REQUESTER_PHONE, 3);
  for (let i = 0; i < 5 && !(await topmost(page.getByText('Transactions', { exact: true }))); i++) await click(page.locator('[aria-label="Retour"]'));
  await tap('Transactions');
  await tap('Envoyées');
  await click(page.getByRole('radio', { name: /En cours$/ }));
  await click(page.locator('[aria-label*="Scolarité E2E"]'));
  await tap('Voir l’échéancier (3 échéances)');
  for (const text of ['Total', 'Payé', 'Restant', 'Programmée']) await see(text, 20_000, false);
  step('échéancier consolidé : total, payé, restant, état de chaque échéance [S-05]');
  for (let i = 0; i < 5 && !(await topmost(page.getByText('Alertes', { exact: true }))); i++) await click(page.locator('[aria-label="Retour"]'));

  // Profil, langue, sécurité.
  await tap('Profil');
  await see('+33 6 39 98 00 11', 20_000, false);
  await tap('Langue');
  await click(page.locator('[aria-label="English"]'));
  await tap('OK');
  await see('Language', 10_000);
  await tap('Language');
  await click(page.locator('[aria-label="Français"]'));
  await tap('OK');
  await see('Langue', 10_000);
  await tap('code de secours', false);
  await see('Sécurité', 10_000);
  await click(page.locator('[aria-label="Retour"]'));
  step('profil, langue (anglais puis français), sécurité');

  // Hors connexion : bandeau et dernières données connues.
  await tap('Transactions');
  await context.setOffline(true);
  await tap('Toutes');
  // Bandeau superposé en haut de l’écran (aucun clic à recevoir) : vérifié par sa visibilité.
  await byText('Hors connexion · dernières données connues').waitFor({ state: 'visible', timeout: 15_000 });
  await see('À payer par vous', 5_000, false);
  await context.setOffline(false);
  await sleep(1500);
  step('hors connexion : bandeau, dernières données affichées');

  // Lot D (T7) : demande d’un prestataire N2 (compte 12, niveau N2) adressée au compte de test ; le payeur la voit avec
  // l’identité vérifiée du prestataire [S-06].
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(main.base, { waitUntil: 'networkidle' });
  await sleep(1500);
  if (await byText('Passer').isVisible().catch(() => false)) await tap('Passer');
  await click(page.getByRole('button', { name: 'Continuer avec mon numéro' }));
  await fill('Numéro de téléphone', '6 39 98 00 12');
  await requestCodeInUi();
  await visible(page.locator('input[aria-label="Chiffre 1 sur 6"]')).click();
  await page.keyboard.type('123456'); await sleep(200);
  await tap('Valider');
  await passBiometricsIfShown('Nouvelle demande');
  await page.goto(`${main.base}/provider/new`, { waitUntil: 'networkidle' });
  await see('Envoyer au payeur', 20_000);
  const providerPurpose = `Frais d’examen E2E ${Date.now()}`;
  if (await topmost(page.getByText('Scolarité', { exact: true }))) await tap('Scolarité');
  await fill('Élève ou bénéficiaire', 'Inès Fotso (test)');
  await fill('Objet', providerPurpose);
  await fill('Montant (FCFA)', '35000');
  await fill('Téléphone du payeur', '+33 6 39 98 00 11');
  const [provChooser] = await Promise.all([page.waitForEvent('filechooser'), click(page.getByRole('button', { name: /^Joindre :/ }))]);
  await provChooser.setFiles(uniquePdf('devis_hopital.pdf'));
  await see('Ajoutée', 30_000);
  await tap('Envoyer au payeur');
  await see('Demande envoyée', 20_000, false);
  step('prestataire N2 : nouvelle demande (bénéficiaire, objet, montant, téléphone du payeur, pièce), envoyée [S-06]');
  {
    const { sb } = await testSession();
    const { data: txs } = await sb.from('transactions').select('id, tranches(id)').eq('purpose', providerPurpose);
    const trId = txs?.[0]?.tranches?.[0]?.id;
    const { data: view, error } = trId ? await sb.rpc('payer_request_view', { p_tranche: trId }) : { data: null, error: { message: 'demande introuvable' } };
    await sb.auth.signOut();
    if (error || view?.requester?.role !== 'PROVIDER' || view?.requester?.level !== 'N2') throw new Error(`payeur : identité du prestataire attendue : ${JSON.stringify(view?.requester ?? error)}`);
  }
  step('le payeur la voit avec l’identité vérifiée du prestataire (N2) [S-06]');

  // ——— Lot E (T6) : vente en magasin. Commerçant : compte 12 (N2), dans ce contexte ; client : compte 11, second contexte.
  const merchantPage = page;
  const merchant = await merchantName();
  await setPrimaryRole(REQUESTER_PHONE, 'PROVIDER');   // profil « Prestataire » : accueil du prestataire (F7-01)
  await page.goto(`${main.base}/home`, { waitUntil: 'networkidle' });
  await see('Nouvelle vente', 20_000);
  step('compte 12 (N2) en profil « Prestataire » : accueil du prestataire avec « Nouvelle vente »');
  await tap('Nouvelle vente');
  await see('Le client verra votre nom et ce montant', 20_000, false);
  const saleDetail = `Ordonnance E2E ${Date.now()}`;
  await fill('Montant (FCFA)', '25000');
  await fill('Détail', saleDetail);
  await tap('Afficher le QR');
  await see('Montrez ce QR au client', 20_000);
  await see('usage unique', 10_000, false);
  await see('Ce QR ne contient aucun lien', 5_000, false);
  if (!(await topmost(page.locator('[aria-label^="QR de présentation de la vente"]')))) throw new Error('QR de présentation absent');
  const saleTr = page.url().match(/\/sale\/([0-9a-f-]{36})/)?.[1];
  if (!saleTr) throw new Error(`adresse de la vente inattendue : ${page.url()}`);
  step('commerçant N2 : nouvelle vente (montant, détail), QR de présentation sans lien, usage unique, compte à rebours [M-01]');

  // Client : second contexte (même navigateur), connexion du compte 11.
  const clientContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const clientPage = await clientContext.newPage();
  clientPage.on('pageerror', (e) => pageErrors.push(e.message));
  page = clientPage;
  await page.goto(main.base, { waitUntil: 'networkidle' });
  await sleep(1500);
  if (await byText('Passer').isVisible().catch(() => false)) await tap('Passer');
  await click(page.getByRole('button', { name: 'Continuer avec mon numéro' }));
  await fill('Numéro de téléphone', '6 39 98 00 11');
  await requestCodeInUi();
  await visible(page.locator('input[aria-label="Chiffre 1 sur 6"]')).click();
  await page.keyboard.type('123456'); await sleep(200);
  await tap('Valider');
  await passBiometricsIfShown('Nouvelle demande');
  await click(page.locator('[aria-label="Scanner un QR"]'));
  await see('Seuls les QR DiasPayQR sont reconnus', 20_000, false);
  if (await topmost(page.locator('input'))) throw new Error('le lecteur affiche un champ de saisie');
  await injectScan('https://exemple.com/payer?montant=25000');
  await see('Ce QR n’est pas un QR DiasPayQR de paiement en magasin.', 10_000);
  await tap('Scanner de nouveau');
  step('client : lecteur ouvert depuis l’accueil, aucun champ ; QR étranger : message neutre, rien envoyé');
  const ref1 = await merchantQr(saleTr);
  await injectScan(`DPP1:${ref1}`);
  await see('Paiement en magasin', 20_000);
  await see(saleDetail, 10_000);
  if (merchant) await see(merchant, 5_000, false);
  await see('ils viennent du serveur DiasPayQR, pas du QR', 5_000, false);
  step('client : QR pris en charge ; commerçant, montant et détail lus auprès du serveur [M-02]');

  page = merchantPage;
  await see('Le client a scanné le QR', 30_000);
  step('commerçant : « Le client a scanné le QR » (temps réel)');

  page = clientPage;
  await click(page.getByRole('button', { name: /^Payer / }));
  await see('Total débité', 20_000);
  await click(page.getByRole('button', { name: /^Payer / }));
  await see('Confirmez le paiement', 10_000);
  await tap('Confirmer avec le code du téléphone');
  await see('Demande payée', 120_000);
  await tap('Voir le reçu');
  await see(saleDetail, 20_000, false);
  step('client : paiement par le parcours du lot C, « Demande payée », reçu [M-03]');

  page = merchantPage;
  await see('Vente payée', 60_000);
  await see('reçu envoyé au client', 5_000, false);
  step('commerçant : « Vente payée » en temps réel, reçu envoyé au client [M-04]');

  page = clientPage;
  await page.goto(`${main.base}/store/scan`, { waitUntil: 'networkidle' });
  await injectScan(`DPP1:${ref1}`);
  await see('Ce QR a déjà été utilisé.', 15_000);
  await tap('Scanner de nouveau');
  step('QR déjà utilisé : refusé [M-06]');
  const expired = await saleByApi(`Savon E2E ${Date.now()}`);
  expireSaleQr(expired.trancheId);
  await injectScan(`DPP1:${expired.qr.reference}`);
  await see('Ce QR a expiré.', 15_000, false);
  step('QR expiré : refusé [M-06]');

  // Refus par le client : « Refusée par le client », puis « Refaire la vente » (même montant, même détail).
  page = merchantPage;
  await tap('Nouvelle vente');
  const refusedDetail = `Pagne E2E ${Date.now()}`;
  await fill('Montant (FCFA)', '8000');
  await fill('Détail', refusedDetail);
  await tap('Afficher le QR');
  await see('Montrez ce QR au client', 20_000);
  const refusedTr = page.url().match(/\/sale\/([0-9a-f-]{36})/)?.[1];
  if (!refusedTr) throw new Error(`adresse de la vente inattendue : ${page.url()}`);
  page = clientPage;
  await page.goto(`${main.base}/store/scan`, { waitUntil: 'networkidle' });
  await injectScan(`DPP1:${await merchantQr(refusedTr)}`);
  await see(refusedDetail, 20_000);
  await tap('Refuser');
  await see('Vente refusée. Le commerçant en est informé.', 15_000);
  page = merchantPage;
  await see('Refusée par le client', 30_000);
  await tap('Refaire la vente');
  await see('Le client verra votre nom et ce montant', 20_000, false);
  const again = await visible(page.locator('input[aria-label="Détail"]')).inputValue();
  if (again !== refusedDetail) throw new Error(`« Refaire la vente » : détail repris attendu, obtenu « ${again} »`);
  step('client : « Refuser » (motif OTHER) ; commerçant : « Refusée par le client », « Refaire la vente » avec le même détail [M-05]');
  await clientContext.close();
  page = merchantPage;
  await setPrimaryRole(REQUESTER_PHONE, 'REQUESTER');

  // Lot F (T6) : témoins. Payeur (compte 11) et témoin (compte 12) dans deux contextes neufs du navigateur.
  const own = await ownRequest(`Scolarité témoin E2E ${Date.now()}`);
  const payerContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const payerPage = await payerContext.newPage();
  payerPage.on('pageerror', (e) => pageErrors.push(e.message));
  page = payerPage;
  await signInByPhone('6 39 98 00 11');
  await page.goto(`${main.base}/request/${own.trancheId}`, { waitUntil: 'networkidle' });
  await see('Témoin', 20_000);
  await see('Facultatif. Une personne de confiance peut confirmer sur place ce que dit la demande, avant que vous payiez.', 5_000);
  await tap('Ajouter un témoin');
  await see('Un témoin confirme ce qu’il a constaté sur place. C’est une déclaration, jamais une certification.', 15_000);
  await fill('Téléphone du témoin', '+33 6 39 98 00 11');
  await fill('Ce qu’il doit confirmer', 'Inscription de Junior au Collège Les Palmiers');
  await tap('Inviter le témoin');
  await see('Le demandeur, un payeur ou l’établissement ne peut pas être témoin.', 15_000);
  await fill('Téléphone du témoin', '+33 6 39 98 00 12');
  await tap('Inviter le témoin');
  await see('Invité, pas encore de réponse', 20_000);
  await see('Le paiement attend la déclaration de votre témoin. Vous pouvez aussi ne plus l’attendre.', 5_000);
  const payBtn = await topmost(page.getByRole('button', { name: 'Accepter et payer' }));
  if (!payBtn || (await payBtn.getAttribute('aria-disabled')) !== 'true') throw new Error('« Accepter et payer » actif alors que le témoin bloquant n’a pas déclaré');
  step('payeur : « Ajouter un témoin » (numéro, ce qu’il doit confirmer, attendre sa déclaration) ; soi-même refusé ; paiement en attente [W-01, W-06]');

  const witnessContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const witnessPage = await witnessContext.newPage();
  witnessPage.on('pageerror', (e) => pageErrors.push(e.message));
  page = witnessPage;
  await signInByPhone('6 39 98 00 12');
  await click(page.getByRole('link', { name: /Alertes/ }).or(page.getByText('Alertes', { exact: true })));
  await tap('Invitation à témoigner');
  await see('vous demande d’être témoin', 20_000);
  await see('Inscription de Junior au Collège Les Palmiers', 5_000);
  await see('Collège Les Palmiers (test e2e)', 5_000);
  if (await topmost(page.getByText('Pièces de la demande', { exact: true }))) throw new Error('pièces de la demande montrées avant l’acceptation');
  const acceptBtn = await topmost(page.getByRole('button', { name: 'Accepter et déclarer' }));
  if (!acceptBtn || (await acceptBtn.getAttribute('aria-disabled')) !== 'true') throw new Error('« Accepter et déclarer » actif sans les cases');
  await click(page.getByRole('checkbox', { name: 'J’ai un lien avec le demandeur ou avec l’établissement.' }));
  await fill('Lequel ? (facultatif)', 'Voisin de la famille');
  await click(page.getByRole('checkbox', { name: /^Je comprends que ma déclaration n’est pas une certification officielle/ }));
  await tap('Accepter et déclarer');
  await see('Votre déclaration', 20_000);
  step('témoin : invitation (payeur vérifié, demande, ce qu’il faut confirmer, aucune pièce avant acceptation) ; lien déclaré ; consentement [W-02, W-03, W-07]');
  await tap('Je signale une anomalie');
  await fill('Ce que j’ai constaté', 'Le secrétariat n’a pas trouvé l’inscription de Junior en classe de 4e.');
  const [witnessFile] = await Promise.all([page.waitForEvent('filechooser'), tap('Joindre une photo ou un document')]);
  await witnessFile.setFiles(path.join(FIXTURES, 'piece_identite.png'));
  await visible(page.locator('[aria-label^="Retirer "]')).waitFor({ timeout: 15_000 });   // pièce jointe (nom réencodé possible)
  await tap('Envoyer ma déclaration');
  await see('Déclaration envoyée : vous signalez une anomalie.', 30_000);
  await see('Pièces de la demande', 10_000);
  step('témoin : « Je signale une anomalie », texte, photo jointe ; déclaration envoyée ; pièces non sensibles visibles après acceptation [W-04, W-07]');

  page = payerPage;
  await page.goto(`${main.base}/request/${own.trancheId}`, { waitUntil: 'networkidle' });
  // Finition (T3, point 77) : la réponse du témoin est signalée en haut de l’écran, sans défilement ; un appui mène à la carte.
  const notice = page.getByRole('button', { name: /^Réponse de votre témoin\./ });
  await notice.waitFor({ state: 'visible', timeout: 20_000 });
  const noticeLabel = ((await notice.getAttribute('aria-label')) ?? '').replace(/\s+/g, ' ');   // espaces insécables du français
  if (!(await topmost(notice))) throw new Error('bandeau du témoin absent du haut de l’écran (il faudrait défiler)');
  if (!noticeLabel.includes('Signale une anomalie') || !noticeLabel.includes('Lien déclaré : Voisin de la famille')) {
    throw new Error(`bandeau du témoin incomplet : ${JSON.stringify(noticeLabel)}`);
  }
  await click(notice);
  await sleep(1000);
  if (!(await topmost(page.getByText('« Le secrétariat n’a pas trouvé l’inscription de Junior en classe de 4e. »', { exact: true })))) {
    throw new Error('l’appui sur le bandeau ne mène pas à la carte du témoin');
  }
  step('payeur : bandeau en haut de l’espace de vérification (anomalie, lien déclaré), sans défilement ; appui : carte du témoin [point 77]');
  await see('Déclarations de témoins', 20_000);
  await see('Signale une anomalie', 5_000);
  // La carte du témoin continue sous le pied fixe (« Accepter et payer ») : défilement avant chaque lecture.
  await seeBelow('Lien déclaré : Voisin de la famille');
  await seeBelow('« Le secrétariat n’a pas trouvé l’inscription de Junior en classe de 4e. »');
  await seeBelow('Déclaration d’un témoin, pas une certification officielle.');
  const payNow = await topmost(page.getByRole('button', { name: 'Accepter et payer' }));
  if (!payNow || (await payNow.getAttribute('aria-disabled')) === 'true') throw new Error('« Accepter et payer » encore inactif après la déclaration');
  const seen = await payerWitnesses(own.trancheId);
  const doc = seen.witnesses[0]?.documents?.[0];
  if (seen.pending !== 0 || !doc || !/^[0-9a-f]{64}$/.test(doc.contentHash ?? '')) throw new Error('déclaration du témoin sans pièce à empreinte, ou paiement encore en attente');
  if (seen.documents.some((d) => d.kind === 'WITNESS_EVIDENCE')) throw new Error('pièce du témoin mêlée aux pièces de la demande');
  step('payeur : déclaration lue (anomalie, citation, lien mis en évidence, « pas une certification »), pièce à empreinte ; paiement possible [W-03, W-04, W-05, W-06]');
  await witnessContext.close();
  await payerContext.close();
  page = merchantPage;

  // Lot B (T3, T5) : compte créé par e-mail, sans numéro (lotb.e2e@diaspay.test, remis sans numéro au début de l’étape) :
  // connexion par adresse et mot de passe, puis l’étape du téléphone s’impose avant le profil [C-05].
  if (STAFF_PASSWORD) {
    resetTestAccount('lotb.e2e@diaspay.test');   // remis sans numéro au début de l’étape (indépendant de seed-staff)
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(main.base, { waitUntil: 'networkidle' });
    await sleep(1500);
    if (await byText('Passer').isVisible().catch(() => false)) await tap('Passer');
    await tap('Se connecter');
    await see('E-mail');
    await click(page.getByRole('radio', { name: 'Se connecter' }));
    await fill('Adresse e-mail', 'lotb.e2e@diaspay.test');
    await fill('Mot de passe', `${STAFF_PASSWORD}-faux`);
    await click(page.getByRole('button', { name: 'Se connecter' }));
    await see('Adresse ou mot de passe incorrect.', 15_000);
    await fill('Mot de passe', STAFF_PASSWORD);
    await click(page.getByRole('button', { name: 'Se connecter' }));
    await see('Ajoutez votre numéro de téléphone', 20_000);
    await see('Étape 1 sur 3', 5_000);
    step('connexion par e-mail et mot de passe ; message identique pour un mauvais mot de passe ; étape du téléphone imposée');
    await fill('Numéro de téléphone', '6 39 98 00 22');
    await requestCodeInUi();
    await see('Code de vérification', 15_000);
    await visible(page.locator('input[aria-label="Chiffre 1 sur 6"]')).click();
    await page.keyboard.type('123456'); await sleep(200);
    await tap('Valider');
    await see('Votre profil', 20_000);
    await see('Étape 2 sur 3', 5_000);
    step('numéro ajouté par code SMS, puis profil (étape 2 sur 3)');

    // Lot B (T6) : profil, biométrie, compte prêt, puis vérification N1 jusqu’à « Identité vérifiée » (KYC simulé du
    // serveur : kyc_simulated_result = APPROVED sur le projet de développement) [V-02, V-06].
    await fill('Nom complet', 'Awa Ndongo (test e2e)'); await tap('Choisir un pays'); await tap('France'); await tap('Continuer');
    await passBiometricsIfShown('Votre compte est prêt');
    await see('Votre compte est prêt', 20_000);
    await tap('Vérifier mon identité');
    await see('Particulier', 15_000);
    await click(page.getByRole('button', { name: 'Passer au niveau N1' }));
    await see('Votre pièce d’identité', 15_000);
    for (const side of ['Recto', 'Verso']) {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click(page.getByRole('button', { name: new RegExp(`^${side} :`) }))]);
      await chooser.setFiles(path.join(FIXTURES, 'piece_identite.png'));
      await see('Photo prise', 15_000);
    }
    await tap('Continuer');
    const [selfie] = await Promise.all([page.waitForEvent('filechooser'), tap('Prendre le selfie')]);
    await selfie.setFiles(path.join(FIXTURES, 'piece_identite.png'));
    await tap('Continuer');
    await see('Vérifiez avant d’envoyer', 15_000);
    await see('Awa Ndongo (test e2e)', 5_000);
    await click(page.getByRole('checkbox'));
    await tap('Envoyer pour vérification');
    await see('Votre identité est vérifiée', 30_000);
    step('vérification N1 : pièce recto et verso, selfie, consentement ; KYC simulé ; « Identité vérifiée »');
  }

  // Lot E (T6, décision 6) : l’injection n’existe que dans l’export qui la déclare ; un export de production qui la
  // contient est bloqué par la garde de publication.
  if (!bundleHasInjection(DIST)) throw new Error('export des tests sans la fonction d’injection');
  if (bundleHasInjection(DIST_EMPTY)) throw new Error('export de production sans EXPO_PUBLIC_E2E_SCAN : la fonction d’injection y figure');
  const scanProd = await serve(DIST_SCAN_PROD);
  try {
    await page.goto(scanProd.base, { waitUntil: 'networkidle' });
    await see('Build non conforme', 20_000);
    await see('EXPO_PUBLIC_E2E_SCAN', 5_000, false);
  } finally { scanProd.server.close(); }
  step('garde de publication : export de production avec EXPO_PUBLIC_E2E_SCAN bloqué ; sans la variable, aucune injection livrée');

  // Sans configuration : build de production bloqué par la garde de boutique (inchangée) ; build interne déclaré ou
  // développement : écran « Configuration manquante ». Jamais de repli sur le simulateur.
  await page.goto(empty.base, { waitUntil: 'networkidle' });
  await see('Build non conforme', 20_000);
  await see('EXPO_PUBLIC_API est absente', 5_000, false);
  if (await topmost(page.getByText(/simulateur/))) throw new Error('la garde parle du simulateur alors que la variable est absente');
  step('build de production sans configuration : bloqué par la garde de boutique');
  await page.goto(emptyInternal.base, { waitUntil: 'networkidle' });
  await see('Configuration manquante', 20_000);
  await see('EXPO_PUBLIC_API', 5_000, false);
  if (await topmost(page.getByText('Recevoir le code'))) throw new Error('sans configuration, l’écran de connexion s’affiche');
  step('build interne sans configuration : écran « Configuration manquante »');

  if (pageErrors.length) throw new Error(`erreurs de page : ${pageErrors.join(' | ')}`);
} catch (e) {
  failed = true;
  console.error('Échec :', e.message);
  const shot = path.join(OUT, 'echec.png');
  await page.screenshot({ path: shot }).catch(() => undefined);
  console.error('Capture :', shot, '— URL :', page.url());
} finally {
  await resetAccount().catch((e) => console.error('Nettoyage :', e.message));
  await resetAccount(REQUESTER_PHONE).catch((e) => console.error('Nettoyage :', e.message));
  await setPrimaryRole(REQUESTER_PHONE, 'REQUESTER').catch((e) => console.error('Nettoyage :', e.message));   // lot E
  await browser.close();
  main.server.close(); empty.server.close(); emptyInternal.server.close();
}
console.log(`\n${steps.length} étapes réussies${failed ? ' ; ÉCHEC' : ''}.`);
process.exitCode = failed ? 1 : 0;
