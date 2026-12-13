/**
 * Remplace chaque paramètre {nom} d’un texte, à toutes ses occurrences (ex. « Au moins {min} caractères ({n} sur {min}) »).
 * Une valeur qui finit par un point (date abrégée « 12 déc. », abréviation) absorbe le point de phrase qui la suit :
 * « Payée le {date}. » donne « Payée le 12 déc. », jamais « 12 déc.. » (correctifs-rc3).
 */
export function fillParams(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  let s = text;
  for (const [k, v] of Object.entries(params)) {
    const value = String(v);
    const parts = s.split(`{${k}}`);
    if (value.endsWith('.')) for (let i = 1; i < parts.length; i++) if (parts[i]!.startsWith('.') && !parts[i]!.startsWith('..')) parts[i] = parts[i]!.slice(1);
    s = parts.join(value);
  }
  return s;
}
