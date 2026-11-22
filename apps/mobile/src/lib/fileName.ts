// Lot C (T3) : nom de fichier local d’une pièce. Module pur, testé.

/** Nom de fichier sûr (aucun séparateur de chemin), avec l’extension du type. */
export function safeName(name: string, mimeType: string): string {
  const base = name.replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^\.+/, '').slice(0, 80) || 'piece';
  const ext = mimeType === 'application/pdf' ? '.pdf' : mimeType === 'image/png' ? '.png' : mimeType === 'image/jpeg' ? '.jpg' : '';
  return ext && !base.toLowerCase().endsWith(ext) ? `${base}${ext}` : base;
}
