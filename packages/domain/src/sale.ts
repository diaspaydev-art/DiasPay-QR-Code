import type { RequestModule } from './modules';
import { DomainError } from './types';

// Lot E : vente d’un commerçant et QR de présentation (critères M-01, M-02, M-06).
//
// Une vente est une opération du module RETAIL (« Achat en magasin ») : règlement direct, une seule demande, aucun
// bénéficiaire, aucune pièce. Elle ne naît que par create_sale (commerçant N2 au moins) ; le module est fermé à l’assistant
// « Nouvelle demande » et absent de la liste des types de besoin. Miroir de la ligne RETAIL de request_modules (0053).

export const SALE_MODULE_CODE = 'RETAIL';

export const SALE_MODULE: RequestModule = {
  code: SALE_MODULE_CODE,
  labels: { fr: 'Achat en magasin', en: 'In-store purchase' },
  descriptions: { fr: 'Vente d’un commerçant vérifié, payée en magasin', en: 'Sale by a verified merchant, paid in store' },
  enabled: false,
  wave: 1,
  settlementMode: 'DIRECT',
  releaseMode: 'PROVIDER_CONFIRM',
  contestHours: 48,
  dualValidation: false,
  platformReview: 'NEVER',
  multiplePayers: false,
  requiredDocuments: [],
  displayOrder: 99,
  beneficiaryMode: 'NONE',
};

/** Le module des ventes n’apparaît jamais dans la liste des types de besoin (assistant, demande d’un prestataire). */
export function withoutSaleModule<T extends { code: string }>(modules: readonly T[]): T[] {
  return modules.filter((m) => m.code !== SALE_MODULE_CODE);
}

/** Détail de la vente : 3 à 200 caractères après suppression des espaces de bord (miroir de create_sale). */
export const SALE_DETAIL_MIN = 3;
export const SALE_DETAIL_MAX = 200;

export interface SaleInput { amountMinor: number; detail: string; payerPhone?: string }

/** Contrôles de create_sale avant l’appel (le serveur les refait) : VALIDATION. */
export function checkSaleInput(input: SaleInput): { amountMinor: number; detail: string; payerPhone?: string } {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) throw new DomainError('VALIDATION', 'Montant de la vente requis');
  const detail = input.detail.trim();
  if (detail.length < SALE_DETAIL_MIN || detail.length > SALE_DETAIL_MAX) {
    throw new DomainError('VALIDATION', `Détail de la vente : ${SALE_DETAIL_MIN} à ${SALE_DETAIL_MAX} caractères`);
  }
  const payerPhone = input.payerPhone?.trim() || undefined;
  return { amountMinor: input.amountMinor, detail, ...(payerPhone ? { payerPhone } : {}) };
}

// ——— QR de présentation : DPP1:<référence> ———
// La référence est opaque (32 caractères hexadécimaux), à usage unique, de courte durée (presentation_token_ttl_seconds) ;
// le serveur n’en garde que l’empreinte. Le QR ne porte ni montant, ni nom, ni lien : le client lit le nom du commerçant et
// le montant auprès du serveur, après une prise en charge valide.

export const PRESENTATION_PREFIX = 'DPP1';
const PRESENTATION_REF_RE = /^[0-9a-f]{32}$/;

export function encodePresentation(reference: string): string {
  const ref = reference.trim().toLowerCase();
  if (!PRESENTATION_REF_RE.test(ref)) throw new DomainError('VALIDATION', 'Référence de présentation invalide');
  return `${PRESENTATION_PREFIX}:${ref}`;
}

/**
 * Texte lu par le lecteur : la référence si c’est un QR de présentation DiasPay, sinon null (le lecteur affiche alors un
 * message neutre, sans rien envoyer au serveur). Aucune autre forme n’est acceptée : ni lien, ni eQR, ni référence nue.
 */
export function decodePresentation(text: string): string | null {
  const m = /^DPP1:([0-9a-fA-F]{32})$/.exec(text.trim());
  return m ? m[1]!.toLowerCase() : null;
}

/** Secondes restantes avant l’expiration du QR (0 au plus tôt). */
export function presentationSecondsLeft(expiresAt: string, now: Date): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now.getTime()) / 1000));
}
