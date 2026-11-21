import { DomainError } from './types';
import type { Currency } from './types';

// Lot X version 2 (X4, K3) : enrôlement et niveaux. Miroir de 0020_lotx2_x4.sql (mêmes règles, mêmes codes).
// N0 compte de base ; N1 particulier (pièce d’identité et selfie) ; N2 commerçant (N1 du représentant, immatriculation,
// justificatif d’activité) ; N3 institution (documents légaux, mandat du représentant, revue manuelle par le bureau).

export type EnrolmentLevel = 'N0' | 'N1' | 'N2' | 'N3';
export const ENROLMENT_LEVELS: readonly EnrolmentLevel[] = ['N0', 'N1', 'N2', 'N3'];
/** Lot B : RESUBMIT_REQUESTED = une pièce précise est à reprendre, avec son motif (les pièces acceptées sont conservées). */
export type EnrolmentCaseStatus = 'SUBMITTED' | 'IN_REVIEW' | 'RESUBMIT_REQUESTED' | 'APPROVED' | 'REJECTED';
export const ENROLMENT_CASE_STATUSES: readonly EnrolmentCaseStatus[] = ['SUBMITTED', 'IN_REVIEW', 'RESUBMIT_REQUESTED', 'APPROVED', 'REJECTED'];
export type EnrolmentRoute = 'KYC' | 'MANUAL';
export type KycResult = 'APPROVED' | 'REJECTED' | 'REVIEW' | 'RESUBMIT';
export const KYC_RESULTS: readonly KycResult[] = ['APPROVED', 'REJECTED', 'REVIEW', 'RESUBMIT'];
/** Lot B : statut d’une pièce (SUPERSEDED : remplacée par une reprise, masquée au titulaire). */
export type EnrolmentDocumentStatus = 'SUBMITTED' | 'ACCEPTED' | 'RESUBMIT' | 'REJECTED' | 'SUPERSEDED';
export const ENROLMENT_DOCUMENT_STATUSES: readonly EnrolmentDocumentStatus[] = ['SUBMITTED', 'ACCEPTED', 'RESUBMIT', 'REJECTED', 'SUPERSEDED'];
/** Lot B : pièce d’identité (N1) et face photographiée. */
export type IdDocumentType = 'ID_CARD' | 'PASSPORT' | 'RESIDENCE_PERMIT';
export const ID_DOCUMENT_TYPES: readonly IdDocumentType[] = ['ID_CARD', 'PASSPORT', 'RESIDENCE_PERMIT'];
export type DocumentSide = 'FRONT' | 'BACK' | 'PHOTO_PAGE';
/** Faces exigées : recto et verso, ou la page avec photo d’un passeport (miroir de _check_enrolment_documents). */
export const sidesFor = (t: IdDocumentType): readonly DocumentSide[] => (t === 'PASSPORT' ? ['PHOTO_PAGE'] : ['FRONT', 'BACK']);
/** Taille maximale d’une pièce d’identité (bucket « identity » : 10 Mo). */
export const IDENTITY_MAX_BYTES = 10 * 1024 * 1024;
export const IDENTITY_MIME_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'application/pdf'];

/**
 * Lot B (exigence 5.3) : consentement au traitement des pièces par DiasPay et son partenaire de vérification. Le texte
 * exact est publié côté serveur (consent_texts, migration 0038) ; une nouvelle rédaction est une nouvelle version.
 * Test : packages/domain/test/enrolment.test.ts vérifie que ces textes sont ceux de la migration.
 */
export const IDENTITY_CONSENT = {
  purpose: 'IDENTITY_VERIFICATION',
  version: 'identite-2026-11-21',
  text: {
    fr: 'J’accepte que DiasPay et son partenaire de vérification traitent ces documents pour vérifier mon identité.',
    en: 'I agree that DiasPay and its verification partner process these documents to verify my identity.',
  },
} as const;
export interface ConsentInput { purpose: 'IDENTITY_VERIFICATION'; version: string; locale: 'fr' | 'en' }
export type EnrolmentDocumentKind =
  | 'ID_DOCUMENT' | 'SELFIE' | 'BUSINESS_REGISTRATION' | 'NIU_CERTIFICATE' | 'ACTIVITY_PROOF' | 'LEGAL_DOCUMENTS' | 'REPRESENTATIVE_MANDATE';

