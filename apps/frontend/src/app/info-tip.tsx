// InfoTip (docs/design.md §5, §10, §14): botão ⓘ com um popover no hover e no foco de teclado.
// Sem JavaScript no cliente: o popover abre por CSS (`:hover` e `:focus-within`, ver `.infotip` em globals.css).
// O conteúdo está sempre no DOM e ligado ao botão por `aria-describedby`, por isso é lido por leitores de ecrã.
// Recebe a regra em uso, o contexto e a limitação (da API); `children` serve para texto próprio.
import type { ReactNode } from 'react';
import { useId } from 'react';

/** Ícone "ⓘ" (traço, sem decoração). */
export function InfoGlyph() {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function InfoTip({
  label,
  rule,
  context,
  limitation,
  children,
  align = 'start',
}: {
  /** Sobre o que é o popover: entra no `aria-label` do botão ("Contexto e limitações: <label>"). */
  label: string;
  /** Regra em uso (por exemplo "Linhas do produto"). */
  rule?: string;
  context?: string;
  limitation?: string;
  children?: ReactNode;
  /** `end` abre o popover para a esquerda do botão (células junto ao limite direito). */
  align?: 'start' | 'end';
}) {
  const id = useId();
  return (
    <span className={align === 'end' ? 'infotip end' : 'infotip'}>
      <button type="button" className="ibtn" aria-label={`Contexto e limitações: ${label}`} aria-describedby={id}>
        <InfoGlyph />
      </button>
      <span role="tooltip" id={id} className="pop">
        {/* Só `span`: o InfoTip também vai dentro de títulos e parágrafos, onde `p` seria HTML inválido. */}
        {rule && (
          <span className="pl">
            <b>Regra em uso:</b> {rule}
          </span>
        )}
        {context && (
          <span className="pl">
            <b>Contexto:</b> {context}
          </span>
        )}
        {limitation && (
          <span className="pl">
            <b>Limitação:</b> {limitation}
          </span>
        )}
        {children}
      </span>
    </span>
  );
}
