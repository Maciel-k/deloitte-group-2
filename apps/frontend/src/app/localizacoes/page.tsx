// Subpágina Localizações (#14, PN2, #33): o volume está disperso por muitas localizações e corredores?
// Só chama a API (AC27); os filtros vêm do URL. Recebe o drill-through da página principal (AC16):
// referência pelo filtro de produto (abre o separador Referências), corredor pelo parâmetro próprio `aisle` (E5).
// Dois separadores (design.md §14.5): Corredores e níveis | Referências. Só se pedem à API os dados do separador ativo.
// O balde fora do layout aparece sempre, à parte e com aviso visível (AC16, AC37); o painel de detalhe vive aqui dentro, sem pedidos.
import type { ReactNode } from 'react';
import type { SearchParams } from '../../lib/api';
import {
  aisleHref,
  backHref,
  fetchAbc,
  fetchAislePicks,
  fetchLevelPicks,
  fetchLocationDetail,
  fetchLocationPareto,
  fetchNeverPicked,
  fetchReferenceDispersion,
  filtersFrom,
  selectedAisle,
} from '../../lib/api';
import { AbcSection } from '../abc-section';
import type { Col } from '../columns';
import { Columns } from '../columns';
import { InfoGlyph } from '../info-tip';
import { abcByReference, AbcTag, Bars, Chart, fmt, KeyCell, KeyRow, pct, Pn } from '../kpi-tile';
import { ParetoCurve } from '../pareto-curve';
import { Shell } from '../shell';
import type { TabDef } from '../tabs';
import { activeTab, Tabs } from '../tabs';

export const dynamic = 'force-dynamic';

const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

const TABS: readonly TabDef[] = [
  { key: 'corredores', label: 'Corredores e níveis' },
  { key: 'referencias', label: 'Referências', hint: 'dispersão · ABC · detalhe' },
];

function Icon({ d }: { d: string[] }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      {d.map((p) => (
        <path key={p} d={p} />
      ))}
    </svg>
  );
}

const ARROW = ['M5 12h14', 'm12 5 7 7-7 7'];
const CLOSE = ['M18 6 6 18', 'm6 6 12 12'];
const BACK = ['m12 19-7-7 7-7', 'M19 12H5'];

function backParam(params: SearchParams): string | null {
  return typeof params.back === 'string' && params.back !== '' ? params.back : null;
}

/** Base dos links desta página: filtros, separador ativo, corredor e regresso. `product` e `aisle` podem ser trocados ou retirados. */
function pageHref(params: SearchParams, tab: string, change: { product?: string | null; aisle?: string | null } = {}): string {
  const qs = filtersFrom(params);
  if (change.product !== undefined) {
    if (change.product === null) qs.delete('product');
    else qs.set('product', change.product);
  }
  const aisle = change.aisle !== undefined ? change.aisle : selectedAisle(params);
  if (aisle) qs.set('aisle', aisle);
  const back = backParam(params);
  if (back) qs.set('back', back);
  if (tab !== TABS[0].key) qs.set('tab', tab);
  const s = qs.toString();
  return s ? `/localizacoes?${s}` : '/localizacoes';
}

