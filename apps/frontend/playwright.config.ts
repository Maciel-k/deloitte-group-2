import { defineConfig } from '@playwright/test';

// Único teste de browser automatizado (T11). Arranca só o frontend: as páginas mostram a estrutura
// mesmo sem a API, e o teste só verifica navegação e filtros no URL.
export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://localhost:3100' },
  webServer: {
    command: 'npx next dev -p 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
