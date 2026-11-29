// Gráfico de linha pequeno (rácios da Tendência): um eixo por gráfico, nunca eixo duplo (docs/design.md, mockup tendencia).
// Pontos parciais ficam ocos e o texto do ponto di-lo (não depende só da cor). O laranja marca o último ponto completo.
// Só SVG de servidor: o tooltip é o `<title>` nativo de cada ponto. Cores só por tokens.
export interface LinePoint {
  key: string;
  label: string;
  value: number;
  partial?: boolean;
  /** Texto do tooltip nativo. */
  title: string;
}

const nf = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2, useGrouping: 'always' });
const fmt = (n: number) => nf.format(n);

const M = { left: 40, right: 14, top: 22, bottom: 30 };

/** `width` é a largura do viewBox, próxima da largura real do painel para o texto não ampliar. */
export function LineChart({ points, label, plotH = 150, width: W = 520 }: { points: LinePoint[]; label: string; plotH?: number; width?: number }) {
  const H = M.top + plotH + M.bottom;
  const base = M.top + plotH;
  const PW = W - M.left - M.right;
  const n = points.length;
  if (n === 0) return <p className="empty">Sem pontos para este filtro.</p>;
  const vals = points.map((p) => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  // Eixo com folga de 10 % para os pontos não colarem às bordas; um valor único fica ao meio.
  const pad = hi === lo ? Math.abs(hi) * 0.1 || 1 : (hi - lo) * 0.1;
  const min = lo - pad;
  const max = hi + pad;
  const x = (i: number) => M.left + (n <= 1 ? PW / 2 : (i / (n - 1)) * PW);
  const y = (v: number) => base - ((v - min) / (max - min)) * plotH;
  const ticks = [min, (min + max) / 2, max];
  const last = points.reduce((acc, p, i) => (p.partial ? acc : i), -1);
  const dense = n > 12;

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
      {ticks.map((v) => (
        <g key={v}>
          <line className="grid" x1={M.left} y1={y(v)} x2={W - M.right} y2={y(v)} />
          <text className="ta-e" x={M.left - 6} y={y(v) + 4}>
            {fmt(Number(v.toFixed(1)))}
          </text>
        </g>
      ))}
      <polyline className="spark" points={points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')} />
      {points.map((p, i) => (
        <g key={p.key} tabIndex={0} role="img" aria-label={p.title}>
          <circle className={i === last ? 'spk-hl' : p.partial ? 'spk-part' : 'spk-dot'} cx={x(i)} cy={y(p.value)} r={i === last ? 5 : 3.5} />
          {/* Alvo de hover maior do que o ponto. */}
          <circle className="pt" cx={x(i)} cy={y(p.value)} r={10} />
          <title>{p.title}</title>
          {i === last && (
            <text className="val ta-m" x={x(i)} y={y(p.value) - 10}>
              {fmt(p.value)}
            </text>
          )}
          {(!dense || i % 2 === 0) && (
            <text className="ta-m" x={x(i)} y={base + 18}>
              {p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
