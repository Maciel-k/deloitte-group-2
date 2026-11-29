// Blocos da página principal (docs/design.md §3, §4, §6). Estilos em globals.css; cores só por tokens.
// Só mostram o que a API calculou: sem valor, falha ou estado vazio dizem-no, nunca inventam (AC36).
import type { ReactNode } from 'react';
import type { AbcClass, Comparison, KpiEnvelope } from '../lib/api';
import { fmt, fmtKind, kindOf, pct, ratio } from '../lib/format';
import type { Kind } from '../lib/format';
import { InfoGlyph, InfoTip } from './info-tip';

// As subpáginas (ticket R2) ainda importam estes nomes para estilos inline; apontam para tokens, não para hexadecimais.
export const INK = 'var(--text)';
export const MUTED = 'var(--text-3)';
export const LINE = 'var(--line)';

// Formatação partilhada (lib/format.ts): as páginas continuam a importar daqui.
export { fmt, pct, ratio };

type Env = KpiEnvelope<unknown>;

const TAG: Record<AbcClass, string> = { A: 'tag tag-a', B: 'tag tag-b', C: 'tag tag-c' };

/** Etiqueta da classe ABC. A letra está sempre escrita: a classe não depende só da cor. */
export function AbcTag({ cls }: { cls: AbcClass | undefined }) {
  if (!cls) return null;
  return (
    <span className={TAG[cls]} title={`Classe ${cls}`}>
      {cls}
    </span>
  );
}

/** Classe ABC de cada referência, a partir da curva da API (a classe é fixa no período completo). */
export function abcByReference(abc: { empty: boolean; details: { curve: { reference: string; abcClass: AbcClass }[] } } | null): Map<string, AbcClass> {
  const m = new Map<string, AbcClass>();
  if (abc && !abc.empty) for (const p of abc.details.curve) m.set(p.reference, p.abcClass);
  return m;
}

export function Pn({ children }: { children: ReactNode }) {
  return <span className="pn">{children}</span>;
}

/** Ícone "ⓘ" das limitações (traço, sem decoração). */
export const InfoIcon = InfoGlyph;
export { InfoTip };

const NO_COMPARISON = 'Sem comparação para este indicador';

const DAY_MS = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const monthAbbr = new Intl.DateTimeFormat('pt-PT', { month: 'short', timeZone: 'UTC' });

/** Mês completo (do dia 1 ao último dia): "set"; qualquer outro período: "dd/mm–dd/mm". */
function periodName(from: string, to: string): string {
  const last = iso(Date.UTC(new Date(utc(from)).getUTCFullYear(), new Date(utc(from)).getUTCMonth() + 1, 0));
  if (from.endsWith('-01') && to === last) return monthAbbr.format(new Date(utc(from))).replace('.', '');
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return `${dm(from)}–${dm(to)}`;
}

const Arrow = ({ up }: { up: boolean }) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    {up ? <path d="M12 19V5M5 12l7-7 7 7" /> : <path d="M12 5v14M19 12l-7 7-7-7" />}
  </svg>
);

/**
 * Comparação curta do KPI (mockups): seta, variação a negrito e "set 3,75 vs ago 4,34". A API só devolve o período
 * anterior; o valor do período atual deriva dele e da variação (`previous × (1 + changePct)`). O período atual
 * começa logo a seguir ao anterior; sem filtro de datas é o mês seguinte, com filtro tem a mesma duração.
 * O texto completo da API fica no `title`.
 */
function CompareLine({ cmp, kind, dated }: { cmp: Comparison; kind: Kind; dated: boolean }) {
  const prev = cmp.previous;
  const win = cmp.previousPeriod;
  if (!cmp.available || prev === null || prev === undefined || !win) {
    return (
      <span className="muted" title={cmp.label}>
        {NO_COMPARISON}
      </span>
    );
  }
  if (cmp.changePct === null || cmp.changePct === undefined) {
    return (
      <span className="muted" title={cmp.label}>
        Variação não calculável (valor anterior a 0)
      </span>
    );
  }
  const cur = prev * (1 + cmp.changePct / 100);
  const start = utc(win.to) + DAY_MS;
  const days = (utc(win.to) - utc(win.from)) / DAY_MS + 1;
  const curTo = dated
    ? iso(start + (days - 1) * DAY_MS)
    : iso(Date.UTC(new Date(start).getUTCFullYear(), new Date(start).getUTCMonth() + 1, 0));
  const show = (n: number) => (kind === 'pct' ? `${pct(n)} %` : kind === 'ratio' ? ratio(n) : fmt(n));
  // Indicadores em %: diferença em pontos percentuais; os restantes, variação relativa.
  const change = kind === 'pct' ? cur - prev : cmp.changePct;
  const up = change > 0;
  const text = `${change < 0 ? '−' : up ? '+' : ''}${pct(Math.abs(change))}${kind === 'pct' ? ' p.p.' : ' %'}`;
  return (
    <>
      {change !== 0 && <Arrow up={up} />}
      <b className="d">{text}</b>
      <span title={cmp.label}>
        {periodName(iso(start), curTo)} {show(cur)} vs {periodName(win.from, win.to)} {show(prev)}
      </span>
    </>
  );
}

