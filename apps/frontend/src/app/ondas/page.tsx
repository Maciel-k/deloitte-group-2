// Subpágina Ondas (#13, PN1 e PN3): as ondas são grandes, dispersas ou partem pedidos? Qual é o perfil do pedido?
// Só chama a API (AC27); os filtros vêm do URL. Faixa de 4 números-chave e 2×2 gráficos de colunas no formato `.cp`
// (pergunta + resposta + gráfico; regra e limitações no ⓘ) e o estado vazio (AC11, AC12, AC19). Anatomia v3.1 (#33).
import type { Bucket, SearchParams } from '../../lib/api';
import { fetchMultiAisle, fetchOrdersPerWave, fetchUnitsPerOrder } from '../../lib/api';
import type { Col } from '../columns';
import { Columns } from '../columns';
import { Chart, fmt, InfoIcon, KeyCell, KeyRow, pct, Pn, ratio } from '../kpi-tile';
import { Shell } from '../shell';

export const dynamic = 'force-dynamic';

const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

/** Colunas de uma distribuição da API; a mais alta fica a laranja, que é a que a frase costuma destacar. */
function bucketCols(b: Bucket[], noun: string, suffix: string, highlight?: string): Col[] {
  const top = Math.max(...b.map((x) => x.count));
  return b.map((x) => ({
    key: x.label,
    label: x.label,
    sub: `${pct(x.sharePct)} %`,
    value: x.count,
    highlight: highlight !== undefined ? x.label === highlight : x.count === top,
    aria: `${x.label} ${suffix}: ${fmt(x.count)} ${noun} (${pct(x.sharePct)} %)`,
    tip: { title: `${x.label} ${suffix}`, rows: [[noun, fmt(x.count)], ['Parte do total', `${pct(x.sharePct)} %`]] },
  }));
}

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const [opw, upo, aisle] = await Promise.allSettled([fetchOrdersPerWave(params), fetchUnitsPerOrder(params), fetchMultiAisle(params)]);
  const wave = ok(opw);
  const units = ok(upo);
  const multiAisle = ok(aisle);
  const dated = Boolean(params.from || params.to);

  // Conclusão e evidência vêm dos valores calculados; sem dados ficam neutras (design.md §5).
  const conclusion =
    [wave, multiAisle]
      .filter((d) => d && !d.empty)
      .map((d) => d?.sentence)
      .join(' ') || 'Sem dados para este filtro: não há evidência sobre a constituição das ondas.';

  // Chaveta: só com valor da API (a % de ondas com mais de um corredor) e a partir da faixa "2 corredores".
  const aisleBuckets = multiAisle && !multiAisle.empty ? multiAisle.details.distribution : [];
  const firstMulti = aisleBuckets.findIndex((b) => b.label !== '1');
  const aisleBrace =
    multiAisle && !multiAisle.empty && multiAisle.value !== null && firstMulti > 0
      ? { from: firstMulti, to: aisleBuckets.length - 1, text: `${pct(multiAisle.value)} % com 2 ou mais corredores` }
      : null;

  // O endpoint só devolve o total de pedidos partidos, não a distribuição por n.º de ondas: duas colunas derivadas dos totais da API.
  const splitCols: Col[] =
    wave && !wave.empty && wave.details.splitPct !== null
      ? [
          {
            key: 'uma',
            label: 'Numa onda',
            sub: `${pct(100 - wave.details.splitPct)} %`,
            value: wave.details.orders - wave.details.splitOrders,
            aria: `${fmt(wave.details.orders - wave.details.splitOrders)} pedidos estão numa só onda`,
            tip: { title: 'Pedidos numa só onda', rows: [['Pedidos', fmt(wave.details.orders - wave.details.splitOrders)]] },
          },
          {
            key: 'varias',
            label: 'Em 2 ou mais ondas',
            sub: `${pct(wave.details.splitPct)} %`,
            value: wave.details.splitOrders,
            highlight: true,
            aria: `${fmt(wave.details.splitOrders)} pedidos partidos (${pct(wave.details.splitPct)} %)`,
            tip: { title: 'Pedidos partidos', rows: [['Pedidos', fmt(wave.details.splitOrders)], ['Parte do total', `${pct(wave.details.splitPct)} %`]] },
          },
        ]
      : [];

  return (
    <Shell path="/ondas" params={params} wide>
      <header className="head">
        <div>
          <h1>
            As ondas são grandes, dispersas ou partem pedidos? <Pn>PN1</Pn>
          </h1>
          <p>
            <b>Principal conclusão:</b> {conclusion}
          </p>
        </div>
        <div className="scope">
          <InfoIcon />
          <span>Com filtro de produto: ondas que contêm o produto, com todos os seus pedidos</span>
        </div>
      </header>

      {/* Faixa de números-chave (docs/design.md §14.3): 4 células num só painel. */}
      <KeyRow cols={4} label="Números-chave das ondas">
        <KeyCell question="Pedidos por onda" data={wave} dated={dated} />
        <KeyCell
          question="Pedidos partidos entre ondas"
          data={wave}
          value={wave?.details.splitPct ?? null}
          unit="%"
          noComparison
          note={wave ? `${fmt(wave.details.splitOrders)} de ${fmt(wave.details.orders)} pedidos` : undefined}
        />
        <KeyCell
          question="Unidades por pedido (mediana)"
          data={units}
          value={units?.details.median ?? null}
          unit=""
          kind="count"
          noComparison
          note={units ? `média ${ratio(units.value)} · p90 ${fmt(units.details.p90)}` : undefined}
        />
        <KeyCell question="Ondas com mais de um corredor" data={multiAisle} unit="%" dated={dated} align="end" />
      </KeyRow>

      <div className="grid-2 fill">
        <Chart question="Como se distribuem as ondas por n.º de pedidos?" pn="PN1" data={wave}>
          {wave && <Columns label="Ondas por faixa de pedidos" cols={bucketCols(wave.details.distribution, 'ondas', 'pedidos', '1')} plotH={130} />}
        </Chart>

        <Chart question="Quantos corredores atravessa cada onda?" pn="PN1 · PN2" data={multiAisle}>
          {multiAisle && <Columns label="Ondas por n.º de corredores" cols={bucketCols(aisleBuckets, 'ondas', 'corredor(es)')} brace={aisleBrace} plotH={130} />}
        </Chart>

        <Chart question="Quantas unidades tem cada pedido?" pn="PN3" data={units}>
          {units && <Columns label="Pedidos por faixa de unidades" cols={bucketCols(units.details.distribution, 'pedidos', 'unidades')} plotH={130} />}
        </Chart>

        <Chart question="Que parte dos pedidos é partida por várias ondas?" pn="PN1" data={wave}>
          {wave && wave.details.splitPct !== null && (
            <Columns
              label="Pedidos numa onda e pedidos partidos"
              cols={splitCols}
              brace={{ from: 1, to: 1, text: `${fmt(wave.details.splitOrders)} pedidos partidos (${pct(wave.details.splitPct)} %)` }}
              plotH={130}
            />
          )}
        </Chart>
      </div>
    </Shell>
  );
}
