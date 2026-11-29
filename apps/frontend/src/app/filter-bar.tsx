// Barra de filtros no topo (docs/design.md §8). Formulário GET: o estado vive no URL, por isso
// abrir ou recarregar um URL restaura os filtros (AC13). Sem JavaScript no cliente.
import type { ReactNode } from 'react';
import type { SearchParams } from '../lib/api';

const val = (p: SearchParams, k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '');

const ABC_OPTIONS = [
  { value: '', label: 'Todas', swatch: null },
  { value: 'A', label: 'A', swatch: 'sw-a' },
  { value: 'B', label: 'B', swatch: 'sw-b' },
  { value: 'C', label: 'C', swatch: 'sw-c' },
] as const;

export function FilterBar({ params, notes }: { params: SearchParams; notes?: ReactNode }) {
  const abc = val(params, 'abcClass');
  return (
    <form method="get" aria-label="Filtros" className="filters">
      {/* Barra compacta (docs/design.md §14.7): sem rótulos visíveis; o nome de cada campo fica em `aria-label` e no `title`. */}
      <span className="input">
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
        </svg>
        <input type="date" name="from" defaultValue={val(params, 'from')} aria-label="De (data de criação do pedido)" title="De (data de criação do pedido)" />
      </span>
      <span className="input">
        <input type="date" name="to" defaultValue={val(params, 'to')} aria-label="Até (inclusive)" title="Até (inclusive)" />
      </span>
      <span className="input input-product">
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          type="text"
          name="product"
          defaultValue={val(params, 'product')}
          maxLength={40}
          placeholder="Todas as referências"
          aria-label="Produto (referência)"
          title="Produto (referência)"
        />
      </span>
      <div className="seg" role="radiogroup" aria-label="Classe ABC (calculada, fixa)" title="Classe ABC (calculada, fixa)">
        {ABC_OPTIONS.map((o) => (
          <label key={o.label}>
            <input type="radio" name="abcClass" value={o.value} defaultChecked={abc === o.value || (o.value === '' && !/^[ABC]$/.test(abc))} aria-label={o.label} />
            {o.swatch && <i className={`sw ${o.swatch}`} aria-hidden="true" />}
            {o.label}
          </label>
        ))}
      </div>
      {/* Separador ativo, seleção própria de Localizações e contexto de regresso: não são filtros, mas não se perdem ao aplicar. */}
      {/^[A-R]$/.test(val(params, 'aisle')) && <input type="hidden" name="aisle" value={val(params, 'aisle')} />}
      {/^[a-z-]{1,20}$/.test(val(params, 'tab')) && <input type="hidden" name="tab" value={val(params, 'tab')} />}
      {val(params, 'back') && <input type="hidden" name="back" value={val(params, 'back')} />}
      <button type="submit" className="btn btn-p">
        Aplicar
      </button>
      <a href="?" className="btn btn-g">
        Limpar
      </a>
      <div className="spacer" />
      <FilterApplicability>{notes}</FilterApplicability>
    </form>
  );
}

/** A que visuais cada filtro se aplica (história 24, ADR 0004). Fica dentro do botão da barra de filtros. */
export function FilterApplicability({ children }: { children?: ReactNode }) {
  return (
    <details className="applies">
      <summary className="scope">
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4" />
          <path d="M12 8h.01" />
        </svg>
        <span>
          Os filtros aplicam-se a todas as páginas · <u>a que gráficos se aplicam?</u>
        </span>
      </summary>
      <div className="applies-pop">
        <ul>
          <li>
            <b>Período</b> (data de criação do pedido, extremos incluídos): todos os visuais.
          </li>
          <li>
            <b>Produto</b> e <b>classe ABC</b>: visuais de produto filtram as linhas; visuais de pedido, os pedidos que contêm; visuais por onda, as ondas que
            contêm, com todos os seus pedidos e picks.
          </li>
          <li>
            <b>Corredor</b>: só visuais baseados em localização (ainda não disponível).
          </li>
        </ul>
        {children}
      </div>
    </details>
  );
}
