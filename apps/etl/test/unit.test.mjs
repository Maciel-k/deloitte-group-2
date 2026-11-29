import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/csv.mjs';
import { isClassifiedSize, isValidDate, validateRow } from '../src/validate.mjs';

test('parser: BOM, CRLF e padding preservado, n.º da linha com cabeçalho = 1', () => {
  const r = parseCsv('﻿a;b\r\nC1   ;2\r\n', ';');
  assert.deepEqual(r.map((x) => [x.lineNo, x.cells]), [[1, ['a', 'b']], [2, ['C1   ', '2']]]);
});

test('parser: CR isolado como fim de linha e ; dentro de aspas', () => {
  const r = parseCsv('a;b\r"X;1";2\r', ';');
  assert.equal(r.length, 2);
  assert.deepEqual(r[1].cells, ['X;1', '2']);
});

test('parser: separador vírgula com célula entre aspas e raw original', () => {
  const r = parseCsv('a,b\nL-01,"1, 2, 3"\n', ',');
  assert.deepEqual(r[1].cells, ['L-01', '1, 2, 3']);
  assert.equal(r[1].raw, 'L-01,"1, 2, 3"');
});

test('parser: linha vazia no meio é registo; no fim ignora-se', () => {
  const r = parseCsv('a;b\n1;2\n\n3;4\n\n', ';');
  assert.deepEqual(r.map((x) => [x.lineNo, x.cells.length]), [[1, 2], [2, 2], [3, 1], [4, 2]]);
});

test('parser: n.º da linha física com quebra de linha dentro de aspas', () => {
  const r = parseCsv('a;b\n"x\ny";1\n3;4\n', ';');
  assert.deepEqual(r.map((x) => x.lineNo), [1, 2, 4]);
});

test('tamanhos: regra do ADR 0006', () => {
  for (const ok of ['', '9', '16', '35', '105', '125', '215', '305', '3.5', '10.0', '260.0', '215.0', '305.0']) assert.ok(isClassifiedSize(ok), ok);
  for (const bad of ['0', '17', '40', '130', '310', 'abc', '9,5', '310.0', '21.5']) assert.ok(!isClassifiedSize(bad), bad);
});

test('datas: dd/mm/aaaa hh:mm reais', () => {
  assert.ok(isValidDate('19/10/2023 07:18'));
  assert.ok(!isValidDate('31/02/2023 07:18'));
  assert.ok(!isValidDate('2023-10-19'));
});

test('encomenda: motivos de rejeição', () => {
  const base = { orderNumber: '1', orderToCollect: '1', quantity: '1', waveNumber: '1', creationDate: '19/10/2023 07:18', size: '9' };
  assert.equal(validateRow('customer_order', base), null);
  assert.match(validateRow('customer_order', { ...base, quantity: '1.5' }), /não inteiro/);
  assert.match(validateRow('customer_order', { ...base, creationDate: '32/13/2023 00:00' }), /data/);
  assert.match(validateRow('customer_order', { ...base, size: '999' }), /tamanho/);
});
