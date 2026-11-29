// Subpágina Tendência e qualidade dos dados (#15, PN4, #33): a situação está a agravar-se? O que não podemos concluir dos dados?
// Só chama a API (AC27); os filtros vêm do URL. Dois separadores (design.md §14.5): Tendência | Qualidade dos dados.
// Os totais (pedidos, unidades) mostram-se por dia com atividade e os rácios como estão (AC42). Drill-down mês → semana → dia
// com regresso ao nível anterior (AC14), em migalhas no cabeçalho do painel da série. A faixa de números-chave substitui a tabela de comparação.
import type { ReactNode } from 'react';
import type { Comparison, DrillState, SearchParams, TrendLevel, TrendPoint } from '../../lib/api';
import { drillState, fetchAislePicks, fetchReconciliation, fetchTrend, trendHref } from '../../lib/api';
import type { Col } from '../columns';
import { Columns } from '../columns';
import { Chart, fmt, InfoIcon, KeyCell, KeyRow, pct, Pn, ratio } from '../kpi-tile';
import { LineChart } from '../line-chart';
import { Shell } from '../shell';
import type { TabDef } from '../tabs';
import { activeTab, Tabs } from '../tabs';

export const dynamic = 'force-dynamic';

const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

const TABS: readonly TabDef[] = [
  { key: 'tendencia', label: 'Tendência' },
  { key: 'qualidade', label: 'Qualidade dos dados', hint: 'reconciliação · limitações' },
];

const LEVEL_NOUN = { month: 'mês', week: 'semana', day: 'dia' } as const;

const monthFmt = new Intl.DateTimeFormat('pt-PT', { month: 'short', timeZone: 'UTC' });

/** Rótulo curto do eixo: mês abreviado, intervalo da semana ou dia/mês. */
function axisLabel(level: TrendLevel, p: TrendPoint): string {
  if (level === 'month') return monthFmt.format(new Date(`${p.window.from}T00:00:00Z`)).replace('.', '');
  if (level === 'day') return p.label.slice(0, 5);
  return p.label;
}

function tooltipNote(p: TrendPoint): string {
  return `${p.activeDays} ${p.activeDays === 1 ? 'dia' : 'dias'} com atividade${p.partial ? ' · período parcial: os dados ou o filtro só cobrem parte' : ''}`;
}

const dateBr = (iso: string) => iso.split('-').reverse().join('/');

/** Valor do período atual: a API devolve o anterior e a variação relativa, o atual deriva deles (como na comparação curta dos KPI). */
function currentOf(c: Comparison): number | null {
  return c.available && typeof c.previous === 'number' && typeof c.changePct === 'number' ? c.previous * (1 + c.changePct / 100) : null;
}

