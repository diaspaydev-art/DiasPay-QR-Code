import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Finition (T6, accessibilité) : réglage « Réduire les animations » du téléphone (iOS : Mouvement réduit ; Android :
 * Supprimer les animations), lu au montage puis suivi en direct. Le web répond « non » (aucune préférence lue ici).
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduced(v); }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) => setReduced(v));
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduced;
}

export { sheetAnimation } from './sheetAnimation';