function Chip({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <span className="chip">
      {text}
      <a className="x" href={href} aria-label={label}>
        <Icon d={CLOSE} />
      </a>
    </span>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const tab = activeTab(params, TABS);
  const back = backHref(params);
  const aisle = selectedAisle(params);
  const product = typeof params.product === 'string' && params.product !== '' ? params.product : null;
  // Seleção = corredor (parâmetro próprio) e/ou referência (filtro de produto). O painel de detalhe de cada separador
  // depende da sua seleção: corredor em Corredores e níveis, referência em Referências.
  const hasSelection = Boolean(aisle || product);
  const inCorridors = tab === 'corredores';
  const detailOpen = inCorridors ? Boolean(aisle) : Boolean(product);

  const [picksRes, dispRes, detailRes, neverRes, abcRes, levelRes, paretoRes] = await Promise.allSettled([
    inCorridors ? fetchAislePicks(params) : Promise.resolve(null),
    inCorridors ? Promise.resolve(null) : fetchReferenceDispersion(params),
    detailOpen ? fetchLocationDetail(params) : Promise.resolve(null),
    inCorridors ? fetchNeverPicked(params) : Promise.resolve(null),
    // A classe ABC (etiquetas A/B/C) é precisa nas tabelas de referências e no painel de detalhe.
    !inCorridors || detailOpen ? fetchAbc(params) : Promise.resolve(null),
    inCorridors ? fetchLevelPicks(params) : Promise.resolve(null),
    inCorridors ? fetchLocationPareto(params) : Promise.resolve(null),
  ]);
  const picks = ok(picksRes);
  const dispersion = ok(dispRes);
  const detail = ok(detailRes);
  const neverPicked = ok(neverRes);
  const abc = ok(abcRes);
  const levelPicks = ok(levelRes);
  const pareto = ok(paretoRes);
  // Classe ABC por referência (fixa no período completo): junta-se às tabelas por referência.
  const abcOf = abcByReference(abc);
  const dated = Boolean(params.from || params.to);

  // Resposta da página: frase calculada pela API para o separador ativo; sem dados fica neutra (design.md §5).
  const headline = inCorridors ? picks : dispersion;
  const conclusion = headline && !headline.empty ? headline.sentence : 'Sem dados para este filtro: não há evidência sobre a distribuição dos picks pelo armazém.';

  // Sem corredor selecionado, o mais picado fica a laranja (como no mockup v2); com seleção, só o selecionado.
  const topAisle =
    !aisle && picks && !picks.empty && picks.details.aisles.some((a) => a.picks > 0)
      ? picks.details.aisles.reduce((a, b) => (b.picks > a.picks ? b : a)).aisle
      : null;

  // Corredores e, sempre à vista, o balde fora do layout (mesmo com 0 picks).
  const aisleCols: Col[] =
    picks && !picks.empty
      ? [
          // Por ordem alfabética (A–R), como o armazém: a ordem do eixo não muda com o filtro.
          ...[...picks.details.aisles]
            .sort((a, b) => a.aisle.localeCompare(b.aisle))
            .map((a) => ({
              key: a.aisle,
              label: a.aisle,
              value: a.picks,
              selected: a.aisle === aisle,
              highlight: a.aisle === topAisle,
              href: aisleHref(params, a.aisle),
              aria: `Selecionar o corredor ${a.aisle}: ${fmt(a.picks)} picks (${pct(a.sharePct)} %)${a.aisle === aisle ? ', selecionado' : ''}`,
              tip: {
                title: `Corredor ${a.aisle}`,
                rows: [
                  ['Picks', fmt(a.picks)],
                  ['Parte dos picks', `${pct(a.sharePct)} %`],
                ] as [string, string][],
                note: 'Clique para selecionar',
              },
            })),
          {
            key: 'fora-do-layout',
            label: 'Fora',
            sub: 'do layout',
            value: picks.details.outsideLayoutPicks,
            aria: `Fora do layout (balde): ${fmt(picks.details.outsideLayoutPicks)} picks (${pct(picks.details.outsidePct)} %)`,
            tip: {
              title: 'Fora do layout (balde)',
              rows: [
                ['Picks', fmt(picks.details.outsideLayoutPicks)],
                ['Parte dos picks', `${pct(picks.details.outsidePct)} %`],
              ] as [string, string][],
              note: 'Fica à parte dos corredores',
            },
          },
        ]
      : [];

  // Números-chave do separador Corredores e níveis: níveis 3–4 (de /kpis/level-picks) e localizações dos 80 % (de /kpis/location-pareto).
  const upper = levelPicks && !levelPicks.empty ? levelPicks.details.levels.filter((l) => l.z >= 3) : [];
  const upperNever = upper.reduce((s, l) => s + l.neverPicked, 0);
  const upperTotal = upper.reduce((s, l) => s + l.locations, 0);
  const upperPicks = upper.reduce((s, l) => s + l.picks, 0);
  const layoutLocations = levelPicks && !levelPicks.empty ? levelPicks.details.locations : null;
  const share80 = pareto && !pareto.empty && layoutLocations ? (pareto.details.locationsFor80 / layoutLocations) * 100 : null;
  const levelRows =
    levelPicks && !levelPicks.empty
      ? levelPicks.details.levels.map((l) => {
          const share = levelPicks.details.layoutPicks > 0 ? (l.picks / levelPicks.details.layoutPicks) * 100 : 0;
          return {
            key: `z${l.z}`,
            label: `Nível ${l.z}`,
            value: l.picks,
            text: `${fmt(l.picks)} · ${pct(share)} %`,
            title: `Nível ${l.z}: ${fmt(l.picks)} picks em ${fmt(l.locations)} localizações, ${fmt(l.neverPicked)} nunca picadas`,
          };
        })
      : [];

  const topRefs = dispersion && !dispersion.empty ? dispersion.details.references.slice(0, 10) : [];
  const maxLocations = Math.max(1, ...topRefs.map((r) => r.locations));
  const detailRefs = detail && !detail.empty ? detail.details.references.slice(0, 5) : [];
  const detailWaves = detail && !detail.empty ? detail.details.waves.slice(0, 5) : [];
  const maxRefPicks = Math.max(1, ...detailRefs.map((r) => r.picks));
  const maxWavePicks = Math.max(1, ...detailWaves.map((w) => w.picks));

  // Painel de detalhe (sem pedidos): substitui a coluna da direita; o ✕ fecha a seleção do separador.
  const closeHref = inCorridors ? pageHref(params, tab, { aisle: null }) : pageHref(params, tab, { product: null });
  const detailPanel = detailOpen && (
    <Chart
      question="Que referências e ondas estão ligadas à seleção?"
      pn="PN2"
      data={detail}
      className="detail"
      extra={
        <a className="xbtn" href={closeHref} aria-label="Fechar o detalhe da seleção">
          <Icon d={CLOSE} />
        </a>
      }
    >
      {detail && !detail.empty && (
        <div aria-label="Detalhe da seleção" className="detail-body">
          <div className="facts">
            <div className="fact">
              <span>Picks no layout</span>
              <b className="num">{fmt(detail.value)}</b>
            </div>
            <div className="fact">
              <span>Ondas com picks</span>
              <b className="num">{fmt(detail.details.waveCount)}</b>
            </div>
            <div className="fact">
              <span>Referências</span>
              <b className="num">{fmt(detail.details.referenceCount)}</b>
            </div>
            <div className="fact">
              <span>Corredor</span>
              <b className="num">{detail.details.aisle ?? 'Todos'}</b>
            </div>
          </div>

          <h3 className="sec">Referências mais picadas</h3>
          <div className="loclist num">
            {detailRefs.map((r) => (
              <a
                key={r.reference}
                href={pageHref(params, tab, { product: r.reference })}
                aria-label={`Selecionar a referência ${r.reference}: ${fmt(r.picks)} picks em ${fmt(r.locations)} localizações`}
              >
                <span className="refcell">
                  <AbcTag cls={abcOf.get(r.reference)} />
                  <span className="ref">{r.reference}</span>
                </span>
                <span className="mini">
                  <i style={{ width: `${(r.picks / maxRefPicks) * 100}%` }} />
                </span>
                <span className="r">{fmt(r.picks)}</span>
                <span className="go">
                  <Icon d={ARROW} />
                </span>
              </a>
            ))}
          </div>

          <h3 className="sec">Ondas com mais picks</h3>
          <div className="loclist num">
            {detailWaves.map((w) => (
              <div key={w.wave} className="row" aria-label={`Onda ${w.wave}: ${fmt(w.picks)} picks`}>
                <span className="ref">Onda {w.wave}</span>
                <span className="mini">
                  <i style={{ width: `${(w.picks / maxWavePicks) * 100}%` }} />
                </span>
                <span className="r">{fmt(w.picks)}</span>
                <span />
              </div>
            ))}
          </div>
          <p className="sub">
            {fmt(detail.details.referenceCount)} referências e {fmt(detail.details.waveCount)} ondas ligadas; mostram-se as {fmt(detailRefs.length)} e {fmt(detailWaves.length)} com mais picks.
          </p>
        </div>
      )}
    </Chart>
  );

  const corridors: ReactNode = (
    <>
      <KeyRow cols={4} label="Números-chave: corredores e níveis">
        <KeyCell question="Níveis 1–2 nunca picados" data={neverPicked} unit="%" dated={dated} />
        <KeyCell
          question="Níveis 3–4 nunca picados"
          data={levelPicks}
          value={upper.length > 0 ? upperNever : null}
          unit={`de ${fmt(upperTotal)}`}
          noComparison
          note={`${fmt(upperPicks)} ${upperPicks === 1 ? 'pick' : 'picks'} nos níveis 3–4`}
        />
        <KeyCell
          question="Localizações com 80 % dos picks"
          data={pareto}
          value={pareto && !pareto.empty ? pareto.details.locationsFor80 : null}
          unit={share80 !== null ? `(${pct(share80)} %)` : ''}
          noComparison
          note={layoutLocations !== null ? `das ${fmt(layoutLocations)} localizações do layout` : undefined}
        />
        <KeyCell question="Picks fora do layout" data={picks} unit="%" dated={dated} align="end" />
      </KeyRow>

      <div className="loc-grid">
        <Chart question="Em que corredores se concentram os picks?" pn="PN2" data={picks} className="grow">
          {picks && (
            <>
              <Columns label="Picks por corredor e fora do layout" cols={aisleCols} plotH={480} width={960} />
              <p className="legend">
                <span>
                  <i className="sw sw-acc" /> {aisle ? 'Corredor selecionado' : 'Mais picado'}
                </span>
                <span>
                  <i className="sw sw-bar" /> Outros corredores
                </span>
                <span className="muted">Clique num corredor para ver as referências e ondas ligadas.</span>
              </p>
              {/* Aviso sempre visível (design.md §10): o balde fora do layout fica à parte. */}
              <p className="note warn-note">
                <InfoGlyph />
                <span>
                  <b>Fora do layout:</b> {fmt(picks.details.outsideLayoutPicks)} picks ({pct(picks.details.outsidePct)} %) não têm localização no layout. Ficam à parte e não entram nos corredores, níveis nem no Pareto.
                </span>
              </p>
            </>
          )}
        </Chart>

        {detailOpen ? (
          detailPanel
        ) : (
          <div className="stack">
            <Chart question="Em que níveis se pica?" pn="PN2" data={levelPicks}>
              {levelPicks && !levelPicks.empty && <Bars label="Picks por nível z (só layout)" rows={levelRows} />}
            </Chart>
            <Chart question="O picking concentra-se em poucas localizações?" pn="PN2" data={pareto} className="grow">
              {pareto && !pareto.empty && (
                <ParetoCurve
                  locations={pareto.details.locations}
                  layoutLocations={layoutLocations ?? pareto.details.pickedLocations}
                  locationsFor80={pareto.details.locationsFor80}
                  neverPicked={levelPicks && !levelPicks.empty ? levelPicks.details.neverPicked : 0}
                />
              )}
            </Chart>
          </div>
        )}
      </div>
    </>
  );

  const references: ReactNode = (
    <div className="loc-grid">
      <Chart question="Que referências estão mais espalhadas pelo armazém?" pn="PN2" data={dispersion} className="grow">
        {dispersion && (
          <>
            <table className="tbl num" aria-label="Referências com mais localizações distintas">
              <thead>
                <tr>
                  <th scope="col">Referência</th>
                  <th scope="col" className="w-bar">
                    <span className="sr-only">Localizações, em barra</span>
                  </th>
                  <th scope="col" className="r">
                    Localizações
                  </th>
                  <th scope="col" className="r">
                    Corredores
                  </th>
                  <th scope="col" className="r">
                    Picks
                  </th>
                  <th scope="col" className="w-go">
                    <span className="sr-only">Selecionar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {topRefs.map((r) => {
                  const href = pageHref(params, tab, { product: r.reference });
                  const selected = r.reference === product;
                  return (
                    <tr key={r.reference} className={selected ? 'sel' : undefined}>
                      <td>
                        <a href={href} aria-label={`Selecionar a referência ${r.reference}`} aria-current={selected ? 'true' : undefined}>
                          <AbcTag cls={abcOf.get(r.reference)} />
                          <span className="ref">{r.reference}</span>
                        </a>
                      </td>
                      <td>
                        <a href={href} tabIndex={-1} aria-hidden="true">
                          <span className="mini">
                            {/* Largura calculada a partir dos dados: único estilo inline permitido. */}
                            <i style={{ width: `${(r.locations / maxLocations) * 100}%` }} />
                          </span>
                        </a>
                      </td>
                      <td className="r">
                        <a href={href} tabIndex={-1} aria-hidden="true">
                          {fmt(r.locations)}
                        </a>
                      </td>
                      <td className="r">
                        <a href={href} tabIndex={-1} aria-hidden="true">
                          {fmt(r.aisles)}
                        </a>
                      </td>
                      <td className="r">
                        <a href={href} tabIndex={-1} aria-hidden="true">
                          {fmt(r.picks)}
                        </a>
                      </td>
                      <td>
                        <a href={href} tabIndex={-1} aria-hidden="true">
                          <span className="go">
                            <Icon d={ARROW} />
                          </span>
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="note warn-note">
              <InfoGlyph />
              <span>
                <b>Fora do layout:</b> {fmt(dispersion.details.outsideLayoutPicks)} picks (balde) não entram nestas contagens.
              </span>
            </p>
          </>
        )}
      </Chart>
      {detailOpen ? detailPanel : <AbcSection data={abc} />}
    </div>
  );

  return (
    <Shell path="/localizacoes" params={params} wide>
      <header className="head">
        <div>
          <h1>
            O volume está disperso por muitas localizações e corredores? <Pn>PN2</Pn>
          </h1>
          <p>
            <b>Principal conclusão:</b> {conclusion}
          </p>
        </div>
        {/* Chegada por drill-through (AC16): mostra a seleção e permite voltar com os filtros de origem. */}
        {(back || hasSelection) && (
          <div className="crumb" aria-label="Seleção vinda da página principal">
            <a href={back ?? '/'}>
              <Icon d={BACK} />
              Voltar à Principal
            </a>
            {product && <Chip text={`Seleção: referência ${product}`} href={pageHref(params, tab, { product: null })} label="Limpar a referência selecionada" />}
            {aisle && <Chip text={`Seleção: corredor ${aisle}`} href={pageHref(params, tab, { aisle: null })} label="Limpar o corredor selecionado" />}
          </div>
        )}
      </header>

      <Tabs path="/localizacoes" params={params} tabs={TABS} />

      {inCorridors ? corridors : references}
    </Shell>
  );
}
