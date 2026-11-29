// Curva de Pareto das localizações (E3): eixo x = % das localizações do layout (das mais para as menos picadas),
// eixo y = % acumulada dos picks. A marca laranja assinala as localizações que dão 80 % dos picks.
// Só desenha o que a API calculou; as nunca picadas formam o troço final plano. SVG de servidor, cores só por tokens.
import { fmt, pct } from '../lib/format';

const W = 640;
const H = 370;
const M = { left: 46, right: 14, top: 14, bottom: 40 };
const MAX_POINTS = 160;

export function ParetoCurve({
  locations,
  layoutLocations,
  locationsFor80,
  neverPicked,
}: {
  locations: { location: string; picks: number; cumPct: number }[];
  /** Todas as localizações do layout (picadas e nunca picadas). */
  layoutLocations: number;
  locationsFor80: number;
  neverPicked: number;
}) {
  const total = Math.max(layoutLocations, locations.length, 1);
  const PW = W - M.left - M.right;
  const PH = H - M.top - M.bottom;
  const x = (n: number) => M.left + (n / total) * PW;
  const y = (p: number) => M.top + PH - (p / 100) * PH;

  // A lista completa tem milhares de pontos: amostra regular que mantém sempre o último ponto.
  // O ponto dos 80 % entra sempre na amostra, para a marca ficar em cima da linha.
  const step = Math.max(1, Math.ceil(locations.length / MAX_POINTS));
  const sampled = locations.flatMap((l, i) => (i % step === 0 || i === locations.length - 1 || i + 1 === locationsFor80 ? [{ n: i + 1, p: l.cumPct }] : []));
  const pts = [{ n: 0, p: 0 }, ...sampled];
  const last = pts[pts.length - 1];
  // Troço final plano até ao fim do layout (localizações nunca picadas).
  if (last.n < total) pts.push({ n: total, p: last.p });
  const line = pts.map((q) => `${x(q.n).toFixed(1)},${y(q.p).toFixed(1)}`).join(' ');
  const area = `${x(0).toFixed(1)},${y(0).toFixed(1)} ${line} ${x(total).toFixed(1)},${y(0).toFixed(1)}`;

  const share80 = (locationsFor80 / total) * 100;
  const mx = x(locationsFor80);
  // Altura da marca: a % acumulada real dessa localização (≥ 80 %), a mesma da linha.
  const my = y(locations[locationsFor80 - 1]?.cumPct ?? 80);
  const label = `${fmt(locationsFor80)} localizações (${pct(share80)} %) → 80 % dos picks`;
  const flip = mx > W * 0.55;

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Curva de Pareto: ${label}; ${fmt(neverPicked)} localizações nunca picadas`}>
      {[0, 50, 80, 100].map((v) => (
        <g key={v}>
          <line className={v === 0 ? 'base' : 'grid'} x1={M.left} y1={y(v)} x2={W - M.right} y2={y(v)} />
          <text className="ta-e" x={M.left - 8} y={y(v) + 4}>
            {v} %
          </text>
        </g>
      ))}
      {[0, 25, 50, 75, 100].map((v) => (
        <text key={v} className="ta-m" x={M.left + (v / 100) * PW} y={H - M.bottom + 16}>
          {v} %
        </text>
      ))}
      <polygon className="par-a" points={area} />
      <polyline className="pareto" points={line} />
      <line className="mk-g" x1={M.left} y1={my} x2={mx} y2={my} />
      <line className="mk-g" x1={mx} y1={my} x2={mx} y2={y(0)} />
      <circle className="mk" cx={mx} cy={my} r={5.5}>
        <title>{label}</title>
      </circle>
      <text className="mk-l" x={flip ? mx - 10 : mx + 10} y={my + 20} textAnchor={flip ? 'end' : 'start'}>
        {label}
      </text>
      <text className="ta-m" x={M.left + PW / 2} y={H - 6}>
        das {fmt(total)} localizações do layout, das mais para as menos picadas
      </text>
    </svg>
  );
}
