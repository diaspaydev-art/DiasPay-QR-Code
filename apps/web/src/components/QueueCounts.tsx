'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { listDisputes, listDossiers, listEnrolments, listEvidence, listSignals } from '@/lib/bo';
import { useStaff } from './StaffContext';

/** Nombre d’éléments à traiter par file (compteurs du menu et des notifications). `null` : pas encore lu ou illisible. */
export interface QueueCounts { dossiers: number | null; preuves: number | null; enrolements: number | null; litiges: number | null; signalements: number | null }
const EMPTY: QueueCounts = { dossiers: null, preuves: null, enrolements: null, litiges: null, signalements: null };
const Ctx = createContext<QueueCounts>(EMPTY);

const count = async (p: Promise<unknown[]>): Promise<number | null> => { try { return (await p).length; } catch { return null; } };

/**
 * Lit les files du bureau avec les droits de l’agent (vues et fonctions existantes ; aucune donnée nouvelle) : à chaque
 * changement de page et toutes les 60 s. Litiges : administrateurs seulement, litiges non résolus.
 */
export function QueueCountsProvider({ children }: { children: React.ReactNode }) {
  const staff = useStaff();
  const path = usePathname();
  const [counts, setCounts] = useState<QueueCounts>(EMPTY);
  const load = useCallback(async () => {
    const [dossiers, preuves, enrolements, signalements, litiges] = await Promise.all([
      count(listDossiers()), count(listEvidence()), count(listEnrolments()), count(listSignals()),
      staff.role === 'ADMIN' ? count(listDisputes().then((r) => r.filter((d) => d.status !== 'RESOLVED'))) : Promise.resolve(null),
    ]);
    setCounts({ dossiers, preuves, enrolements, litiges, signalements });
  }, [staff.role]);
  useEffect(() => { void load(); }, [load, path]);
  useEffect(() => { const id = setInterval(() => void load(), 60_000); return () => clearInterval(id); }, [load]);
  return <Ctx.Provider value={counts}>{children}</Ctx.Provider>;
}

export const useQueueCounts = (): QueueCounts => useContext(Ctx);
