import { GeistSans } from 'geist/font/sans';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata = { title: 'Operações do armazém' };

// Aplica a escolha guardada antes da primeira pintura, para o tema não piscar (docs/design.md §3).
const THEME_INIT = `try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Escuro por omissão; o script acima pode trocá-lo antes da hidratação, por isso o aviso é suprimido.
    <html lang="pt-PT" data-theme="dark" className={GeistSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
