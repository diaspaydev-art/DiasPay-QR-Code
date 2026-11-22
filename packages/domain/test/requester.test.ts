import { describe, expect, it } from 'vitest';
import { dashboardGroup, featuredTrancheIndex } from '../src';

const now = new Date('2026-11-21T10:00:00.000Z');
describe('lot D (T2) : groupes du tableau de bord du demandeur [S-01, S-02]', () => {
  it('terminée : close ou annulée (y compris rejetée par le bureau)', () => {
    expect(dashboardGroup('CLOSED', [{ status: 'PAID' }], now)).toBe('DONE');
    expect(dashboardGroup('CANCELLED', [{ status: 'CANCELLED' }], now)).toBe('DONE');
  });
  it('à traiter : question en cours, ou échéance impayée dont la date est passée', () => {
    expect(dashboardGroup('ACTIVE', [{ status: 'INFO_REQUESTED' }], now)).toBe('TO_DO');
    expect(dashboardGroup('ACTIVE', [{ status: 'SUBMITTED', dueDate: '2026-11-20' }], now)).toBe('TO_DO');
    expect(dashboardGroup('ACTIVE', [{ status: 'PAID', dueDate: '2026-11-01' }, { status: 'DRAFT', dueDate: '2027-01-15' }], now)).toBe('IN_PROGRESS');
  });
  it('en cours : le reste (soumise, en revue, suspendue, paiement en cours)', () => {
    expect(dashboardGroup('ACTIVE', [{ status: 'SUBMITTED', dueDate: '2026-11-21' }], now)).toBe('IN_PROGRESS');
    expect(dashboardGroup('PENDING_REVIEW', [{ status: 'DRAFT' }], now)).toBe('IN_PROGRESS');
    expect(dashboardGroup('SUSPENDED', [{ status: 'SUBMITTED' }], now)).toBe('IN_PROGRESS');
  });
  it('demande mise en avant : question, puis retard, puis ouverte, puis programmée, sinon la dernière', () => {
    expect(featuredTrancheIndex([{ status: 'PAID' }, { status: 'SUBMITTED' }, { status: 'INFO_REQUESTED' }], now)).toBe(2);
    expect(featuredTrancheIndex([{ status: 'SUBMITTED' }, { status: 'SUBMITTED', dueDate: '2026-11-01' }], now)).toBe(1);
    expect(featuredTrancheIndex([{ status: 'PAID' }, { status: 'DRAFT' }], now)).toBe(1);
    expect(featuredTrancheIndex([{ status: 'PAID' }, { status: 'PAID' }], now)).toBe(1);
  });
});
