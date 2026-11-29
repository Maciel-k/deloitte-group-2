// T11: navegação pelas 4 páginas e filtros no URL (AC13, AC19).
import { expect, test } from '@playwright/test';

const pages = [
  { link: 'Principal', path: '/' },
  { link: 'Ondas', path: '/ondas' },
  { link: 'Localizações', path: '/localizacoes' },
  { link: 'Tendência e qualidade', path: '/tendencia' },
];

// #33: os separadores são ligações com `tab` e preservam filtros e seleções; o ativo leva aria-current="page".
test('os separadores preservam os filtros e marcam o separador ativo', async ({ page }) => {
  await page.goto('/localizacoes?from=2023-03-01&abcClass=A&aisle=I');
  const tabs = page.getByRole('navigation', { name: 'Separadores' });
  await expect(tabs.getByRole('link', { name: /^Corredores e níveis/ })).toHaveAttribute('aria-current', 'page');
  await tabs.getByRole('link', { name: /^Referências/ }).click();
  const url = new URL(page.url());
  expect(url.searchParams.get('tab')).toBe('referencias');
  expect(url.searchParams.get('from')).toBe('2023-03-01');
  expect(url.searchParams.get('abcClass')).toBe('A');
  expect(url.searchParams.get('aisle')).toBe('I');
  await expect(tabs.getByRole('link', { name: /^Referências/ })).toHaveAttribute('aria-current', 'page');

  await page.goto('/tendencia?from=2023-03-01');
  await page.getByRole('navigation', { name: 'Separadores' }).getByRole('link', { name: /^Qualidade dos dados/ }).click();
  expect(new URL(page.url()).searchParams.get('tab')).toBe('qualidade');
  expect(new URL(page.url()).searchParams.get('from')).toBe('2023-03-01');
});

test('navega pelas 4 páginas e os filtros ficam no URL e são restaurados', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Produto (referência)').fill('P001');
  await page.getByLabel('De (data de criação do pedido)').fill('2024-01-01');
  // Controlo segmentado: rádios com o mesmo nome de campo (`abcClass`) que o antigo seletor.
  await page.getByRole('radiogroup', { name: 'Classe ABC (calculada, fixa)' }).getByRole('radio', { name: 'A', exact: true }).check();
  await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await expect(page).toHaveURL(/product=P001/);

  for (const p of pages) {
    // O nome acessível da ligação inclui a pergunta da página por baixo do nome (docs/design.md §14.6): começa pelo nome.
    await page.getByRole('navigation', { name: 'Páginas' }).getByRole('link', { name: new RegExp(`^${p.link}`) }).click();
    const url = new URL(page.url());
    expect(url.pathname).toBe(p.path);
    expect(url.searchParams.get('product')).toBe('P001');
    expect(url.searchParams.get('from')).toBe('2024-01-01');
    expect(url.searchParams.get('abcClass')).toBe('A');
    // A mesma barra de filtros em todas as páginas, com os valores restaurados.
    await expect(page.getByLabel('Produto (referência)')).toHaveValue('P001');

    await page.reload();
    expect(new URL(page.url()).pathname).toBe(p.path);
    await expect(page.getByLabel('Produto (referência)')).toHaveValue('P001');
    await expect(page.getByLabel('De (data de criação do pedido)')).toHaveValue('2024-01-01');
    await expect(page.getByRole('radio', { name: 'A', exact: true })).toBeChecked();
  }
});