/** Pièces exigées par niveau demandé (miroir de _enrolment_required_kinds). */
export const ENROLMENT_REQUIREMENTS: Record<Exclude<EnrolmentLevel, 'N0'>, readonly EnrolmentDocumentKind[]> = {
  N1: ['ID_DOCUMENT', 'SELFIE'],
  N2: ['BUSINESS_REGISTRATION', 'NIU_CERTIFICATE', 'ACTIVITY_PROOF'],   // lot B (0040) : extrait RCCM, attestation NIU, justificatif
  N3: ['LEGAL_DOCUMENTS', 'REPRESENTATIVE_MANDATE'],
};
export const ENROLMENT_DOCUMENT_KINDS: readonly EnrolmentDocumentKind[] = [
  'ID_DOCUMENT', 'SELFIE', 'BUSINESS_REGISTRATION', 'ACTIVITY_PROOF', 'LEGAL_DOCUMENTS', 'REPRESENTATIVE_MANDATE', 'NIU_CERTIFICATE',
];

/** Lot B (T7) : informations de l’activité d’un dossier N2 (miroir de _check_enrolment_data). */
export type BusinessType = 'COMMERCE' | 'SERVICE_PROVIDER';
export const BUSINESS_TYPES: readonly BusinessType[] = ['COMMERCE', 'SERVICE_PROVIDER'];
export interface BusinessData { legalName: string; businessType: BusinessType; rccm: string; niu: string }
/** Aucun format officiel fourni : forme prudente seulement (3 à 40 caractères, lettres, chiffres, espace, « / », « . », « - »). */
const REGISTRY_RE = /^[A-Za-z0-9/. -]{3,40}$/;
export function checkBusinessData(data: Record<string, string> | undefined): void {
  const d = data ?? {};
  const name = (d.legalName ?? '').trim();
  if (name.length < 2 || name.length > 120) throw new DomainError('VALIDATION', 'Raison sociale manquante');
  if (!(BUSINESS_TYPES as readonly string[]).includes(d.businessType ?? '')) throw new DomainError('VALIDATION', 'Type d’activité inconnu');
  for (const k of ['rccm', 'niu'] as const) {
    if (!REGISTRY_RE.test((d[k] ?? '').trim())) throw new DomainError('VALIDATION', `Numéro ${k.toUpperCase()} manquant ou mal formé`);
  }
}

export const levelRank = (l: EnrolmentLevel | undefined): number => ENROLMENT_LEVELS.indexOf(l ?? 'N0');

export type InitiatorRole = 'PAYER' | 'REQUESTER' | 'PROVIDER';
/** Niveau requis pour initier (miroir de _required_level) : demandeur N1, prestataire (commerçant) N2, payeur N0. */
export function requiredLevelToInitiate(role: InitiatorRole): EnrolmentLevel {
  return role === 'PROVIDER' ? 'N2' : role === 'REQUESTER' ? 'N1' : 'N0';
}

/** Contrôle de save_draft et de la soumission (ENROLMENT_REQUIRED ; le serveur ajoute le détail : niveau requis et actuel). */
export function checkInitiation(level: EnrolmentLevel | undefined, role: InitiatorRole): void {
  const required = requiredLevelToInitiate(role);
  if (levelRank(level) < levelRank(required)) {
    throw new DomainError('ENROLMENT_REQUIRED', `Niveau d’enrôlement ${required} requis pour initier une demande`);
  }
}

/** Route d’un dossier : N1 passe par l’adaptateur KYC ; lot B (décision B-4) : N2 et N3 par la revue interne. */
export const enrolmentRoute = (level: EnrolmentLevel): EnrolmentRoute => (level === 'N1' ? 'KYC' : 'MANUAL');

export interface EnrolmentDocumentInput {
  kind: string; path: string; contentHash?: string; mimeType?: string; sizeBytes?: number;
  /** Lot B : type de pièce d’identité et face (ID_DOCUMENT seulement). */
  documentType?: IdDocumentType; side?: DocumentSide;
}

/** Lot B : contrôle d’un fichier de pièce (miroir de _check_enrolment_file). */
export function checkIdentityFile(userId: string, d: Pick<EnrolmentDocumentInput, 'path' | 'contentHash' | 'mimeType' | 'sizeBytes'>): void {
  const pathRe = new RegExp(`^${userId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[A-Za-z0-9._/-]{1,200}$`);
  if (!pathRe.test(d.path) || d.path.includes('..')) throw new DomainError('VALIDATION', 'Chemin de pièce invalide');
  if (!d.contentHash) throw new DomainError('HASH_REQUIRED', 'Empreinte de la pièce obligatoire');
  if (!/^[0-9a-fA-F]{64}$/.test(d.contentHash)) throw new DomainError('HASH_INVALID', 'Empreinte invalide');
  if (d.sizeBytes !== undefined && (d.sizeBytes <= 0 || d.sizeBytes > IDENTITY_MAX_BYTES)) throw new DomainError('FILE_TOO_LARGE', 'Pièce vide ou de plus de 10 Mo');
  if (d.mimeType && !IDENTITY_MIME_TYPES.includes(d.mimeType)) throw new DomainError('FILE_TYPE', 'Format attendu : JPEG, PNG ou PDF');
}

