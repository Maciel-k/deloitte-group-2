'use client';
// Gráfico de colunas em SVG (docs/design.md §13, mockups ondas/tendencia/localizacoes): cantos de cima arredondados,
// presas à base, grelha discreta, valor por cima, rótulo e sub-rótulo por baixo. Estados: hover (--bar-hover + tooltip),
// destaque/seleção (--accent), mês parcial (padrão tracejado). A chaveta laranja agrupa colunas e só se usa com valor da API.
// Todas as cores vêm dos tokens (ver `.chart` em globals.css); aqui não há hexadecimais.
import { useId, useState } from 'react';

export interface Col {
  key: string;
  /** Rótulo por baixo da coluna. */
  label: string;
  /** Sub-rótulo (por exemplo a percentagem ou os dias com atividade). */
  sub?: string;
  value: number;
  /** Texto por cima da coluna; por omissão, o valor formatado. */
  valueText?: string;
  /** Destaque: a coluna que a frase de interpretação aponta. */
  highlight?: boolean;
  /** Seleção atual (por exemplo o corredor escolhido). */
  selected?: boolean;
  /** Período parcial: barra tracejada, não outra cor. */
  partial?: boolean;
  /** Drill-down ou drill-through. */
  href?: string;
  /** Texto acessível completo da coluna. */
  aria: string;
  /** Tooltip: título, pares rótulo/valor e uma nota final (por exemplo "Clique para ver as semanas"). */
  tip?: { title: string; rows: [string, string][]; note?: string };
}

export interface Brace {
  from: number;
  to: number;
  text: string;
}

// `useGrouping: 'always'`: o pt-PT não agrupa milhares de 4 algarismos por omissão (3 751 → 3751), o mockup agrupa.
const nf = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2, useGrouping: 'always' });
const fmt = (n: number) => nf.format(n);

const M = { left: 52, right: 12, bottom: 12 };

/** Escala "bonita": máximo e passo com 4 intervalos no máximo. */
export function niceScale(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 4, step: 1 };
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  return { top: Math.ceil(max / step) * step, step };
}

export function Columns({
  cols,
  label,
  brace,
  plotH = 150,
  width: W = 800,
  legend,
  note,
}: {
  cols: Col[];
  /** Nome acessível do gráfico. */
  label: string;
  brace?: Brace | null;
  plotH?: number;
  /** Largura do viewBox, próxima da largura real do painel para o texto não ampliar (800 por omissão). */
  width?: number;
  legend?: boolean;
  /** Nota curta na linha da legenda (por exemplo o nível do drill-down e a dica de clique). */
  note?: string;
}) {
  const hatch = useId().replace(/:/g, '');
  const [active, setActive] = useState<number | null>(null);
  const n = cols.length;
  const hasSub = cols.some((c) => c.sub);
  const dense = n > 22;
  const top = brace ? 34 : 14;
  const H = top + plotH + (hasSub ? 44 : 30) + M.bottom - 12;
  const base = top + plotH;
  const PW = W - M.left - M.right;
  const slot = PW / Math.max(1, n);
  const bw = Math.min(slot * 0.62, 72);
  const { top: yMax, step } = niceScale(Math.max(0, ...cols.map((c) => c.value)));
  const y = (v: number) => base - (v / yMax) * plotH;
  const cx = (i: number) => M.left + slot * i + slot / 2;
  const ticks: number[] = [];
  for (let v = 0; v <= yMax + step / 1000; v += step) ticks.push(v);

  const act = active !== null ? cols[active] : null;
  const ax = active !== null ? cx(active) : 0;
  const ay = act ? y(act.value) : 0;
  const hasPartial = cols.some((c) => c.partial);

  const barPath = (i: number, v: number) => {
    const h = base - y(v);
    const x = cx(i) - bw / 2;
    const r = Math.min(5, bw / 2, h);
    const yt = base - h;
    return `M${x.toFixed(1)},${base} V${(yt + r).toFixed(1)} Q${x.toFixed(1)},${yt.toFixed(1)} ${(x + r).toFixed(1)},${yt.toFixed(1)} H${(x + bw - r).toFixed(1)} Q${(x + bw).toFixed(1)},${yt.toFixed(1)} ${(x + bw).toFixed(1)},${(yt + r).toFixed(1)} V${base} Z`;
  };

  return (
    <div className="tipwrap">
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
        {hasPartial && (
          <defs>
            <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line className="hatch-line" x1="0" y1="0" x2="0" y2="6" />
            </pattern>
          </defs>
        )}
        {ticks.map((v) => (
          <g key={v}>
            <line className={v === 0 ? 'base' : 'grid'} x1={M.left} y1={y(v)} x2={W - M.right} y2={y(v)} />
            <text className="ta-e" x={M.left - 8} y={y(v) + 4}>
              {fmt(v)}
            </text>
          </g>
        ))}

        {brace && brace.to >= brace.from && brace.to < n && (
          <g aria-hidden="true">
            <path className="brk" d={`M${cx(brace.from) - bw / 2},24 V18 H${cx(brace.to) + bw / 2} V24`} />
            <text className="brk-t ta-m" x={(cx(brace.from) + cx(brace.to)) / 2} y={12}>
              {brace.text}
            </text>
          </g>
        )}

        {cols.map((c, i) => {
          const cls = ['b', c.highlight && 'hl', c.selected && 'sel', c.partial && 'part'].filter(Boolean).join(' ');
          const inner = (
            <>
              <rect className="hit" x={cx(i) - slot / 2} y={top - 6} width={slot} height={plotH + 6 + (hasSub ? 40 : 26)} rx={6} />
              {c.value > 0 && <path d={barPath(i, c.value)} />}
              {c.value > 0 && c.partial && <path className="fillp" d={barPath(i, c.value)} style={{ fill: `url(#${hatch})` }} />}
              {!dense && (
                <text className="val ta-m" x={cx(i)} y={y(c.value) - 6}>
                  {c.valueText ?? fmt(c.value)}
                </text>
              )}
              {(!dense || i % 2 === 0) && (
                <text className="lab ta-m" x={cx(i)} y={base + 18}>
                  {c.label}
                </text>
              )}
              {c.sub && !dense && (
                <text className="ta-m" x={cx(i)} y={base + 33}>
                  {c.sub}
                </text>
              )}
            </>
          );
          return (
            <g
              key={c.key}
              className={cls}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              {...(c.href ? {} : { tabIndex: 0, role: 'img', 'aria-label': c.aria })}
            >
              {c.href ? (
                <a href={c.href} aria-label={c.aria}>
                  {inner}
                </a>
              ) : (
                inner
              )}
            </g>
          );
        })}
      </svg>

      {legend && (hasPartial || note) && (
        <p className="legend">
          {hasPartial && (
            <span>
              <i className="hatchsw" /> Período parcial: os dados ou o filtro só cobrem parte
            </span>
          )}
          {note && <span className="muted">{note}</span>}
        </p>
      )}

      {act?.tip && (
        <div
          className="tip"
          // Posição calculada a partir dos dados da coluna ativa: único estilo inline do tooltip.
          style={{ left: `${(ax / W) * 100}%`, top: `${(Math.max(ay, top) / H) * 100}%`, transform: ax > W * 0.6 ? 'translate(calc(-100% - 12px), 0)' : 'translate(12px, 0)' }}
        >
          <div className="tt">{act.tip.title}</div>
          <dl className="num">
            {act.tip.rows.map(([k, v]) => (
              <div key={k} style={{ display: 'contents' }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {act.tip.note && <div className="warn">{act.tip.note}</div>}
        </div>
      )}
    </div>
  );
}
