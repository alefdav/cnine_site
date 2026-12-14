import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DZ_BOOKS, EBOOKS, canSell, resolvePurchase } from '@/lib/ebooks';

const S = EBOOKS['dz-serie'];
const B = EBOOKS['dz-prompts'];

test('série: 6 livros por R$ 47, Biblioteca fora das partes e como bump de R$ 9,90', () => {
  assert.equal(S.priceCents, 4700);
  assert.equal(S.priceLabel, 'R$ 47,00');
  assert.deepEqual(S.parts, ['dz-metodo', 'dz-lovable', 'dz-claude', 'dz-no-ar', 'dz-tendencias', 'dz-obsidian']);
  assert.equal(S.bump, 'dz-prompts');
  assert.equal(B.priceCents, 990);
  assert.equal(B.priceLabel, 'R$ 9,90');
});

test('páginas e capítulos da série batem com a soma dos 6 livros', () => {
  assert.equal(DZ_BOOKS.length, 6);
  assert.equal(S.pages, DZ_BOOKS.reduce((n, b) => n + b.pages, 0));
  assert.equal(S.chapters, DZ_BOOKS.reduce((n, b) => n + b.chapters, 0));
});

test('nenhum livro avulso oferece bump ou upgrade', () => {
  for (const b of [...DZ_BOOKS, B]) {
    assert.equal(b.bump, undefined, b.slug);
    assert.equal(b.upgrade, undefined, b.slug);
  }
});

test('Pix da série sozinha libera os 6 PDFs', () => {
  const p = resolvePurchase({ product: S.externalId }, 4700);
  assert.deepEqual(p?.files, S.parts);
  assert.equal(p?.bump, undefined);
});

test('Pix da série com bump libera os 6 PDFs e a Biblioteca', () => {
  const p = resolvePurchase({ product: S.externalId, bump: B.externalId }, 5690);
  assert.equal(p?.files.length, 7);
  assert.equal(p?.files.at(-1), 'dz-prompts');
  assert.equal(p?.bump?.slug, 'dz-prompts');
});

test('valor que não bate não libera nada', () => {
  assert.equal(resolvePurchase({ product: S.externalId }, 7499), undefined);
  assert.equal(resolvePurchase({ product: S.externalId, bump: B.externalId }, 4700), undefined);
  assert.equal(resolvePurchase({ product: S.externalId }, 5690), undefined);
});

test('bump que a série não oferece não libera nada', () => {
  assert.equal(resolvePurchase({ product: S.externalId, bump: EBOOKS['dz-metodo'].externalId }, 4700 + 2499), undefined);
});

test('livro avulso com bump antigo não libera nada', () => {
  assert.equal(resolvePurchase({ product: EBOOKS['dz-metodo'].externalId, bump: B.externalId }, 2499 + 1299), undefined);
});

test('canSell: rascunho só vende em desenvolvimento', () => {
  const draft = EBOOKS['dz-metodo'];
  assert.equal(canSell(draft, 'production'), false);
  assert.equal(canSell(draft, 'test'), false);
  assert.equal(canSell(draft, ''), false);
  assert.equal(canSell(draft, 'development'), true);
  assert.equal(canSell(EBOOKS.paraguai, 'production'), true);
});

test('a série está no ar e os livros avulsos seguem em rascunho', () => {
  assert.equal(canSell(S, 'production'), true);
  for (const b of [...DZ_BOOKS, B]) assert.equal(b.live, false, b.slug);
});