/** Contrôle d’une soumission (miroir de submit_enrolment, dans le même ordre ; lot B : pièce complète et consentement). */
export function checkEnrolmentSubmission(input: {
  userId: string; current: EnrolmentLevel | undefined; requested: string; hasOpenCase: boolean; documents: readonly EnrolmentDocumentInput[];
  consents?: readonly ConsentInput[]; data?: Record<string, string>;
}): void {
  const req = input.requested as EnrolmentLevel;
  if (!['N1', 'N2', 'N3'].includes(req)) throw new DomainError('VALIDATION', 'Niveau demandé invalide');
  if (levelRank(req) <= levelRank(input.current)) throw new DomainError('ALREADY_ENROLLED', 'Niveau déjà atteint');
  if (req !== 'N1' && levelRank(input.current) < 1) {
    throw new DomainError('ENROLMENT_REQUIRED', 'Le niveau N1 du représentant est requis d’abord');
  }
  if (input.hasOpenCase) throw new DomainError('ENROLMENT_PENDING', 'Un dossier d’enrôlement est déjà en cours');
  if (input.documents.length === 0 || input.documents.length > 10) throw new DomainError('VALIDATION', 'Pièces du dossier manquantes');
  for (const d of input.documents) checkIdentityFile(input.userId, d);
  const kinds = input.documents.map((d) => d.kind);
  const missing = ENROLMENT_REQUIREMENTS[req as Exclude<EnrolmentLevel, 'N0'>].find((k) => !kinds.includes(k));
  if (missing) throw new DomainError('DOCUMENT_REQUIRED', `Pièce obligatoire manquante : ${missing}`);
  if (req === 'N1') {
    const ids = input.documents.filter((d) => d.kind === 'ID_DOCUMENT');
    const types = [...new Set(ids.map((d) => d.documentType))];
    if (types.length !== 1 || !types[0] || !ID_DOCUMENT_TYPES.includes(types[0])) throw new DomainError('VALIDATION', 'Type de pièce d’identité manquant ou multiple');
    const sides = ids.map((d) => d.side);
    const need = sidesFor(types[0]);
    const lacking = need.find((x) => !sides.includes(x));
    if (lacking) throw new DomainError('DOCUMENT_REQUIRED', `Face manquante : ${lacking}`);
    if (sides.length !== need.length) throw new DomainError('VALIDATION', 'Une photo par face attendue');
    if (kinds.filter((k) => k === 'SELFIE').length !== 1) throw new DomainError('VALIDATION', 'Un selfie est attendu');
  }
  if (req === 'N2') checkBusinessData(input.data);
  if ((req === 'N1' || req === 'N2') && !(input.consents ?? []).some((c) => c.purpose === IDENTITY_CONSENT.purpose && c.version === IDENTITY_CONSENT.version)) {
    throw new DomainError('CONSENT_REQUIRED', 'Consentement au traitement des pièces requis');
  }
  if (kinds.some((k) => !(ENROLMENT_DOCUMENT_KINDS as readonly string[]).includes(k))) throw new DomainError('VALIDATION', 'Type de pièce inconnu');
}

// ——— Plafonds (point ouvert 1 : aucune valeur fournie, aucune inventée) ———

/** Ligne de enrolment_limits. Valeur absente : pas de plafond pour cette fenêtre. */
export interface EnrolmentLimit { level: EnrolmentLevel; currency: Currency; perOperationMinor?: number; perDayMinor?: number; perMonthMinor?: number; devOnly?: boolean }
export type LimitsWhenMissing = 'REFUSE' | 'ALLOW';

/**
 * Plafonds du payeur à l’acceptation d’une demande (miroir de _check_payer_limits) : ligne absente → refus prudent
 * (LIMITS_NOT_CONFIGURED) sauf réglage explicite ALLOW ; sinon par paiement, puis jour et mois civils UTC
 * (montants des tentatives en cours ou confirmées, dans la devise de la demande).
 */
