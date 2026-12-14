import { AbacatePayError, getPix } from '@/lib/abacatepay';
import { decryptEbook, ebookKey } from '@/lib/ebook-crypto';
import { loadEncryptedEbook } from '@/lib/ebook-source';
import { PIX_ID_PATTERN, resolvePurchase, type Ebook, type Purchase } from '@/lib/ebooks';

/* PDF pago decifrado. Cifra e chave em lib/ebook-crypto.ts; de onde vêm os bytes em lib/ebook-source.ts. */
export async function readEbook(ebook: Ebook): Promise<Buffer> {
  if (!ebook.encryptedFile) throw new Error(`${ebook.slug} não tem arquivo próprio (pacote)`);
  const key = ebookKey();
  return decryptEbook(await loadEncryptedEbook(ebook.encryptedFile), key);
}

/* `error`: a AbacatePay não respondeu; vale tentar de novo, não é compra inválida. */
export type PurchaseCheck = 'paid' | 'pending' | 'invalid' | 'error';

/*
  O id do Pix é a chave de acesso ao PDF: só libera Pix pago, no valor exato
  do que foi comprado (resolvePurchase em lib/ebooks.ts), e só os arquivos
  dessa compra: o próprio guia, os guias do pacote e o livro do order bump.
  Outro Pix da mesma conta, mesmo pago, não abre o arquivo.
*/
export async function inspectPurchase(
  ebook: Ebook,
  pixId: string | undefined | null,
): Promise<{ status: PurchaseCheck; purchase?: Purchase }> {
  if (!pixId || !PIX_ID_PATTERN.test(pixId)) return { status: 'invalid' };
  try {
    const pix = await getPix(pixId);
    const purchase = resolvePurchase(pix.metadata, pix.amount);
    const covers = purchase && (purchase.main.slug === ebook.slug || purchase.files.includes(ebook.slug));
    if (!covers) return { status: 'invalid' };
    return { status: pix.status === 'PAID' ? 'paid' : 'pending', purchase };
  } catch (err) {
    return { status: err instanceof AbacatePayError && err.status === 404 ? 'invalid' : 'error' };
  }
}

export async function checkPurchase(ebook: Ebook, pixId: string | undefined | null): Promise<PurchaseCheck> {
  return (await inspectPurchase(ebook, pixId)).status;
}
