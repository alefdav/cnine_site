# cnine_site: da Vercel para Cloudflare Workers

**Data:** 2026-12-14
**Status:** aprovado em conversa, aguardando revisão do documento

## Objetivo

Tirar o cnine_site (Next.js 16.1.1, App Router) da Vercel e rodá-lo como Worker
na Cloudflare, sem mudar nada do que o visitante e o comprador veem: mesmas
páginas, mesmos endereços, mesmo Pix, mesmo download, mesmo webhook.

## Decisões

| Tema | Escolha | Por quê |
|---|---|---|
| Adaptador | `@opennextjs/cloudflare` (OpenNext) | Suporta toda a linha Next 16; maduro. vinext descartado: o próprio README pede cautela em produção, e o site recebe Pix. |
| Conta | "Pgalefdav@gmail.com's Account" (`ede61d3db4eb793db89e41260460a059`) | Já tem R2, Workers Paid e a zona `cnine.company` (D-019). |
| Plano | Workers Paid (já ativo) | Limite de 10 MiB por Worker e CPU de até 5 min: sem risco de estourar no build do Next ou ao decifrar PDF. |
| PDFs dos ebooks | bucket R2 privado `cnine-ebooks`, binding `EBOOKS` | Workers não têm disco. Bucket privado tira os PDFs de qualquer caminho público. |
| Imagens | `images.unoptimized: true` | As imagens já estão em webp no tamanho de uso; evita custo do Cloudflare Images. |
| Deploy | Workers Builds ligado ao GitHub `alefdav/cnine_site`, branch `main` | Mantém "push na main publica". |
| `c9company.com.br` | fora do escopo | O domínio não responde hoje (sem delegação no registro.br). |

## Arquitetura

```
visitante ──> cnine.company (zona na conta Pg)
               └─ Custom Domain ─> Worker "cnine-site"
                                    ├─ assets estáticos (.open-next/assets: public/, _next/static)
                                    ├─ páginas e rotas /api/* (Next via OpenNext)
                                    └─ binding EBOOKS ─> R2 "cnine-ebooks" (9 arquivos .pdf.enc)
```

- `wrangler.jsonc` na raiz:
  - `name: "cnine-site"`, `account_id` da conta Pg;
  - `main: ".open-next/worker.js"`;
  - `compatibility_date` recente e `compatibility_flags: ["nodejs_compat", "global_fetch_strictly_public"]`;
  - `assets: { directory: ".open-next/assets", binding: "ASSETS" }`;
  - `r2_buckets: [{ binding: "EBOOKS", bucket_name: "cnine-ebooks" }]`;
  - `observability.enabled: true`.
- `open-next.config.ts` com `defineCloudflareConfig()` padrão. O site não usa ISR nem `revalidate`; se o build do OpenNext pedir cache incremental, usar o R2 (`r2IncrementalCache`) num bucket próprio.
- `node:crypto` (webhook, Meta CAPI, decifragem) funciona com `nodejs_compat`. Nenhuma mudança nessas rotas.

## Mudanças no código

1. **`lib/ebook-file.ts`**: `readEbook` deixa de ler `private/` com `fs`. Passa a buscar o arquivo cifrado por uma função pequena:
   - em produção, `getCloudflareContext().env.EBOOKS.get(nome)`;
   - em `next dev`, lê `private/` do disco como hoje (o R2 local do miniflare começa vazio).
   - A decifragem (AES-256-GCM, `iv 12 + tag 16 + texto`) e a chave (`EBOOK_PDF_KEY` / `EBOOK_PARAGUAI_PDF_KEY`) não mudam.
   - Arquivo ausente no R2 vira o mesmo erro 500 de hoje ("Não deu para abrir o arquivo agora…"), com log.
2. **`next.config.ts`**:
   - sai `outputFileTracingIncludes`, que só servia à Vercel;
   - entra `images.unoptimized: true`;
   - entra `initOpenNextCloudflareForDev()`.
   - `redirects()` continua igual.
3. **URL do site:** o fallback `'https://c9company.com.br'` em `app/layout.tsx`, `app/robots.ts`, `app/sitemap.ts`, `lib/c9.ts` e `components/sos/sos-json-ld.tsx` vira `'https://cnine.company'`. Assim o build não depende de `NEXT_PUBLIC_SITE_URL`. Na Vercel essa variável já vale `https://cnine.company`, então o HTML gerado não muda.
4. **`package.json`**:
   - dependências novas: `@opennextjs/cloudflare` e `wrangler` (dev);
   - scripts `preview`, `deploy`, `upload` e `cf-typegen` do OpenNext.
   - Instalação só com confirmação do Alef.