function Limit({ children }: { children: ReactNode }) {
  return (
    <li>
      <InfoIcon />
      <span>{children}</span>
    </li>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const tab = activeTab(params, TABS);
  const inTrend = tab === 'tendencia';
  const drill = drillState(params);
  const dated = Boolean(params.from || params.to);
  const [trendRes, reconRes, aisleRes] = await Promise.allSettled([
    inTrend ? fetchTrend(params) : Promise.resolve(null),
    inTrend ? Promise.resolve(null) : fetchReconciliation(params),
    inTrend ? Promise.resolve(null) : fetchAislePicks(params),
  ]);
  const trend = ok(trendRes);
  const recon = ok(reconRes);
  const aisle = ok(aisleRes);

  // Resposta da página: frase calculada pela API para o separador ativo; sem dados fica neutra (design.md §5).
  const headline = inTrend ? trend : recon;
  const conclusion = headline && !headline.empty ? headline.sentence : 'Sem dados para este filtro: não há evidência sobre a tendência nem sobre a reconciliação.';

  const points = trend?.details.points ?? [];
  // O ponto a laranja é o último completo: é o que a frase de interpretação compara com o anterior.
  const lastFull = points.reduce((acc, p, i) => (p.partial ? acc : i), -1);

  // Drill-down: o clique numa coluna leva ao nível seguinte (AC14); o nível dia é o último.
  const hrefFor = (p: TrendPoint): string | undefined => {
    if (drill.level === 'day') return undefined;
    const next: DrillState = drill.level === 'month' ? { level: 'week', month: p.window, week: null } : { level: 'day', month: drill.month, week: p.window };
    return trendHref(params, next);
  };

  const seriesCols: Col[] = points.flatMap((p, i) => {
    const v = p.ordersPerActiveDay;
    if (v === null) return [];
    const text = p.partial ? `${p.label} (parcial)` : p.label;
    return [
      {
        key: p.bucket,
        label: axisLabel(drill.level, p),
        sub: drill.level === 'day' ? undefined : `${p.activeDays} ${p.activeDays === 1 ? 'dia' : 'dias'}`,
        value: v,
        highlight: i === lastFull,
        partial: p.partial,
        href: hrefFor(p),
        aria: `${text}: ${fmt(v)} pedidos por dia com atividade, ${tooltipNote(p)}${drill.level === 'day' ? '' : `; ver por ${LEVEL_NOUN[drill.level === 'month' ? 'week' : 'day']}`}`,
        tip: {
          title: p.label,
          rows: [
            ['Pedidos por dia', fmt(v)],
            ['Unidades por dia', fmt(p.unitsPerActiveDay)],
            ['Pedidos', fmt(p.orders)],
            ['Dias com atividade', fmt(p.activeDays)],
          ] as [string, string][],
          note: [p.partial ? 'Período parcial' : null, drill.level === 'day' ? null : `Clique para ver ${drill.level === 'month' ? 'as semanas' : 'os dias'}`].filter(Boolean).join(' · ') || undefined,
        },
      },
    ];
  });

  const line = (pick: (p: TrendPoint) => number | null, noun: string) =>
    points.flatMap((p) => {
      const v = pick(p);
      return v === null ? [] : [{ key: p.bucket, label: axisLabel(drill.level, p), value: v, partial: p.partial, title: `${p.label}: ${fmt(v)} ${noun} · ${tooltipNote(p)}` }];
    });

  // Respostas dos gráficos, calculadas a partir dos pontos da API (só períodos completos); sem pontos suficientes, vale a frase da API.
  const complete = (pick: (p: TrendPoint) => number | null) => points.flatMap((p) => (p.partial || pick(p) === null ? [] : [{ p, v: pick(p) as number }]));
  const seriesPoints = complete((p) => p.ordersPerActiveDay);
  const seriesAnswer: ReactNode | undefined =
    seriesPoints.length >= 2
      ? (() => {
          const lo = seriesPoints.reduce((a, b) => (b.v < a.v ? b : a));
          const hi = seriesPoints.reduce((a, b) => (b.v > a.v ? b : a));
          return (
            <>
              <b>
                Entre {fmt(lo.v)} e {fmt(hi.v)} pedidos por dia com atividade
              </b>{' '}
              nos períodos completos: o mais baixo é {axisLabel(drill.level, lo.p)} e o mais alto {axisLabel(drill.level, hi.p)}.
            </>
          );
        })()
      : undefined;
  const ratioAnswer = (pick: (p: TrendPoint) => number | null, noun: string): ReactNode | undefined => {
    const full = complete(pick);
    if (full.length < 2) return undefined;
    const cur = full[full.length - 1];
    const prev = full[full.length - 2];
    return (
      <>
        <b>
          {ratio(cur.v)} {noun} em {axisLabel(drill.level, cur.p)}
        </b>
        , face a {ratio(prev.v)} em {axisLabel(drill.level, prev.p)}.
      </>
    );
  };

  // Migalhas Mês › Semana › Dia, com os filtros globais preservados; ficam no cabeçalho do painel da série.
  const crumbs: { name: string; level: TrendLevel; href: string | null }[] = [
    { name: 'Mês', level: 'month', href: drill.level === 'month' ? null : trendHref(params, { level: 'month', month: null, week: null }) },
    {
      name: 'Semana',
      level: 'week',
      href: drill.level === 'day' ? trendHref(params, { level: 'week', month: drill.month, week: null }) : null,
    },
    { name: 'Dia', level: 'day', href: null },
  ];
  const where =
    drill.level === 'week' && drill.month
      ? `semanas de ${dateBr(drill.month.from)} a ${dateBr(drill.month.to)}`
      : drill.level === 'day' && drill.week
        ? `dias de ${dateBr(drill.week.from)} a ${dateBr(drill.week.to)}`
        : 'meses';

  const crumbNav = (
    <nav className="crumbs" aria-label="Nível da série">
      {crumbs.map((k, i) => (
        <span key={k.level} className="crumb-i">
          {i > 0 && <span aria-hidden="true">›</span>}
          {k.level === drill.level ? (
            <span className="k" aria-current="step">
              {k.name}
            </span>
          ) : k.href ? (
            <a href={k.href} aria-label={`Voltar ao nível ${LEVEL_NOUN[k.level]}`}>
              {k.name}
            </a>
          ) : (
            <span className="k dis">{k.name}</span>
          )}
        </span>
      ))}
    </nav>
  );

  const c = trend && !trend.empty ? trend.details.comparisons : null;
  const reconRows =
    recon && !recon.empty
      ? [
          { key: 'enc', name: 'Encomendadas', value: recon.details.orderedUnits, alt: false },
          { key: 'pick', name: 'Em ondas com picking', value: recon.details.orderedUnitsInPickingWaves, alt: false },
          { key: 'sem', name: 'Sem picking', value: recon.details.unitsWithoutPicking, alt: true },
          { key: 'ondas', name: 'Em ondas sem picking', value: recon.details.unitsInWavesWithoutPicking, alt: true },
        ]
      : [];
  const reconMax = Math.max(1, ...reconRows.map((r) => r.value));

  const trendTab: ReactNode = (
    <>
      {/* As 4 comparações de `trend.comparisons`: substituem a tabela de comparação. O valor atual deriva do anterior e da variação. */}
      <KeyRow cols={4} label="Comparação com o período anterior de igual duração">
        {(
          [
            ['Pedidos por dia com atividade', c?.ordersPerActiveDay, 'count'],
            ['Unidades por dia com atividade', c?.unitsPerActiveDay, 'count'],
            ['Unidades por pedido', c?.unitsPerOrder, 'ratio'],
            ['Pedidos por onda', c?.ordersPerWave, 'ratio'],
          ] as const
        ).map(([name, cmp, kind], i) => (
          <KeyCell
            key={name}
            question={name}
            data={trend}
            value={cmp ? currentOf(cmp) : null}
            unit=""
            kind={kind}
            comparison={cmp}
            dated={dated}
            align={i === 3 ? 'end' : undefined}
          />
        ))}
      </KeyRow>

      <Chart question="Os pedidos estão a aumentar ao longo do tempo?" pn="PN4" data={trend} extra={crumbNav} answer={seriesAnswer}>
        {trend && (
          <Columns
            label="Pedidos por dia com atividade"
            cols={seriesCols}
            plotH={170}
            width={1560}
            legend
            note={`A mostrar ${where}.${drill.level === 'day' ? ' Este é o nível mais fino.' : ` Clique numa coluna para ver ${drill.level === 'month' ? 'as semanas' : 'os dias'}.`}`}
          />
        )}
      </Chart>

      <div className="tgrid2">
        <Chart question="O pedido está a ficar maior?" pn="PN4" data={trend} answer={ratioAnswer((p) => p.unitsPerOrder, 'unidades por pedido')}>
          {trend && <LineChart label="Unidades por pedido (rácio, sem normalização)" points={line((p) => p.unitsPerOrder, 'unidades por pedido')} plotH={150} width={760} />}
        </Chart>
        <Chart question="A onda está a ficar maior?" pn="PN4" data={trend} answer={ratioAnswer((p) => p.ordersPerWave, 'pedidos por onda')}>
          {trend && <LineChart label="Pedidos por onda (rácio, sem normalização)" points={line((p) => p.ordersPerWave, 'pedidos por onda')} plotH={150} width={760} />}
        </Chart>
      </div>
    </>
  );

  const qualityTab: ReactNode = (
    <div className="tgrid2">
      <Chart question="As encomendas e o picking dizem o mesmo?" pn="PN4" data={recon}>
        {recon && (
          <div className="recon num" role="list" aria-label="Unidades encomendadas e picking">
            {reconRows.map((r) => (
              <div key={r.key} className="row" role="listitem">
                <span>{r.name}</span>
                <span aria-hidden="true">
                  {/* Largura calculada a partir dos dados: único estilo inline permitido. */}
                  <i className={r.alt ? 'tr alt' : 'tr'} style={{ display: 'block', width: `${(r.value / reconMax) * 100}%` }} />
                </span>
                <b>{fmt(r.value)}</b>
              </div>
            ))}
          </div>
        )}
      </Chart>

      <section className="panel" aria-label="Limitações gerais">
        <h2 className="ph-h">O que não podemos concluir dos dados?</h2>
        <ul className="limits">
          <Limit>
            <b>Setor único:</b> todas as referências estão no setor PF; os indicadores de setor não distinguem situações.
          </Limit>
          <Limit>
            <b>ABCCOD:</b> a classe fornecida não corresponde ao volume encomendado; usa-se a calculada, fixa no período completo.
          </Limit>
          <Limit>
            <b>Fora do layout:</b>{' '}
            {aisle && !aisle.empty
              ? `${pct(aisle.value)} % dos picks neste filtro ficam fora do layout e dos indicadores de localização.`
              : 'parte dos picks fica fora do layout e dos indicadores de localização.'}
          </Limit>
          <Limit>
            <b>Data:</b> só existe a data de criação do pedido; o picking não tem data e usa a das encomendas das suas ondas.
          </Limit>
          <Limit>
            <b>Períodos parciais:</b> janeiro começa a 05/01 e outubro termina a 19/10; os totais são por dia com atividade.
          </Limit>
          <Limit>
            <b>Encomendas e picking não reconciliam:</b> nenhuma das fontes corrige a outra (ver a reconciliação ao lado).
          </Limit>
        </ul>
      </section>
    </div>
  );

  return (
    <Shell path="/tendencia" params={params} wide>
      <header className="head">
        <div>
          <h1>
            A situação está a agravar-se, e o que não podemos concluir dos dados? <Pn>PN4</Pn>
          </h1>
          <p>
            <b>Principal conclusão:</b> {conclusion}
          </p>
        </div>
      </header>

      <Tabs path="/tendencia" params={params} tabs={TABS} />

      {inTrend ? trendTab : qualityTab}
    </Shell>
  );
}