/**
 * KPI em destaque: pergunta + PN, valor, comparação e uma linha de contexto ou limitação (AC8).
 * Com `href` é uma ligação (a seta de "ver mais" aparece no hover e no foco); sem ele, um bloco simples.
 */
export function KpiTile({
  question,
  pn,
  data,
  value,
  unit,
  noComparison,
  dated,
  note,
  href,
}: {
  question: string;
  pn: string;
  data: Env | null;
  /** Substitui `data.value` (por exemplo a % de pedidos partidos, que vem dos detalhes). */
  value?: number | null;
  /** Unidade curta por baixo do valor; a da API (completa) fica no `title` quando é substituída. */
  unit?: string;
  /** A comparação da API não é deste valor (por exemplo a % de pedidos partidos): mostra "Sem comparação…". */
  noComparison?: boolean;
  /** Há filtro de datas: o período atual da comparação tem a duração do anterior (senão é o mês seguinte). */
  dated?: boolean;
  note?: string;
  href?: string;
}) {
  const shown = value !== undefined ? value : (data?.value ?? null);
  const unitShown = unit ?? data?.unit ?? '';
  // O tipo (percentagem, rácio, contagem) vem da unidade da API: o texto curto pode perder o "por onda".
  const kind = kindOf(data?.unit && value === undefined ? data.unit : unitShown);
  const body = (
    <>
      <h3 className="q">
        <span>{question}</span>
        <Pn>{pn}</Pn>
      </h3>
      {!data ? (
        <p role="alert" className="alert">
          Não foi possível obter os dados.
        </p>
      ) : data.empty ? (
        <p className="alert">Sem dados para este filtro.</p>
      ) : (
        <>
          <p className="v num">
            {fmtKind(shown, kind)}
            <small title={unit ? data.unit : undefined}>{unitShown}</small>
          </p>
          <p className="cmp">
            {noComparison ? <span className="muted">{NO_COMPARISON}</span> : <CompareLine cmp={data.comparison} kind={kind} dated={Boolean(dated)} />}
          </p>
          {/* A regra do filtro vai no title (texto completo); a linha visível é a limitação do indicador. */}
          <p className="ctx clamp3" title={`${note ?? data.limitation} Regra: ${data.rule.label}.`}>
            {note ?? data.limitation}
          </p>
        </>
      )}
      {href && data && !data.empty && (
        <span className="more" aria-hidden="true">
          <svg className="i" viewBox="0 0 24 24">
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </span>
      )}
    </>
  );
  // Só é ligação quando há valor para mostrar; o nome acessível vem do conteúdo (pergunta, valor, comparação).
  return href && data && !data.empty ? (
    <a className="kpi" href={href}>
      {body}
    </a>
  ) : (
    <section className="kpi" aria-label={question}>
      {body}
    </section>
  );
}

/** Cabeçalho de um gráfico: pergunta (h2/h3) + PN + ⓘ (regra, contexto e limitação da API) + espaço para extras à direita. */
function ChartHead({ question, pn, data, extra, level, className }: { question: string; pn: string; data: Env | null; extra?: ReactNode; level: 2 | 3; className: string }) {
  const Title = level === 2 ? 'h2' : 'h3';
  return (
    <div className={className}>
      <Title>{question}</Title>
      <Pn>{pn}</Pn>
      {data && <InfoTip label={question} rule={data.rule.label} context={data.context} limitation={data.limitation} />}
      <span className="sp" />
      {extra}
    </div>
  );
}

/**
 * Resposta do gráfico (docs/design.md §5): a frase da API, no máximo 2 linhas (texto completo no `title`), e depois o gráfico.
 * Os estados de erro e vazio mantêm-se; a regra e a limitação ficam no ⓘ do cabeçalho, nunca no fundo.
 */
function ChartBody({ data, answer, children }: { data: Env | null; answer?: ReactNode; children: ReactNode }) {
  if (!data) {
    return (
      <p role="alert" className="empty">
        Não foi possível obter os dados.
      </p>
    );
  }
  if (data.empty) return <p className="empty">Sem dados para este filtro.</p>;
  return (
    <>
      <p className="answer clamp2" title={answer === undefined ? data.sentence : undefined}>
        {answer === undefined ? data.sentence : answer}
      </p>
      {children}
    </>
  );
}

/** Painel de gráfico v2 (`.cp`): pergunta + PN + ⓘ + extras, a resposta da API e o gráfico. */
export function Chart({
  question,
  pn,
  data,
  children,
  className,
  extra,
  level = 2,
  answer,
}: {
  question: string;
  pn: string;
  data: Env | null;
  children: ReactNode;
  className?: string;
  /** Resposta própria do gráfico, calculada a partir dos dados; por omissão, a frase da API. */
  answer?: ReactNode;
  /** Migalhas, etiquetas ou ligações, à direita do cabeçalho. */
  extra?: ReactNode;
  level?: 2 | 3;
  /** Já não tem efeito: a limitação está sempre no ⓘ do cabeçalho. */
  hideLimit?: boolean;
}) {
  return (
    <section className={className ? `cp ${className}` : 'cp'} aria-label={question}>
      <ChartHead question={question} pn={pn} data={data} extra={extra} level={level} className="cp-h" />
      <ChartBody data={data} answer={answer}>
        {children}
      </ChartBody>
    </section>
  );
}

