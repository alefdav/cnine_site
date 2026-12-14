import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, randomBytes } from 'node:crypto';
import { decryptEbook, ebookKey } from '@/lib/ebook-crypto';

function encrypt(plain: Buffer, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

test('decifra o que foi cifrado no formato iv + tag + texto', () => {
  const key = randomBytes(32);
  const pdf = Buffer.from('%PDF-1.7 conteúdo de teste');
  assert.deepEqual(decryptEbook(new Uint8Array(encrypt(pdf, key)), key), pdf);
});

test('arquivo adulterado não decifra', () => {
  const key = randomBytes(32);
  const blob = encrypt(Buffer.from('%PDF-1.7'), key);
  blob[blob.length - 1] ^= 0xff;
  assert.throws(() => decryptEbook(new Uint8Array(blob), key));
});

test('chave vem de EBOOK_PDF_KEY, com EBOOK_PARAGUAI_PDF_KEY como nome antigo', () => {
  const k1 = randomBytes(32);
  const k2 = randomBytes(32);
  assert.deepEqual(ebookKey({ EBOOK_PDF_KEY: k1.toString('base64'), EBOOK_PARAGUAI_PDF_KEY: k2.toString('base64') }), k1);
  assert.deepEqual(ebookKey({ EBOOK_PARAGUAI_PDF_KEY: k2.toString('base64') }), k2);
});

test('chave ausente ou com tamanho errado é recusada', () => {
  assert.throws(() => ebookKey({}), /EBOOK_PDF_KEY ausente ou inválida/);
  assert.throws(() => ebookKey({ EBOOK_PDF_KEY: randomBytes(16).toString('base64') }), /EBOOK_PDF_KEY ausente ou inválida/);
});
