// Página principal (#12, AC19, AC20, #32): painel de decisão com duas "portas" (docs/design.md §14, mockup v2).
// Dois cartões de hipótese lado a lado, a faixa "Serve as duas hipóteses" e o perfil da operação, sem escolher uma hipótese.
// Só chama a API (AC27); os filtros vêm do URL e seguem para todos os endpoints.
// Também é o ponto de partida do drill-through para Localizações (AC16).
import type { AbcEnvelope, Envelope, FilterScopes, SearchParams } from '../lib/api';
import {
  fetchAbc,
  fetchFilterScopes,
  fetchMultiAisle,
  fetchMultiSector,
  fetchNeverPicked,
  fetchOrdersPerWave,
  fetchReferenceDispersion,
  fetchSectorShare,
  fetchUnitsPerOrder,
  filtersFrom,
  localizacoesHref,
} from '../lib/api';
import { AbcSection } from './abc-section';
import type { Col } from './columns';
import { Columns } from './columns';
import { InfoGlyph, InfoTip } from './info-tip';
import { abcByReference, AbcTag, Bars, Evidence, fmt, KeyCell, pct, Pn, ratio } from './kpi-tile';
import { Shell } from './shell';

export const dynamic = 'force-dynamic';

const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

function Arrow() {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  // Cada pedido falha sozinho: um indicador em falta não esconde os restantes.
  const [upo, scopesRes, abcRes, opw, share, multi, disp, never, aisle] = await Promise.allSettled([
    fetchUnitsPerOrder(params),
    fetchFilterScopes(params),
    fetchAbc(params),
    fetchOrdersPerWave(params),
    fetchSectorShare(params),
    fetchMultiSector(params),
    fetchReferenceDispersion(params),
    fetchNeverPicked(params),
    fetchMultiAisle(params),
  ]);
  const unitsPerOrder: Envelope | null = ok(upo);
  const scopes: FilterScopes | null = ok(scopesRes);
  const abc: AbcEnvelope | null = ok(abcRes);
  const wave = ok(opw);
  const sectorShare = ok(share);
  const multiSector = ok(multi);
  const dispersion = ok(disp);
  const neverPicked = ok(never);
  const multiAisle = ok(aisle);

  // Top 5 das referências mais espalhadas (a API já as devolve por ordem decrescente de localizações).
  const topRefs = dispersion && !dispersion.empty ? dispersion.details.references.slice(0, 5) : [];
  const maxLocations = Math.max(1, ...topRefs.map((r) => r.locations));

  // Ligações às subpáginas, com os filtros mantidos.
  const filterQs = filtersFrom(params).toString();
  const to = (path: string) => (filterQs ? `${path}?${filterQs}` : path);
  const dated = Boolean(params.from || params.to);
  const abcOf = abcByReference(abc);

  // Mini distribuição por n.º de corredores (dados de /kpis/multi-aisle-waves).
  const aisleCols: Col[] =
    multiAisle && !multiAisle.empty
      ? multiAisle.details.distribution.map((b) => ({
          key: b.label,
          label: b.label,
          value: b.count,
          aria: `${b.label} ${b.label === '1' ? 'corredor' : 'corredores'}: ${fmt(b.count)} ondas (${pct(b.sharePct)} %)`,
          tip: {
            title: `${b.label} ${b.label === '1' ? 'corredor' : 'corredores'}`,
            rows: [
              ['Ondas', fmt(b.count)],
              ['Parte do total', `${pct(b.sharePct)} %`],
            ],
          },
        }))
      : [];

  const scopesNotes =
    scopes && !scopes.empty ? (
      <div aria-label="Efeito do filtro nas três semânticas" className="num">
        <p style={{ margin: '12px 0 6px' }}>
          <b>O mesmo filtro, três regras</b>
        </p>
        <ul>
          <li>
            Visuais de produto — {scopes.lines.rule.label}: {fmt(scopes.lines.units)}
          </li>
          <li>
            Visuais de pedido — {scopes.orders.rule.label}: {fmt(scopes.orders.units)} em {fmt(scopes.orders.orders)} pedidos ({ratio(scopes.orders.unitsPerOrder)} por
            pedido)
          </li>
          <li>
            Visuais por onda — {scopes.waves.rule.label}: {fmt(scopes.waves.units)} em {fmt(scopes.waves.waves)} ondas, {fmt(scopes.waves.orders)} pedidos e{' '}
            {fmt(scopes.waves.picks)} picks
          </li>
        </ul>
      </div>
    ) : null;

  // Aviso de setor único: sempre visível (design.md §10), vem da limitação da API.
  const sectorWarning = sectorShare?.limitation ?? multiSector?.limitation;
  // A unidade da API já traz o "%" (por exemplo "% de pedidos multissetor"), por isso o valor leva o sufixo aqui.
  const bigPct = (d: { empty: boolean; value: number | null } | null) => (d && !d.empty ? `${pct(d.value)} %` : d ? 'sem dados' : 'indisponível');

  return (
    <Shell path="/" params={params} filterNotes={scopesNotes}>
      <header className="head">
        <div>
          <h1>Reorganizar as localizações ou mudar a constituição das ondas?</h1>
          <p>
            <b>Evidência das duas hipóteses, com os filtros em uso.</b> O dashboard não escolhe: a decisão é do grupo.
          </p>
        </div>
      </header>

      <div className="doors">
        <section className="hyp" aria-label="Hipótese: mudar a constituição das ondas">
          <div className="hyp-h">
            <h2>Mudar a constituição das ondas</h2>
            <Pn>PN1</Pn>
            <span className="sp" />
            <a className="cta" href={to('/ondas')}>
              Analisar ondas
              <Arrow />
            </a>
          </div>
          <div className="pair">
            <KeyCell question="Pedidos por onda" data={wave} unit="" dated={dated} />
            <KeyCell
              question="Pedidos partidos entre ondas"
              data={wave}
              value={wave?.details.splitPct ?? null}
              unit="%"
              noComparison
              note={wave ? `${fmt(wave.details.splitOrders)} de ${fmt(wave.details.orders)} pedidos` : undefined}
              align="end"
            />
          </div>
          <Evidence question="Como se distribuem as ondas por n.º de pedidos?" pn="PN1" data={wave}>
            {wave && !wave.empty && (
              <Bars
                label="Ondas por faixa de pedidos"
                rows={wave.details.distribution.map((b) => ({
                  key: b.label,
                  label: `${b.label} ${b.label === '1' ? 'pedido' : 'pedidos'}`,
                  value: b.count,
                  // A barra laranja é a das ondas de um só pedido: é a que a resposta destaca.
                  highlight: b.label === '1',
                  text: `${fmt(b.count)} ondas (${pct(b.sharePct)} %)`,
                }))}
              />
            )}
          </Evidence>
        </section>

        <section className="hyp" aria-label="Hipótese: reorganizar as localizações">
          <div className="hyp-h">
            <h2>Reorganizar as localizações</h2>
            <Pn>PN2</Pn>
            <span className="sp" />
            <a className="cta" href={to('/localizacoes')}>
              Analisar localizações
              <Arrow />
            </a>
          </div>
          <div className="pair">
            <KeyCell question="Localizações por referência" data={dispersion} unit="mediana" dated={dated} />
            <KeyCell question="Níveis 1–2 nunca picados" data={neverPicked} unit="%" dated={dated} align="end" />
          </div>
          <Evidence
            question="Que referências estão mais espalhadas?"
            pn="PN2"
            data={dispersion}
            extra={<span className="hint">Clique para abrir em Localizações</span>}
          >
            <table className="tbl num" aria-label="Referências com mais localizações distintas">
              <thead className="sr-only">
                <tr>
                  <th scope="col">Referência</th>
                  <th scope="col">Localizações, em barra</th>
                  <th scope="col">Localizações</th>
                  <th scope="col">Corredores</th>
                  <th scope="col">Abrir em Localizações</th>
                </tr>
              </thead>
              <tbody>
                {topRefs.map((r) => {
                  const href = localizacoesHref(params, { reference: r.reference });
                  return (
                    <tr key={r.reference}>
                      <td>
                        <a href={href} aria-label={`Ver a referência ${r.reference} em Localizações`}>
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
                          {fmt(r.locations)} loc.
                        </a>
                      </td>
                      <td className="r muted">
                        <a href={href} tabIndex={-1} aria-hidden="true">
                          {fmt(r.aisles)} corr.
                        </a>
                      </td>
                      <td>
                        <a href={href} tabIndex={-1} aria-hidden="true">
                          <span className="go">
                            <Arrow />
                          </span>
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Evidence>
        </section>
      </div>

      <section className="bridge" aria-label="Serve as duas hipóteses">
        <KeyCell question="Ondas que atravessam mais de um corredor" data={multiAisle} unit="%" dated={dated} />
        <div className="mid">
          <p className="answer small clamp2" title={multiAisle && !multiAisle.empty ? multiAisle.sentence : undefined}>
            <b>Serve as duas hipóteses</b> <Pn>PN1 · PN2</Pn> {multiAisle && !multiAisle.empty ? multiAisle.sentence : null}
          </p>
          {aisleCols.length > 0 && (
            <div className="mini-dist">
              <Columns label="Ondas por n.º de corredores" cols={aisleCols} plotH={54} width={560} />
            </div>
          )}
        </div>
        <a className="cta" href={to('/ondas')}>
          Ver por corredor
          <Arrow />
        </a>
      </section>

      <div className="sec-h">
        <h2>Perfil da operação</h2>
        <p>Indicadores mínimos do enunciado</p>
        <span className="line" />
      </div>
      <div className="profile">
        <AbcSection data={abc} />

        <section className="cell" aria-label="Perfil do pedido">
          <span className="kl">
            Quantas unidades tem o pedido típico? <Pn>PN3</Pn>
            {unitsPerOrder && !unitsPerOrder.empty && (
              <InfoTip label="Quantas unidades tem o pedido típico?" rule={unitsPerOrder.rule.label} context={unitsPerOrder.context} limitation={unitsPerOrder.limitation} />
            )}
          </span>
          {!unitsPerOrder ? (
            <p role="alert" className="empty">
              Não foi possível obter os dados.
            </p>
          ) : unitsPerOrder.empty ? (
            <p className="empty">Sem dados para este filtro.</p>
          ) : (
            <>
              <span className="kv num">
                {fmt(unitsPerOrder.details.median)}
                <small>unidades (mediana)</small>
              </span>
              <p className="answer small">
                Média <b className="num">{ratio(unitsPerOrder.value)}</b> · p90 <b className="num">{fmt(unitsPerOrder.details.p90)}</b>
              </p>
            </>
          )}
        </section>

        <section className="cell" aria-label="Setor e pedidos multissetor">
          <span className="kl">
            Setor e pedidos multissetor
            {(sectorShare || multiSector) && (
              <InfoTip
                label="Setor e pedidos multissetor"
                rule={sectorShare?.rule.label ?? multiSector?.rule.label}
                context={sectorShare?.context ?? multiSector?.context}
                limitation={sectorWarning}
                align="end"
              />
            )}
          </span>
          <div className="duo">
            <span className="kv num">
              {bigPct(sectorShare)}
              {sectorShare && !sectorShare.empty && sectorShare.details.topSector && <small>no setor {sectorShare.details.topSector}</small>}
            </span>
            <span className="kv num">
              {bigPct(multiSector)}
              <small>multissetor</small>
            </span>
          </div>
          {sectorWarning && (
            <p className="note">
              <InfoGlyph />
              <span>{sectorWarning}</span>
            </p>
          )}
        </section>
      </div>
    </Shell>
  );
}
