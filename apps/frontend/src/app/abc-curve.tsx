'use client';
// Curva ABC (KPI 1): percentagem acumulada das unidades por referência, por ordem decrescente de unidades.
// Tooltip ao passar o cursor ou ao receber foco: referência, unidades, % acumulada, classe calculada e ABCCOD,
// com aviso quando divergem (AC3). Três áreas em anil (uma só cor, sem bom/mau); o rótulo A/B/C com o n.º de
// referências está sempre à vista, para a classe não depender só da cor (AC35). O laranja marca só o ponto ativo.
// Todas as cores vêm dos tokens de globals.css.
import { useState } from 'react';
import type { AbcClass, AbcEnvelope } from '../lib/api';
import { fmt as baseFmt, pct } from '../lib/format';

type Point = AbcEnvelope['details']['curve'][number];

const M = { left: 36, right: 10, top: 14, bottom: 30 };
/** Curva completa (400×290) ou compacta da Principal (420×150, como o mockup v2). */
const SIZE = { full: { W: 400, H: 290 }, compact: { W: 420, H: 150 } } as const;

const fmt = (n: number) => baseFmt(n);
const pctText = (n: number) => pct(n);

const AREA: Record<AbcClass, string> = { A: 'aA', B: 'aB', C: 'aC' };
const CURVE: Record<AbcClass, string> = { A: 'curve cA', B: 'curve cB', C: 'curve cC' };
const TAG: Record<AbcClass, string> = { A: 'tag tag-a', B: 'tag tag-b', C: 'tag tag-c' };

export function AbcCurve({ curve, compact = false }: { curve: Point[]; compact?: boolean }) {
  const { W, H } = compact ? SIZE.compact : SIZE.full;
  const PW = W - M.left - M.right;
  const PH = H - M.top - M.bottom;
  const [active, setActive] = useState<number | null>(null);
  const n = curve.length;
  const x = (i: number) => M.left + (n <= 1 ? PW / 2 : (i / (n - 1)) * PW);
  const y = (p: number) => M.top + PH * (1 - p / 100);
  const base = y(0);
  const step = n > 1 ? PW / (n - 1) : PW;

  // Zonas contínuas por classe (a ordem da curva é a do ranking). Cada zona começa no último ponto da anterior, sem falhas.
  const zones: { cls: AbcClass; from: number; to: number }[] = [];
  curve.forEach((p, i) => {
    const last = zones[zones.length - 1];
    if (last && last.cls === p.abcClass) last.to = i;
    else zones.push({ cls: p.abcClass, from: i, to: i });
  });
  const pts = (z: { from: number; to: number }) => {
    const out: string[] = [];
    for (let i = z.from > 0 ? z.from - 1 : z.from; i <= z.to; i++) out.push(`${x(i).toFixed(1)},${y(curve[i].cumPct).toFixed(1)}`);
    return out;
  };

  const act = active !== null ? curve[active] : null;
  const ax = active !== null ? x(active) : 0;
  const ay = act ? y(act.cumPct) : 0;

  return (
    <div className="tipwrap">
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="abc-curve-title">
        <title id="abc-curve-title">Curva ABC: percentagem acumulada das unidades encomendadas por referência</title>

        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line className="grid" x1={M.left} y1={y(v)} x2={W - M.right} y2={y(v)} />
            <text className="ta-e" x={M.left - 6} y={y(v) + 4}>
              {v} %
            </text>
          </g>
        ))}
        {/* Convenção de Pareto (ADR 0003): não deriva dos dados. */}
        {[80, 95].map((v) => (
          <g key={`conv-${v}`}>
            <line className="ref80" x1={M.left} y1={y(v)} x2={W - M.right} y2={y(v)} />
            <text className="ta-e" x={M.left - 6} y={y(v) + 4}>
              {v} %
            </text>
          </g>
        ))}

        {zones.map((z) => (
          <path key={`a-${z.from}`} className={AREA[z.cls]} d={`M${x(z.from > 0 ? z.from - 1 : z.from).toFixed(1)},${base} L${pts(z).join(' L')} L${x(z.to).toFixed(1)},${base} Z`} />
        ))}
        {zones.map((z) => (
          <polyline key={`c-${z.from}`} className={CURVE[z.cls]} points={pts(z).join(' ')} />
        ))}
        {zones.map((z) => (
          <text key={`l-${z.from}`} className="lab ta-m" x={(x(z.from) + x(z.to)) / 2} y={H - 8}>
            {z.cls} · {z.to - z.from + 1} ref.
          </text>
        ))}
        <line className="base" x1={M.left} y1={base} x2={W - M.right} y2={base} />

        {act && (
          <>
            <line className="vline" x1={ax} y1={ay} x2={ax} y2={base} />
            <circle className="dot" cx={ax} cy={ay} r={5.5} />
          </>
        )}

        {/* Uma faixa vertical por referência: passar o cursor ou focar mostra o tooltip. */}
        {curve.map((p, i) => (
          <rect
            key={p.reference}
            className="pt"
            x={x(i) - step / 2}
            y={M.top}
            width={step}
            height={PH}
            tabIndex={0}
            role="img"
            aria-label={`${p.reference}: unidades ${fmt(p.units)}, % acumulada até esta referência ${pctText(p.cumPct)} %, classe calculada ${p.abcClass}, ABCCOD ${p.abcCod ?? 'sem ABCCOD'}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
          />
        ))}
      </svg>

      {act && (
        <div
          className="tip"
          // Posição calculada a partir dos dados do ponto ativo: único estilo inline do tooltip.
          style={{ left: `${(ax / W) * 100}%`, top: `${(ay / H) * 100}%`, transform: ax > W * 0.55 ? 'translate(calc(-100% - 12px), 8px)' : 'translate(12px, 8px)' }}
        >
          <div className="tt">
            <span className={TAG[act.abcClass]}>{act.abcClass}</span>
            {act.reference}
          </div>
          <dl className="num">
            <dt>Unidades</dt>
            <dd>{fmt(act.units)}</dd>
            <dt>% acumulada (inclusive)</dt>
            <dd>{pctText(act.cumPct)} %</dd>
            <dt>Classe calculada</dt>
            <dd>{act.abcClass}</dd>
            <dt>ABCCOD fornecida</dt>
            <dd>{act.abcCod ?? 'sem ABCCOD'}</dd>
          </dl>
          {act.abcCod && act.abcCod !== act.abcClass && <div className="warn">A classe fornecida diverge da calculada</div>}
        </div>
      )}
    </div>
  );
}
