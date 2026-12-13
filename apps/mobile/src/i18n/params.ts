/** Remplace chaque paramètre {nom} d’un texte, à toutes ses occurrences (ex. « Au moins {min} caractères ({n} sur {min}) »). */
export function fillParams(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  let s = text;
  for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
