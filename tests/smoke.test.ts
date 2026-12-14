import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBRL } from '@/lib/ebooks';

test('o hook resolve @/ e formata em reais', () => {
  assert.equal(formatBRL(4700), 'R$ 47,00');
});
