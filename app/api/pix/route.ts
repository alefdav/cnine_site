import { AbacatePayError, createPix, type PixUtm } from '@/lib/abacatepay';
import { EBOOKS, canSell, ebookBySlug, PIX_EXPIRES_IN_SECONDS } from '@/lib/ebooks';

/*
  Cria o Pix de um guia (body.product = slug em lib/ebooks.ts; sem ele, o
  Paraguai, primeiro guia). O preço sai daqui, nunca do navegador. Order
  bump: body.bump soma o livro complementar do guia (a preço cheio) e
  body.upgrade troca o guia pela série (sem uso desde a série a R$ 47,
  mantido para Pix antigos); os dois só valem para o que o
  registro oferece àquele guia. Produto em rascunho (live: false) recebe 403,
  exceto no next dev. Sem
  objeto `customer` (a API exige nome, e-mail, CPF e celular juntos): o e-mail
  opcional vai no metadata, só para o suporte achar a compra.
*/

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const UTM_KEYS = ['source', 'medium', 'campaign', 'content', 'term'] as const;

/*
  Sinais para a API de Conversões do Meta casar a venda com o clique no
  anúncio (cookies do pixel, IP e navegador). Ficam no metadata do Pix e o
  webhook os usa quando o pagamento cai. Nada disso vai para o navegador.
*/
function metaSignals(request: Request): Record<string, string> {
  const cookies = Object.fromEntries(
    (request.headers.get('cookie') ?? '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter(([k, v]) => k && v)
      .map(([k, ...v]) => [k, v.join('=')]),
  );
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const ua = request.headers.get('user-agent') ?? '';
  const signals: Record<string, string> = {};
  if (cookies._fbp) signals.fbp = cookies._fbp.slice(0, 120);
  if (cookies._fbc) signals.fbc = cookies._fbc.slice(0, 300);
  if (ip) signals.ip = ip.slice(0, 64);
  if (ua) signals.ua = ua.slice(0, 300);
  return signals;
}

function readUtm(raw: unknown): PixUtm {
  const utm: PixUtm = {};
  if (!raw || typeof raw !== 'object') return utm;
  for (const key of UTM_KEYS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.trim()) utm[key] = value.trim().slice(0, 100);
  }
  return utm;
}

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {}

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email && !EMAIL.test(email)) {
    return Response.json({ error: 'Confira o e-mail ou deixe o campo em branco.' }, { status: 400 });
  }

  const chosen = body.product === undefined ? EBOOKS.paraguai : ebookBySlug(body.product);
  if (!chosen) return Response.json({ error: 'Guia não encontrado.' }, { status: 400 });

  // Upgrade: o Pix passa a ser da série (que não tem bump). Senão, o bump opcional do guia.
  const ebook = body.upgrade === true && chosen.upgrade ? EBOOKS[chosen.upgrade] : chosen;
  const bump = ebook === chosen && body.bump === true && chosen.bump ? EBOOKS[chosen.bump] : undefined;
  // O bump não passa por canSell de propósito: dz-prompts só se vende como bump e fica live: false.
  const amount = ebook.priceCents + (bump?.priceCents ?? 0);

  // Rascunho não vende (a página fica acessível pelo link, mas sem checkout).
  if (!canSell(ebook)) {
    return Response.json({ error: 'Este guia ainda não está à venda.' }, { status: 403 });
  }

  try {
    const pix = await createPix({
      amount,
      description: bump ? `${ebook.shortName} + ${bump.shortName}` : ebook.shortName,
      expiresIn: PIX_EXPIRES_IN_SECONDS,
      metadata: {
        product: ebook.externalId,
        ...(bump && { bump: bump.externalId }),
        ...(ebook !== chosen && { from: chosen.externalId }),
        ...(email && { email }),
        ...metaSignals(request),
      },
      utm: readUtm(body.utm),
    });
    return Response.json(
      {
        id: pix.id,
        brCode: pix.brCode,
        brCodeBase64: pix.brCodeBase64,
        expiresAt: pix.expiresAt,
        amount,
        thankYouPath: ebook.thankYouPath,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error('[pix] create', err instanceof Error ? err.message : err);
    const status = err instanceof AbacatePayError && err.status === 503 ? 503 : 502;
    return Response.json({ error: 'Não deu para gerar o Pix agora. Tente de novo em instantes.' }, { status });
  }
}
