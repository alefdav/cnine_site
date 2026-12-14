import { createDecipheriv } from 'node:crypto';

/*
  O repo é público, então o PDF pago fica cifrado (AES-256-GCM, gerado por
  scripts/encrypt-ebook.mjs). Formato: iv (12) + tag (16) + texto cifrado.
  Todos os guias usam a mesma chave: EBOOK_PDF_KEY, ou EBOOK_PARAGUAI_PDF_KEY, o nome antigo.
*/
type KeyEnv = Record<string, string | undefined>;

export function ebookKey(env: KeyEnv = process.env): Buffer {
  const key = Buffer.from(env.EBOOK_PDF_KEY ?? env.EBOOK_PARAGUAI_PDF_KEY ?? '', 'base64');
  if (key.length !== 32) throw new Error('EBOOK_PDF_KEY ausente ou inválida');
  return key;
}

export function decryptEbook(blob: Uint8Array, key: Buffer): Buffer {
  const data = Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength);
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
}