5. **`.gitignore`**: `.open-next/` e `.wrangler/`.
6. **`public/_headers`**: cache longo para `/_next/static/*`.
7. `private/*.pdf.enc` continuam no repo: são a fonte para subir ao R2 e já estavam públicos (cifrados).

## Segredos e variáveis

| Nome | Tipo | Quem põe |
|---|---|---|
| `ABACATEPAY_API_KEY` | secret | Alef, `npx wrangler secret put` |
| `ABACATEPAY_WEBHOOK_SECRET` | secret | Alef |
| `META_CAPI_TOKEN` | secret | Alef |
| `EBOOK_PDF_KEY` | secret | Alef (mesmo valor do `.env.local`) |

Os valores nunca passam pelo Claude nem entram em arquivo do repo ou do vault.

## Virada (sem tempo fora do ar)

1. **Preparar**:
   - criar o bucket `cnine-ebooks` e subir os 9 `.pdf.enc` (`wrangler r2 object put`);
   - o Alef faz `wrangler login` na conta Pg e põe os 4 segredos.
2. **Publicar em teste**: `npm run deploy` publica em `cnine-site.<subdominio>.workers.dev`. Lá roda o checklist da seção Testes.
3. **Ligar o deploy automático**: Workers Builds no painel (o Alef autoriza o app da Cloudflare no GitHub).
   - Comando de build: `npx opennextjs-cloudflare build`.
   - Comando de deploy: `npx opennextjs-cloudflare deploy`.
4. **Trocar o domínio**:
   - na zona, apagar o `A @ 216.198.79.1` (Vercel) e o `CNAME www` (CDN da Hostinger);
   - adicionar os Custom Domains `cnine.company` e `www.cnine.company` ao Worker;
   - conferir HTTPS e as rotas em produção.
   - Os registros de e-mail e os subdomínios `adv`, `fire`, `agenda`, `ftp` e `call` não são tocados.
5. **Webhook da AbacatePay**: a URL não muda (`https://cnine.company/api/abacatepay-webhook`). Conferir no painel da AbacatePay que continua essa.
6. **Vercel**: o projeto fica intacto por 1 a 2 semanas como volta. Depois disso, desligar o Git e remover os domínios (com confirmação).

**Volta atrás:** remover os Custom Domains do Worker e recriar `A @ 216.198.79.1` (DNS only). Em poucos minutos o tráfego volta à Vercel, que segue publicada.

## Testes

- `npm test` (10+ testes de `lib/ebooks.ts`) continua passando; `tsc` e `next build` limpos.
- `npm run preview` (workerd local) sobe e serve a home, a série e uma rota de API.
- **Checklist no `workers.dev` e, depois, em produção:**
  - Páginas: home, 6 serviços, `/do-zero-ao-lancamento`, Paraguai, EUA, SOS, legais → 200.
  - Os 301 das páginas avulsas da série.
  - `sitemap.xml` e `robots.txt` com `https://cnine.company`.
  - Vídeo `/do-zero/vsl-do-zero-v1.mp4` → 206 com `Range`.
  - `POST /api/pix {"product":"dz-metodo"}` → 403.
  - `POST /api/pix` da série com bump → Pix de R$ 56,90 (fica pendente e expira).
  - **Download real:** um Pix **pago** já existente (Paraguai, da AbacatePay) → `/api/ebook/paraguai/download?pix=<id>` devolve o PDF, e o SHA-256 bate com o do PDF decifrado localmente.
  - Download com Pix inválido → 403.
  - Webhook com assinatura errada → recusado (não 500).
  - `/api/client-error` responde.
- Os logs do Worker (observability) ficam sem erro durante o checklist.

## Riscos

- **Tamanho do Worker:** o limite é 10 MiB comprimido no Paid. Medir no primeiro build. Se passar, revisar dependências antes de seguir.
- **Compatibilidade OpenNext × Next 16.1.1:** fixar a versão do adaptador que declara suporte e rodar o checklist completo antes da virada.
- **Workers Builds e `NEXT_PUBLIC_*`:** são embutidos no build. Com os fallbacks no código (item 3) nada depende de variável de build.
- **E-mail e subdomínios:** a virada só mexe nos registros `@` e `www`. Conferir MX, DKIM e os subdomínios depois.

## Fora do escopo

`c9company.com.br`, vinext, otimização de imagem, cache incremental do Next, proxy (nuvem laranja) nos subdomínios da Hostinger.
