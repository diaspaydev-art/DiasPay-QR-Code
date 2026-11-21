import { useSyncExternalStore } from 'react';
import { sidesFor } from '@diaspay/domain';
import type { DocumentSide, IdDocumentType } from '@diaspay/domain';
import type { PickedFile } from '@/features/need/pickFile';

/**
 * Lot B (T6) : saisie en cours de la vérification N1 (F2-02 à F2-04), en mémoire seulement : les photos restent sur
 * l’appareil jusqu’à l’envoi (récapitulatif), puis la saisie est effacée. Rien n’est écrit dans un stockage persistant.
 */
export interface EnrolmentDraft {
  documentType: IdDocumentType;
  sides: Partial<Record<DocumentSide, PickedFile>>;
  selfie?: PickedFile;
}

const empty = (): EnrolmentDraft => ({ documentType: 'ID_CARD', sides: {} });
let draft: EnrolmentDraft = empty();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export function useEnrolmentDraft(): EnrolmentDraft {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => draft, () => draft);
}
export const getEnrolmentDraft = (): EnrolmentDraft => draft;

/** Changer de type de pièce efface les faces déjà prises (elles ne correspondent plus). */
export function setDocumentType(t: IdDocumentType): void {
  if (t === draft.documentType) return;
  draft = { ...draft, documentType: t, sides: {} };
  emit();
}
export function setSide(side: DocumentSide, file: PickedFile): void { draft = { ...draft, sides: { ...draft.sides, [side]: file } }; emit(); }
export function setSelfie(file: PickedFile): void { draft = { ...draft, selfie: file }; emit(); }
export function resetEnrolmentDraft(): void { draft = empty(); emit(); }

/** La pièce est complète : toutes les faces du type choisi (recto et verso, ou page avec photo). */
export const pieceComplete = (d: EnrolmentDraft): boolean => sidesFor(d.documentType).every((s) => !!d.sides[s]);

/** Fichier simulé (mode simulateur, démonstration) : une image JPEG minimale, sans appareil photo. */
export const SIMULATED_PHOTO: PickedFile = {
  uri: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  name: 'simulation.jpg', mimeType: 'image/jpeg', sizeBytes: 160,
};
