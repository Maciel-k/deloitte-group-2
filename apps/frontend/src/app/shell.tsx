// Estrutura comum às 4 páginas: navegação lateral + a mesma barra de filtros (AC13, AC19, docs/design.md §3).
// A vista é o caminho do URL e os filtros são a query string; a navegação reencaminha os filtros,
// por isso mantêm-se ao mudar de página e abrir ou recarregar um URL restaura tudo.
import type { ReactNode } from 'react';
import type { SearchParams } from '../lib/api';
import { filtersFrom } from '../lib/api';
import { FilterBar } from './filter-bar';
import { ThemeToggle } from './theme-toggle';

type IconName = 'grid' | 'waves' | 'warehouse' | 'trend';

export const PAGES = [
  { href: '/', label: 'Principal', question: 'Que hipótese tem mais evidência?', icon: 'grid' },
  { href: '/ondas', label: 'Ondas', question: 'As ondas estão bem constituídas?', icon: 'waves' },
  { href: '/localizacoes', label: 'Localizações', question: 'Onde se concentra o picking?', icon: 'warehouse' },
  { href: '/tendencia', label: 'Tendência e qualidade', question: 'Está a ficar mais exigente?', icon: 'trend' },
] as const satisfies readonly { href: string; label: string; question: string; icon: IconName }[];

// Ícones de traço de 1,75 (design.md §3): só na navegação e nos controlos.
function Icon({ name }: { name: IconName }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      {name === 'grid' && (
        <>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </>
      )}
      {name === 'waves' && (
        <>
          <path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
          <path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
          <path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
        </>
      )}
      {name === 'warehouse' && (
        <>
          <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z" />
          <path d="M6 18h12" />
          <path d="M6 14h12" />
          <rect x="6" y="10" width="12" height="12" />
        </>
      )}
      {name === 'trend' && (
        <>
          <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
          <polyline points="16 7 22 7 22 13" />
        </>
      )}
    </svg>
  );
}

export function Shell({
  path,
  params,
  children,
  filterNotes,
}: {
  path: (typeof PAGES)[number]['href'];
  params: SearchParams;
  children: ReactNode;
  /** Texto extra dentro do botão "A que gráficos se aplica cada filtro?" (por exemplo o efeito do filtro nas três regras). */
  filterNotes?: ReactNode;
  /** Já não tem efeito (a largura é do layout em grelha); as subpáginas ainda o passam e são redesenhadas no R2. */
  wide?: boolean;
}) {
  const qs = filtersFrom(params).toString();
  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <div className="brand-mark">
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5" />
              <path d="M12 22V12" />
            </svg>
          </div>
          <div>
            <b>Armazém de calçado</b>
            <span>Operações · picking</span>
          </div>
        </div>
        <nav className="nav" aria-label="Páginas">
          {PAGES.map((p) => (
            <a key={p.href} href={qs ? `${p.href}?${qs}` : p.href} aria-current={p.href === path ? 'page' : undefined}>
              <Icon name={p.icon} />
              <span className="lbl">
                <span>{p.label}</span>
                <small>{p.question}</small>
              </span>
            </a>
          ))}
        </nav>
        {/* Proveniência: texto fixo, a API não devolve estes valores (docs/data-analysis/verificacao-pandas.md). */}
        <div className="side-foot">
          <div className="ok">
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <span>Verificado em pandas: 0 diferenças em 11 931 campos</span>
          </div>
          <div>
            Dados de 05/01 a 19/10/2023
            <br />
            Data de criação do pedido
          </div>
          <div>122 370 linhas · 0 rejeitadas</div>
          <ThemeToggle />
        </div>
      </aside>
      <main className="main">
        <FilterBar params={params} notes={filterNotes} />
        {children}
      </main>
    </div>
  );
}

/** Página só com estrutura: título e a pergunta de negócio, sem valores (AC36). */
export function Skeleton({ title, question }: { title: string; question: string }) {
  return (
    <section aria-label={title}>
      <h1 style={{ fontSize: '1.25rem' }}>{title}</h1>
      <p>{question}</p>
    </section>
  );
}
