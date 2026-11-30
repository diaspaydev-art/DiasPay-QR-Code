/**
 * Finition (T6, décision Q6) : typographie française des textes de traduction. L’espace ordinaire qui précède « : ; ? ! »
 * ou qui borde les guillemets « » devient une espace insécable (U+00A0) : la ponctuation ne passe jamais seule à la ligne.
 * À appliquer au dictionnaire français seulement, avant l’insertion des paramètres : la saisie de l’utilisateur, insérée
 * ensuite, n’est jamais modifiée. Idempotent (une espace déjà insécable reste telle quelle).
 */
export const NBSP = ' ';
export function frenchSpacing(text: string): string {
  return text.replace(/ ([:;?!»])/g, `${NBSP}$1`).replace(/« /g, `«${NBSP}`);
}
/** Dictionnaire français, chaque texte passé par frenchSpacing (calculé une fois, au chargement). */
export function withFrenchSpacing<K extends string>(dict: Readonly<Record<K, string>>): Record<K, string> {
  return Object.fromEntries(Object.entries(dict).map(([k, v]) => [k, frenchSpacing(v as string)])) as Record<K, string>;
}