export function checkLimits(input: {
  limit: EnrolmentLimit | undefined; level: EnrolmentLevel; currency: Currency; amountMinor: number;
  usedTodayMinor: number; usedThisMonthMinor: number; whenMissing?: LimitsWhenMissing;
}): void {
  const l = input.limit;
  if (!l) {
    if (input.whenMissing === 'ALLOW') return;
    throw new DomainError('LIMITS_NOT_CONFIGURED', 'Plafonds non configurés pour ce niveau : paiement refusé par prudence');
  }
  if (l.perOperationMinor != null && input.amountMinor > l.perOperationMinor) {
    throw new DomainError('LIMIT_EXCEEDED', 'Plafond par paiement dépassé');
  }
  if (l.perDayMinor != null && input.usedTodayMinor + input.amountMinor > l.perDayMinor) {
    throw new DomainError('LIMIT_EXCEEDED', 'Plafond journalier dépassé');
  }
  if (l.perMonthMinor != null && input.usedThisMonthMinor + input.amountMinor > l.perMonthMinor) {
    throw new DomainError('LIMIT_EXCEEDED', 'Plafond mensuel dépassé');
  }
}

/** Lignes de développement du simulateur (miroir de l’amorçage mock_mode) : tous niveaux et devises, sans plafond. */
export const DEV_ENROLMENT_LIMITS: readonly EnrolmentLimit[] = ENROLMENT_LEVELS.flatMap((level) =>
  (['XAF', 'EUR', 'USD'] as const).map((currency) => ({ level, currency, devOnly: true })));

// ——— KycPort (N1, N2) ———

export interface KycCheckInput { caseId: string; userId: string; level: 'N1' | 'N2'; documents: readonly EnrolmentDocumentInput[] }
/** Lot B : RESUBMIT désigne une pièce (indice dans documents) et son motif. */
export interface KycCheckResult { result: KycResult; reference: string; reason?: string; provider: string; documentIndex?: number }

/** Prestataire de vérification d’identité. L’adaptateur réel appellera apply_kyc_result (rôle service) ; pas encore choisi. */
export interface KycPort {
  readonly provider: string;
  check(input: KycCheckInput): Promise<KycCheckResult>;
}

/** Issue du KYC simulé (réglage dev_only kyc_simulated_result) : RESUBMIT_BACK = verso, ou page avec photo, à reprendre. */
export type SimulatedKycOutcome = 'APPROVED' | 'REJECTED' | 'REVIEW' | 'RESUBMIT_BACK';
export const SIMULATED_KYC_OUTCOMES: readonly SimulatedKycOutcome[] = ['APPROVED', 'REJECTED', 'REVIEW', 'RESUBMIT_BACK'];

/**
 * Adaptateur simulé : résultat configurable (comme app_config.kyc_simulated_result), éventuellement par dossier. Miroir de
 * _simulate_kyc : après une reprise (resubmission), RESUBMIT_BACK accepte (pas de boucle).
 */
export class SimulatedKycAdapter implements KycPort {
  readonly provider = 'SIMULATED';
  private n = 0;
  constructor(private readonly opts: { result?: SimulatedKycOutcome | ((input: KycCheckInput) => SimulatedKycOutcome) } = {}) {}
  setResult(result: SimulatedKycOutcome): void { (this.opts as { result?: SimulatedKycOutcome }).result = result; }
  async check(input: KycCheckInput & { resubmission?: boolean }): Promise<KycCheckResult> {
    const out = typeof this.opts.result === 'function' ? this.opts.result(input) : (this.opts.result ?? 'APPROVED');
    const reference = `SIMKYC-${++this.n}`;
    if (out === 'RESUBMIT_BACK') {
      if (input.resubmission) return { result: 'APPROVED', reference, provider: this.provider };
      let i = input.documents.findIndex((d) => d.side === 'BACK' || d.side === 'PHOTO_PAGE');
      if (i < 0) i = 0;
      return { result: 'RESUBMIT', reference, provider: this.provider, documentIndex: i,
        reason: 'Photo floue (simulation) : reprenez-la en pleine lumière, la pièce bien à plat.' };
    }
    return { result: out, reference, provider: this.provider, ...(out === 'REJECTED' ? { reason: 'Refus simulé' } : {}) };
  }
}

/** Effet d’un résultat KYC sur un dossier (miroir de _apply_kyc) : un dossier tranché ne change plus. */
export function applyKycResult(status: EnrolmentCaseStatus, result: KycResult): EnrolmentCaseStatus {
  if (status === 'APPROVED' || status === 'REJECTED') return status;
  if (status === 'RESUBMIT_REQUESTED') return status;
  return result === 'APPROVED' ? 'APPROVED' : result === 'REJECTED' ? 'REJECTED' : result === 'RESUBMIT' ? 'RESUBMIT_REQUESTED' : status;
}
