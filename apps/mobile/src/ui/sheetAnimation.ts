// Module pur (sans React Native), testé : test/finition.test.ts.
/** Feuille qui monte du bas : aucun glissement si le mouvement est réduit (finition, accessibilité). */
export const sheetAnimation = (reduced: boolean): 'slide' | 'none' => (reduced ? 'none' : 'slide');
