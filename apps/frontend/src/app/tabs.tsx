// Separadores das páginas densas (docs/design.md §14.5). São ligações com o parâmetro `tab` no URL:
// preservam todos os filtros e seleções (tudo o que já está no URL), só mudam o separador.
// O separador por omissão é o primeiro e não leva `tab` no URL. Sem JavaScript no cliente.
import type { SearchParams } from '../lib/api';

export interface TabDef {
  key: string;
  label: string;
  /** Resumo do que o separador contém (a etiqueta pequena ao lado do nome). */
  hint?: string;
}

/** Separador ativo: o `tab` do URL se for um dos separadores, senão o primeiro. */
export function activeTab(params: SearchParams, tabs: readonly TabDef[]): string {
  const t = params.tab;
  return typeof t === 'string' && tabs.some((x) => x.key === t) ? t : tabs[0].key;
}

/** Ligação a um separador: mantém todos os parâmetros do URL e troca só o `tab`. */
export function tabHref(path: string, params: SearchParams, tabs: readonly TabDef[], key: string): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (k !== 'tab' && typeof v === 'string' && v !== '') qs.set(k, v);
  }
  if (key !== tabs[0].key) qs.set('tab', key);
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

export function Tabs({ path, params, tabs, label = 'Separadores' }: { path: string; params: SearchParams; tabs: readonly TabDef[]; label?: string }) {
  const current = activeTab(params, tabs);
  return (
    <nav className="tabs" aria-label={label}>
      {tabs.map((t) => (
        <a key={t.key} href={tabHref(path, params, tabs, t.key)} aria-current={t.key === current ? 'page' : undefined}>
          {t.label}
          {t.hint && <span className="cnt">{t.hint}</span>}
        </a>
      ))}
    </nav>
  );
}
