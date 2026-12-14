import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseByteRange } from '@/lib/byte-range';

test('sem cabeçalho Range: arquivo inteiro', () => {
  assert.equal(parseByteRange(null, 1000), null);
});

test('bytes=0-99 devolve os 100 primeiros', () => {
  assert.deepEqual(parseByteRange('bytes=0-99', 1000), { start: 0, end: 99 });
});

test('fim aberto vai até o último byte', () => {
  assert.deepEqual(parseByteRange('bytes=500-', 1000), { start: 500, end: 999 });
});

test('fim além do tamanho é cortado no último byte', () => {
  assert.deepEqual(parseByteRange('bytes=900-5000', 1000), { start: 900, end: 999 });
});

test('sufixo: os últimos N bytes', () => {
  assert.deepEqual(parseByteRange('bytes=-100', 1000), { start: 900, end: 999 });
  assert.deepEqual(parseByteRange('bytes=-5000', 1000), { start: 0, end: 999 });
});

test('início além do fim ou faixa invertida é inválido (416)', () => {
  assert.equal(parseByteRange('bytes=1000-', 1000), 'unsatisfiable');
  assert.equal(parseByteRange('bytes=50-10', 1000), 'unsatisfiable');
  assert.equal(parseByteRange('bytes=-0', 1000), 'unsatisfiable');
});

test('formato que não entendemos (várias faixas, outra unidade, lixo): ignora e manda o arquivo inteiro', () => {
  assert.equal(parseByteRange('bytes=0-10,20-30', 1000), null);
  assert.equal(parseByteRange('items=0-10', 1000), null);
  assert.equal(parseByteRange('bytes=abc', 1000), null);
});
