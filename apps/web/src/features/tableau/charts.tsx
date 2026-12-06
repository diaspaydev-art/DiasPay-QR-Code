'use client';
import { useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';

import { t } from '@/i18n';
import type { DashboardDay } from '@/lib/bo';
import { dayLabel, labelStep, maxOf, niceMax, percent } from './model';

/**
 * Graphiques du tableau de bord (maquette W-00) : couleurs des séries prises dans les jetons `chart` (variables CSS
 * --chart-1 à --chart-4), un seul axe, et chaque valeur écrite en clair (les séries 2 à 4 sont sous 3:1 sur blanc).
 * Aucun style en ligne : les dimensions sont des attributs SVG.
 */

const W = 760; const H = 260; const L = 40; const R = 12; const T = 12; const B = 28;
const PW = W - L - R; const PH = H - T - B;

/** Courbe par jour (demandes soumises, paiements confirmés), info-bulle à la souris et au clavier, tableau des données. */
export function DayCurve({ series, rangeFrom, rangeTo }: { series: DashboardDay[]; rangeFrom: string; rangeTo: string }) {
  const [idx, setIdx] = useState<number | null>(null);
  const count = series.length;
  if (count === 0) return null;
  const top = niceMax(maxOf(series.flatMap((d) => [d.submitted, d.paid])));
  const x = (i: number) => L + (PW * (i + 0.5)) / count;
  const y = (v: number) => T + PH * (1 - v / top);
  const path = (k: 'submitted' | 'paid') => series.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join(' ');
  const area = `${path('submitted')} L${x(count - 1).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;
  const step = labelStep(count);
  const ticks = [0, 1, 2, 3, 4].map((k) => (top * k) / 4);
  const point = (i: number) => t('tab.curve.point', { day: dayLabel(series[i]!.day), s: series[i]!.submitted, p: series[i]!.paid });
  const last = series[count - 1]!;

  function onMove(e: MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setIdx(Math.min(count - 1, Math.max(0, Math.floor(((px - L) / PW) * count))));
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const cur = idx ?? count - 1;
    const next = e.key === 'ArrowLeft' ? cur - 1 : e.key === 'ArrowRight' ? cur + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1
      : e.key === 'Escape' ? null : undefined;
    if (next === undefined) return;
    e.preventDefault();
    setIdx(next === null ? null : Math.min(count - 1, Math.max(0, next)));
  }

  const tip = idx == null ? null : (() => {
    const d = series[idx]!; const cx = x(idx); const bx = Math.min(Math.max(cx - 70, L), W - R - 140);
    return (
      <g className="curve-hl" aria-hidden="true">
        <line x1={cx} x2={cx} y1={T} y2={y(0)} className="curve-guide" />
        <circle cx={cx} cy={y(d.submitted)} r={5} className="curve-dot s1" />
        <circle cx={cx} cy={y(d.paid)} r={5} className="curve-dot s2" />
        <rect x={bx} y={T} width={140} height={44} rx={8} className="curve-tip" />
        <text x={bx + 10} y={T + 18} className="curve-tip-strong">{t('tab.curve.tipS', { n: d.submitted })}</text>
        <text x={bx + 10} y={T + 35} className="curve-tip-muted">{t('tab.curve.tipP', { n: d.paid, day: dayLabel(d.day) })}</text>
      </g>
    );
  })();

  return (
    <div className="curve">
      <ul className="legend" aria-hidden="true">
        <li><span className="swatch line s1" />{t('tab.series.submitted')}</li>
        <li><span className="swatch line s2" />{t('tab.series.paid')}</li>
      </ul>
      <div className="curve-frame" tabIndex={0} role="group" onKeyDown={onKey} onBlur={() => setIdx(null)}
        aria-label={t('tab.curve.label', { from: rangeFrom, to: rangeTo })}>
        <svg viewBox={`0 0 ${W} ${H}`} className="curve-svg" aria-hidden="true" onMouseMove={onMove} onMouseLeave={() => setIdx(null)}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="curve-grid" />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" className="curve-axis">{Math.round(v)}</text>
            </g>
          ))}
          <path d={area} className="curve-area" />
          <path d={path('submitted')} className="curve-line s1" />
          <path d={path('paid')} className="curve-line s2" />
          {count === 1 ? <><circle cx={x(0)} cy={y(last.submitted)} r={4} className="curve-dot s1" /><circle cx={x(0)} cy={y(last.paid)} r={4} className="curve-dot s2" /></> : null}
          <text x={x(count - 1)} y={y(last.submitted) - 8} textAnchor="end" className="curve-last">{last.submitted}</text>
          {series.map((d, i) => (i % step === 0 || i === count - 1) && (i === count - 1 || count - 1 - i >= step)
            ? <text key={d.day} x={x(i)} y={H - 8} textAnchor="middle" className="curve-axis">{dayLabel(d.day)}</text> : null)}
          {tip}
        </svg>
      </div>
      <p className="sr-only" aria-live="polite">{idx == null ? '' : point(idx)}</p>
      <details className="curve-table">
        <summary>{t('tab.curve.table')}</summary>
        <div className="curve-table-scroll">
          <table>
            <caption className="sr-only">{t('tab.curve.caption')}</caption>
            <thead><tr><th scope="col">{t('tab.col.day')}</th><th scope="col">{t('tab.series.submitted')}</th><th scope="col">{t('tab.series.paid')}</th></tr></thead>
            <tbody>{series.map((d) => <tr key={d.day}><th scope="row">{dayLabel(d.day)}</th><td>{d.submitted}</td><td>{d.paid}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Barre empilée (part de chaque élément) puis légende avec la valeur et le pourcentage écrits. */
export function StackedShares({ items, label }: { items: Array<{ key: string; label: string; value: number }>; label: string }) {
  const total = items.reduce((a, i) => a + i.value, 0);
  let acc = 0;
  return (
    <div className="shares">
      {total > 0 ? (
        <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="shares-bar" role="img" aria-label={label}>
          {items.map((i, k) => {
            const w = (i.value * 100) / total; const rx = acc; acc += w;
            return w > 0 ? <rect key={i.key} x={rx} y={0} width={Math.max(0, w - 0.4)} height={10} className={`fill-c${(k % 4) + 1}`} /> : null;
          })}
        </svg>
      ) : null}
      <ul className="shares-legend">
        {items.map((i, k) => (
          <li key={i.key}>
            <span className={`swatch fill-c${(k % 4) + 1}`} aria-hidden="true" />
            <span className="shares-name">{i.label}</span>
            <span className="num strong">{i.value}</span>
            <span className="num muted shares-pct">{percent(i.value, total) ?? 0}{' '}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barres horizontales d’une seule série (couleur 1), valeur et pourcentage écrits. */
export function HBars({ items }: { items: Array<{ key: string; label: string; value: number }> }) {
  const total = items.reduce((a, i) => a + i.value, 0);
  const max = maxOf(items.map((i) => i.value));
  return (
    <ul className="hbars">
      {items.map((i) => (
        <li key={i.key}>
          <span className="hbars-name">{i.label}</span>
          <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="hbars-bar" aria-hidden="true">
            <rect x={0} y={0} width={(i.value * 100) / max} height={10} rx={1} className="fill-c1" />
          </svg>
          <span className="num"><strong>{i.value}</strong> <span className="muted">{percent(i.value, total) ?? 0}{' '}%</span></span>
        </li>
      ))}
    </ul>
  );
}

/** Barre réussies / échouées d’un moyen de paiement (vert / rouge clair), valeurs écrites à côté. */
export function OkKoBar({ ok, ko, label }: { ok: number; ko: number; label: string }) {
  const total = ok + ko;
  const w = total > 0 ? (ok * 100) / total : 0;
  return (
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="okko" role="img" aria-label={label}>
      <rect x={0} y={0} width={100} height={10} className="okko-ko" />
      <rect x={0} y={0} width={w} height={10} className="okko-ok" />
    </svg>
  );
}