/** Gráfico de evidência dentro de um cartão de hipótese (`.ev`): mesma anatomia do painel `.cp`, sem moldura própria. */
export function Evidence({ question, pn, data, children, extra }: { question: string; pn: string; data: Env | null; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="ev" aria-label={question}>
      <ChartHead question={question} pn={pn} data={data} extra={extra} level={3} className="evh" />
      <ChartBody data={data}>{children}</ChartBody>
    </section>
  );
}

/** Esqueleto de carregamento de uma subpágina (docs/design.md §12): painéis vazios, nunca um spinner a meio do conteúdo. */
export function PageSkeleton({ panels = 4 }: { panels?: number }) {
  return (
    <div className="app" aria-busy="true" aria-label="A carregar">
      <aside className="side" />
      <main className="main">
        <div className="sk sk-head" />
        <div className="grid-2">
          {Array.from({ length: panels }, (_, i) => (
            <div key={i} className="panel sk-panel" />
          ))}
        </div>
      </main>
    </div>
  );
}

/** Faixa de números-chave (`.keyrow`): um só painel com células separadas por filetes. `cols` é o n.º de colunas. */
export function KeyRow({ cols, label, children }: { cols: number; label: string; children: ReactNode }) {
  return (
    // Número de colunas calculado a partir do n.º de células: único estilo inline da faixa.
    <section className="keyrow" aria-label={label} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {children}
    </section>
  );
}

/**
 * Célula de número-chave (`.kc`, docs/design.md §6): rótulo curto + ⓘ, valor + unidade e uma só linha de contexto,
 * a comparação curta (CompareLine) ou, quando a comparação não é deste valor, a nota. A regra e a limitação vão no ⓘ.
 */
export function KeyCell({
  question,
  data,
  value,
  unit,
  noComparison,
  dated,
  note,
  hl,
  align,
  comparison,
  kind: kindProp,
}: {
  question: string;
  data: Env | null;
  /** Substitui `data.value` (por exemplo a % de pedidos partidos, que vem dos detalhes). */
  value?: number | null;
  /** Unidade curta ao lado do valor; a da API (completa) fica no `title` quando é substituída. */
  unit?: string;
  /** Comparação própria deste valor, quando não é a do envelope (por exemplo as 4 comparações da Tendência). */
  comparison?: Comparison;
  /** Formato do valor, quando a unidade curta não o diz. */
  kind?: Kind;
  /** A comparação da API não é deste valor: mostra a `note` (ou "Sem comparação…"). */
  noComparison?: boolean;
  dated?: boolean;
  note?: string;
  /** Valor a laranja: o indicador que a conclusão destaca. */
  hl?: boolean;
  align?: 'start' | 'end';
}) {
  const shown = value !== undefined ? value : (data?.value ?? null);
  const unitShown = unit ?? data?.unit ?? '';
  const kind = kindProp ?? kindOf(data?.unit && value === undefined ? data.unit : unitShown);
  return (
    <div className={hl ? 'kc hl' : 'kc'} role="group" aria-label={question}>
      <span className="kl">
        {question}
        {data && <InfoTip label={question} rule={data.rule.label} context={data.context} limitation={data.limitation} align={align} />}
      </span>
      {!data ? (
        <span role="alert" className="kk">
          Não foi possível obter os dados.
        </span>
      ) : data.empty ? (
        <span className="kk">Sem dados para este filtro.</span>
      ) : (
        <>
          <span className="kv num">
            {fmtKind(shown, kind)}
            <small title={unit ? data.unit : undefined}>{unitShown}</small>
          </span>
          <span className="kk">
            {noComparison ? <span>{note ?? NO_COMPARISON}</span> : <CompareLine cmp={comparison ?? data.comparison} kind={kind} dated={Boolean(dated)} />}
          </span>
        </>
      )}
    </div>
  );
}

/** Barras horizontais com valor e rótulo à vista (não depende só da cor). A barra laranja marca a evidência que a frase destaca. */
export function Bars({
  rows,
  label,
}: {
  rows: { key: string; label: ReactNode; value: number; text: string; highlight?: boolean; /** Tooltip nativo com o contexto do ponto. */ title?: string }[];
  label: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul aria-label={label} className="hb num">
      {rows.map((r) => (
        <li key={r.key} title={r.title} className={r.highlight ? 'hb-row hl' : 'hb-row'}>
          <span className="hb-l">{r.label}</span>
          <span aria-hidden="true" className="hb-t">
            {/* Largura calculada a partir dos dados: único estilo inline permitido. */}
            <span className="hb-f" style={{ display: 'block', width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="hb-v">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}
