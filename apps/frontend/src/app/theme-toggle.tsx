'use client';
// Seletor Escuro/Claro no rodapé da navegação. Guarda a escolha em localStorage; o script do layout
// aplica-a antes da pintura. O estado inicial lê o atributo já aplicado ao <html>.
import { useEffect, useState } from 'react';

type Theme = 'dark' | 'light';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  }, []);

  const choose = (t: Theme) => {
    setTheme(t);
    document.documentElement.setAttribute('data-theme', t);
    try {
      localStorage.setItem('theme', t);
    } catch {
      // Sem armazenamento (modo privado): a escolha vale só para esta sessão.
    }
  };

  return (
    <div className="theme" role="group" aria-label="Tema">
      <button type="button" className={theme === 'dark' ? 'on' : undefined} aria-pressed={theme === 'dark'} onClick={() => choose('dark')}>
        Escuro
      </button>
      <button type="button" className={theme === 'light' ? 'on' : undefined} aria-pressed={theme === 'light'} onClick={() => choose('light')}>
        Claro
      </button>
    </div>
  );
}
