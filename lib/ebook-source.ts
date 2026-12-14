import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getCloudflareContext } from '@opennextjs/cloudflare';

/*
  Bytes cifrados de um guia. No Worker vêm do R2 (binding EBOOKS, bucket cnine-ebooks).
  Fora dele (next dev, Vercel) ou se o objeto faltar no R2, vêm de private/ no disco.
*/
export async function loadEncryptedEbook(file: string): Promise<Uint8Array> {
  const bucket = await ebooksBucket();
  if (bucket) {
    const object = await bucket.get(file);
    if (object) return new Uint8Array(await object.arrayBuffer());
    console.warn(`[ebook-source] ${file} não está no R2, tentando o disco`);
  }
  return readFile(path.join(process.cwd(), 'private', file));
}

async function ebooksBucket(): Promise<R2Bucket | undefined> {
  try {
    return (await getCloudflareContext({ async: true })).env.EBOOKS;
  } catch {
    return undefined; // fora da Cloudflare não há contexto
  }
}
