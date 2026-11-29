// Célula ABC do "Perfil da operação" (KPI 1): curva compacta com o tooltip do AC3 e barra empilhada A/B/C com as letras.
// Só mostra o que a API calculou. A classe é fixa para o período completo (ADR 0003).
import type { AbcClass, AbcEnvelope } from '../lib/api';
import { fmt, pct } from '../lib/format';
import { AbcCurve } from './abc-curve';
import { InfoTip } from './info-tip';
import { Pn } from './kpi-tile';

const QUESTION = 'Quanto do volume concentram poucas referências?';
const CLASSES: AbcClass[] = ['A', 'B', 'C'];

export function AbcSection({ data }: { data: AbcEnvelope | null }) {
  const body = () => {
    if (!data) {
      return (
        <p role="alert" className="empty">
          Não foi possível obter a classificação ABC.
        </p>
      );
    }
    if (data.empty) return <p className="empty">Sem dados para este filtro.</p>;
    const byClass = new Map(data.details.classes.map((c) => [c.abcClass, c]));
    const a = byClass.get('A');
    const totalRefs = data.details.references;
    const shown = CLASSES.map((c) => byClass.get(c)).filter((c) => c !== undefined);
    return (
      <div className="abcrow">
        <div>
          {a && totalRefs > 0 ? (
            <>
              <span className="kv num">
                {pct((a.references / totalRefs) * 100)} %<small>das referências</small>
              </span>
              <p className="answer small">
                têm <b>{pct(a.sharePct)} % das unidades</b> (classe A).
              </p>
            </>
          ) : (
            <p className="answer small" title={data.sentence}>
              {data.sentence}
            </p>
          )}
          <div className="abcbar" role="img" aria-label={`Unidades por classe: ${shown.map((c) => `${c.abcClass} ${pct(c.sharePct)} %`).join(', ')}`}>
            {shown.map((c) => (
              // Largura calculada a partir dos dados: único estilo inline da barra.
              <span key={c.abcClass} className={c.abcClass.toLowerCase()} style={{ width: `${c.sharePct}%` }}>
                {c.abcClass}
              </span>
            ))}
          </div>
          <div className="abcbar-l">
            {shown.map((c, i) => (
              <span key={c.abcClass}>
                {/* "ref." só na primeira etiqueta, como no mockup: as três têm de caber numa linha. */}
                {c.abcClass} {fmt(c.references)}
                {i === 0 ? ' ref.' : ''} · {pct(c.sharePct)} %
              </span>
            ))}
          </div>
        </div>
        <AbcCurve curve={data.details.curve} compact />
      </div>
    );
  };

  return (
    <section className="cell" aria-label="Classificação ABC">
      <span className="kl">
        {QUESTION} <Pn>PN3</Pn>
        {data && !data.empty && (
          <InfoTip label={QUESTION} rule={data.rule.label} context={data.context} limitation={data.limitation}>
            <span className="pl">Convenção de Pareto (A até 80 %, B até 95 %, C no resto), não derivada dos dados. Classe ABC por unidades encomendadas, fixa no período completo.</span>
          </InfoTip>
        )}
      </span>
      {body()}
    </section>
  );
}
