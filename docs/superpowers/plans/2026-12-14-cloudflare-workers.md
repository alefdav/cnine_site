# cnine_site na Cloudflare Workers — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rodar o cnine_site (Next.js) como Worker `cnine-site` na conta Cloudflare "Pgalefdav@gmail.com's Account", com os PDFs cifrados num R2 privado, e trocar `cnine.company` da Vercel para o Worker sem tempo fora do ar.

**Architecture:** O adaptador OpenNext (`@opennextjs/cloudflare`) compila o build do Next para um Worker com assets estáticos. O cache incremental usa os próprios assets, porque o site não tem ISR nem `revalidate`. Os PDFs saem do disco e vão para o bucket R2 `cnine-ebooks`, binding `EBOOKS`. A leitura tenta o R2 primeiro e cai para `private/` no disco quando não está num Worker: assim a mesma base de código funciona em `next dev` e na Vercel, caso precise voltar para ela.

**Tech Stack:** Next 16.5.1, React 19, `@opennextjs/cloudflare` 1.21.0, wrangler 4.173.1, testes com `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-14-cloudflare-workers-design.md`

**Branch:** `feat/cloudflare-workers`. Já tem o commit da spec e, fora do commit, `package.json` e `package-lock.json` com Next 16.5.1, `@opennextjs/cloudflare` 1.21.0 e `wrangler` 4.173.1.

## Regras que valem para todas as tarefas

- O repo é público. Nunca commitar PDF em claro, `.env*`, `.dev.vars` ou valor de segredo.
- A chave dos PDFs só é usada via `--env-file=.env.local` ou pelo `wrangler`. Nunca imprimir o valor.
- Push na `main` publica em produção. Commit sim, push só quando a tarefa mandar.
- O `wrangler` deste computador já está logado em `pgalefdav@gmail.com`, conta `ede61d3db4eb793db89e41260460a059`.
- Comandos de shell usam Git Bash. A raiz é `D:/workspace/ALEF/cnine_site`.

## Arquivos

| Arquivo | Papel |
|---|---|
| `lib/ebook-crypto.ts` (novo) | Só criptografia: chave a partir do env e decifragem AES-256-GCM. Sem I/O. |
| `lib/ebook-source.ts` (novo) | Só I/O: devolve os bytes cifrados, do R2 num Worker ou de `private/` fora dele. |
| `lib/ebook-file.ts` | `readEbook` passa a compor os dois acima. `inspectPurchase` e `checkPurchase` não mudam. |
| `tests/ebook-crypto.test.ts` (novo) | Testes de ida e volta, adulteração e chave inválida. |
| `wrangler.jsonc` (novo) | Worker, assets, binding R2, observability. |
| `open-next.config.ts` (novo) | Cache incremental nos assets estáticos. |
| `cloudflare-env.d.ts` (gerado) | Tipo `CloudflareEnv` com `EBOOKS`, gerado por `wrangler types`. |
| `next.config.ts` | `images.unoptimized` e `initOpenNextCloudflareForDev()`. |
| `public/_headers` (novo) | Cache longo de `/_next/static/*`. |
| `app/layout.tsx`, `app/robots.ts`, `app/sitemap.ts`, `lib/c9.ts`, `components/sos/sos-json-ld.tsx` | Fallback do `SITE_URL` vira `https://cnine.company`. |
| `package.json`, `.gitignore`, `tsconfig.json` | Scripts do OpenNext; ignorar `.open-next/`, `.wrangler/`, `.dev.vars*`. |

Diferença em relação à spec, decidida no plano:
- **`outputFileTracingIncludes` fica.** Ele mantém o fallback de disco funcionando se o domínio voltar para a Vercel. No Worker não tem efeito.
- **O segredo da chave mantém o nome `EBOOK_PARAGUAI_PDF_KEY`.** É o nome que está no `.env.local`, e o código aceita os dois nomes.

---

### Task 1: Next 16.5.1 e dependências do OpenNext

**Files:**
- Modify: `package.json`, `package-lock.json` (já alterados no working tree)

O `@opennextjs/cloudflare` 1.21.0 exige `next >=16.4.5` na peer dependency. Por isso o Next sobe de 16.1.1 para 16.5.1, sem trocar a versão principal.

- [ ] **Step 1: Conferir versões instaladas**

Run: `node -e "for (const p of ['next','eslint-config-next','@opennextjs/cloudflare','wrangler']) console.log(p, require('./node_modules/'+p+'/package.json').version)"`

Expected:

```
next 16.5.1
eslint-config-next 16.5.1
@opennextjs/cloudflare 1.21.0
wrangler 4.173.1
```

- [ ] **Step 2: Testes, tipos, lint e build**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`

Expected:
- `# pass 11`, `# fail 0`;
- `tsc` sem saída;
- lint sem erro;
- `next build` termina com a tabela de rotas, e `/do-zero-ao-lancamento` aparece como estática.

Se o build quebrar por mudança do Next 16.5, corrigir o ponto que quebrou e anotar no commit.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: Next 16.5.1 e dependências do OpenNext para Cloudflare"
```

---

### Task 2: URL padrão do site vira cnine.company

**Files:**
- Modify: `app/layout.tsx:17`, `app/robots.ts:4`, `app/sitemap.ts:6`, `lib/c9.ts:31`, `components/sos/sos-json-ld.tsx:3`

`lib/content.ts` tem `contato@c9company.com.br`. É e-mail, e não muda.

- [ ] **Step 1: Trocar o fallback nos 5 arquivos**

```bash
sed -i "s#|| \"https://c9company.com.br\"#|| \"https://cnine.company\"#; s#|| 'https://c9company.com.br'#|| 'https://cnine.company'#" app/layout.tsx app/robots.ts app/sitemap.ts lib/c9.ts components/sos/sos-json-ld.tsx
```

- [ ] **Step 2: Conferir**

Run: `grep -rn "https://c9company.com.br" app lib components`
Expected: nenhuma saída.

Run: `grep -rn "|| ['\"]https://cnine.company['\"]" app lib components | wc -l`
Expected: `5`

- [ ] **Step 3: Build sem a variável gera URLs certas**

Run: `env -u NEXT_PUBLIC_SITE_URL npm run build >/dev/null && grep -o "https://[a-z0-9.]*/do-zero-ao-lancamento" .next/server/app/sitemap.xml.body | head -1`
Expected: `https://cnine.company/do-zero-ao-lancamento`

Se o arquivo `.next/server/app/sitemap.xml.body` não existir, procure com `grep -rl "do-zero-ao-lancamento" .next/server/app | grep -i sitemap` e use o arquivo encontrado.

- [ ] **Step 4: Commit**

```bash
git add app/layout.tsx app/robots.ts app/sitemap.ts lib/c9.ts components/sos/sos-json-ld.tsx
git commit -m "fix: URL padrão do site é https://cnine.company"
```

---

### Task 3: Separar a decifragem do PDF (TDD)

**Files:**
- Create: `lib/ebook-crypto.ts`
- Create: `tests/ebook-crypto.test.ts`

Formato do arquivo cifrado: iv (12 bytes) + tag (16 bytes) + texto cifrado, em AES-256-GCM. A chave fica em base64, em `EBOOK_PDF_KEY` ou `EBOOK_PARAGUAI_PDF_KEY`.

- [ ] **Step 1: Escrever o teste que falha**

`tests/ebook-crypto.test.ts`:

```ts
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL. A mensagem é parecida com `Cannot find module` ou `ERR_MODULE_NOT_FOUND`, por causa de `lib/ebook-crypto`.

- [ ] **Step 3: Implementar**

`lib/ebook-crypto.ts`:

```ts
import { createDecipheriv } from 'node:crypto';

/*
  O repo é público, então o PDF pago fica cifrado (AES-256-GCM, gerado por
  scripts/encrypt-ebook.mjs). Formato: iv (12) + tag (16) + texto cifrado.
  Todos os guias usam a mesma chave: EBOOK_PDF_KEY, ou EBOOK_PARAGUAI_PDF_KEY, o nome antigo.
*/
type KeyEnv = { EBOOK_PDF_KEY?: string; EBOOK_PARAGUAI_PDF_KEY?: string };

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
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: `# pass 15`, `# fail 0`

- [ ] **Step 5: Commit**

```bash
git add lib/ebook-crypto.ts tests/ebook-crypto.test.ts
git commit -m "refactor: decifragem do PDF isolada em lib/ebook-crypto.ts, com testes"
```

---

### Task 4: Configuração do OpenNext e do Worker

**Files:**
- Create: `wrangler.jsonc`, `open-next.config.ts`, `public/_headers`, `cloudflare-env.d.ts` (gerado)
- Modify: `next.config.ts`, `package.json` (scripts), `.gitignore`, `tsconfig.json`

- [ ] **Step 1: `wrangler.jsonc`**

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "cnine-site",
  "account_id": "ede61d3db4eb793db89e41260460a059",
  "main": ".open-next/worker.js",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public"],
  "assets": {
    "directory": ".open-next/assets",
    "binding": "ASSETS"
  },
  "r2_buckets": [
    // PDFs cifrados dos guias (private/*.pdf.enc). Bucket privado, sem domínio público.
    { "binding": "EBOOKS", "bucket_name": "cnine-ebooks" }
  ],
  "observability": { "enabled": true }
}
```

Se o `wrangler` recusar a `compatibility_date` por estar no futuro, usar a data que ele sugerir.

- [ ] **Step 2: `open-next.config.ts`**

```ts
import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import staticAssetsIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache';

// O site não usa ISR nem revalidate: as páginas pré-renderizadas saem dos próprios assets do Worker.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
```

- [ ] **Step 3: `next.config.ts`**

Acrescentar o import no topo:

```ts
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
```

Dentro de `images`, antes de `remotePatterns`, acrescentar:

```ts
    // As imagens já vão em webp no tamanho de uso; sem otimização sob demanda no Worker.
    unoptimized: true,
```

Substituir o comentário acima de `outputFileTracingIncludes` por este:

```ts
  // Fallback de disco dos PDFs (next dev e Vercel). No Worker eles vêm do R2 (lib/ebook-source.ts).
```

Depois de `export default nextConfig;`, acrescentar:

```ts

// Em `next dev`, expõe os bindings do wrangler.jsonc (EBOOKS) via getCloudflareContext().
initOpenNextCloudflareForDev();
```

- [ ] **Step 4: Scripts no `package.json`**

Acrescentar dentro de `"scripts"`, depois de `"start"`:

```json
    "preview": "opennextjs-cloudflare build && opennextjs-cloudflare preview",
    "deploy": "opennextjs-cloudflare build && opennextjs-cloudflare deploy",
    "upload": "opennextjs-cloudflare build && opennextjs-cloudflare upload",
    "cf-typegen": "wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts",
```

- [ ] **Step 5: `.gitignore` e `tsconfig.json`**

Acrescentar ao fim do `.gitignore`:

```
# cloudflare / opennext
/.open-next/
/.wrangler/
.dev.vars*
```

No `tsconfig.json`, em `"exclude"`, acrescentar `".open-next"` ao lado de `"node_modules"`.

- [ ] **Step 6: `public/_headers`**

```
/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
```

- [ ] **Step 7: Gerar os tipos**

Run: `WRANGLER_HIDE_BANNER=true npm run cf-typegen`
Expected: cria `cloudflare-env.d.ts` com `interface CloudflareEnv`.

Run: `grep -n "EBOOKS: R2Bucket" cloudflare-env.d.ts`
Expected: uma linha.

- [ ] **Step 8: Conferir**

Run: `npx tsc --noEmit && npm test`
Expected: `tsc` sem saída; `# pass 15`.

- [ ] **Step 9: Commit**

```bash
git add wrangler.jsonc open-next.config.ts next.config.ts package.json public/_headers .gitignore tsconfig.json cloudflare-env.d.ts
git commit -m "feat: configuração do OpenNext para Cloudflare Workers (Worker cnine-site, R2 EBOOKS)"
```

---

### Task 5: PDFs lidos do R2 no Worker

**Files:**
- Create: `lib/ebook-source.ts`
- Modify: `lib/ebook-file.ts:1-23`

- [ ] **Step 1: `lib/ebook-source.ts`**

```ts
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
```

- [ ] **Step 2: `lib/ebook-file.ts` usa os dois módulos**

Substituir as linhas 1 a 23, isto é, os imports, o comentário e a função `readEbook` inteira, por:

```ts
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
```

A chave é lida antes do arquivo. Assim, chave ausente falha com a mesma mensagem de antes, sem ir ao R2.

- [ ] **Step 3: Conferir tipos e testes**

Run: `npx tsc --noEmit && npm test && npm run lint`
Expected: sem erro; `# pass 15`.

- [ ] **Step 4: O download ainda funciona em `next dev` (fallback de disco)**

Decifrar o PDF do Paraguai pelo módulo, fora de um Worker, sem passar pela AbacatePay:


```bash
node --env-file=.env.local --import ./tests/register.mjs -e "
const { readEbook } = await import('@/lib/ebook-file');
const { EBOOKS } = await import('@/lib/ebooks');
const pdf = await readEbook(EBOOKS.paraguai);
console.log(pdf.subarray(0,5).toString(), pdf.length > 100000);
"
```

Expected: `%PDF- true`

Fora de um Worker o `getCloudflareContext` falha e o fallback de disco entra: é isso que este passo exercita. O caminho do R2 é testado nas Tasks 6 e 7.

Se `node -e` não aceitar `await` no topo, salvar o mesmo código em `$TEMP/check-ebook.mts` e rodar com `node --env-file=.env.local --import ./tests/register.mjs "$TEMP/check-ebook.mts"`.

- [ ] **Step 5: Commit**

```bash
git add lib/ebook-source.ts lib/ebook-file.ts
git commit -m "feat: PDFs dos guias lidos do R2 no Worker, com fallback para private/"
```

---

### Task 6: Build do Worker e prévia local com R2 local

**Files:** nenhum novo. Gera só `.open-next/` e `.wrangler/`, ambos ignorados.

- [ ] **Step 1: Build do OpenNext**

Run: `npx opennextjs-cloudflare build 2>&1 | tail -20`
Expected:
- termina sem erro;
- existem `.open-next/worker.js` e `.open-next/assets/_next/static/`.

- [ ] **Step 2: Tamanho do Worker**

Run: `WRANGLER_HIDE_BANNER=true npx wrangler deploy --dry-run --outdir "$TEMP/cnine-dry" 2>&1 | grep -iE "total upload|gzip"`
Expected: o `gzip` abaixo de `10240 KiB` (limite do plano Paid). Anotar o valor no relatório.

- [ ] **Step 3: Semear o R2 local com os 9 arquivos**

```bash
for f in private/*.pdf.enc; do
  WRANGLER_HIDE_BANNER=true npx wrangler r2 object put "cnine-ebooks/$(basename "$f")" --file "$f" --local >/dev/null && echo "ok $(basename "$f")"
done
```

Expected: 9 linhas `ok ...`.

- [ ] **Step 4: Segredos locais da prévia**

O `wrangler dev` lê `.dev.vars`, que está no `.gitignore` desde a Task 4. Criar o arquivo copiando só a chave do PDF, sem imprimir o valor:

```bash
grep -E '^EBOOK_PARAGUAI_PDF_KEY=' .env.local > .dev.vars && echo "linhas: $(wc -l < .dev.vars)"
```

Expected: `linhas: 1`

- [ ] **Step 5: Subir a prévia (workerd)**

```bash
npx opennextjs-cloudflare preview --port 8788 > "$TEMP/cnine-preview.log" 2>&1 &
```

Esperar aparecer `Ready on http://localhost:8788` (ou `127.0.0.1:8788`) no log.

- [ ] **Step 6: Conferir rotas na prévia**

```bash
B=http://localhost:8788
for p in / /do-zero-ao-lancamento /ebook-paraguai /sitemap.xml /robots.txt; do echo "$(curl -s -o /dev/null -w '%{http_code}' $B$p) $p"; done
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' $B/do-zero-ao-lancamento/o-metodo
curl -s -o /dev/null -w '%{http_code}\n' -H 'Range: bytes=0-99' $B/do-zero/vsl-do-zero-v1.mp4
curl -s -o /dev/null -w '%{http_code}\n' "$B/api/ebook/paraguai/download?pix=invalido"
curl -s $B/sitemap.xml | grep -o 'https://cnine.company/do-zero-ao-lancamento' | head -1
```

Expected:
- `200` nas 5 rotas;
- `308` ou `301` para `/do-zero-ao-lancamento`;
- `206` no vídeo;
- `403` no download com Pix inválido;
- a URL do sitemap.

Se a página do Paraguai tiver outro caminho, conferir em `app/` com `ls app | grep -i paraguai`.

- [ ] **Step 7: Leitura do R2 dentro do workerd**

O download real exige um Pix pago. Para testar só o R2 e a decifragem dentro do workerd, usar a API de prévia do próprio wrangler:

```bash
WRANGLER_HIDE_BANNER=true npx wrangler r2 object get cnine-ebooks/ebook-paraguai.pdf.enc --local --file "$TEMP/r2-check.enc" >/dev/null && cmp "$TEMP/r2-check.enc" private/ebook-paraguai.pdf.enc && echo "R2 local íntegro"
```

Expected: `R2 local íntegro`

O caminho completo (Worker → R2 → decifragem → resposta) é validado na Task 7, Step 8, com um Pix pago de verdade.

- [ ] **Step 8: Parar a prévia**

Parar só o processo da prévia que este passo iniciou. Apagar `$TEMP/r2-check.enc`. Não há commit nesta tarefa.

---

### Task 6b: Vídeos com suporte a Range no Worker

Motivo: os static assets do Workers respondem `200` com o arquivo inteiro a pedidos com `Range`. Não há `206`, `Content-Range` nem `Accept-Ranges` (documentação Cloudflare, "Static assets → Billing and limitations → Range requests"). O Safari exige range para tocar vídeo. A saída documentada é:
1. mandar os caminhos de vídeo primeiro ao Worker (`assets.run_worker_first`);
2. buscar o arquivo com `env.ASSETS.fetch()`;
3. devolver `206` com os bytes pedidos.

O OpenNext permite um worker próprio que embrulha o `.open-next/worker.js` gerado.

Hoje só existe 1 vídeo: `public/do-zero/vsl-do-zero-v1.mp4` (6,8 MB). A página o referencia em `lib/do-zero.ts:650`. A regra cobre qualquer `.mp4` em `public/`.

**Files:**
- Create: `lib/byte-range.ts` (função pura: interpreta o cabeçalho Range)
- Create: `tests/byte-range.test.ts`
- Create: `custom-worker.ts` (raiz do repo: embrulha o worker do OpenNext)
- Modify: `wrangler.jsonc` (`main` e `assets.run_worker_first`)
- Modify: `docs/superpowers/plans/2026-12-14-cloudflare-workers.md` (inserir esta tarefa depois da Task 6)

- [ ] **Step 1: Teste que falha — `tests/byte-range.test.ts`**

```ts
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL. O módulo `lib/byte-range` não existe.

- [ ] **Step 3: Implementar `lib/byte-range.ts`**

```ts
/*
  Interpreta um cabeçalho Range de uma faixa só (RFC 9110 §14.1.2).
  null: sem Range ou formato não suportado, devolve o arquivo inteiro (200).
  'unsatisfiable': faixa fora do arquivo (416).
*/
export type ByteRange = { start: number; end: number };

export function parseByteRange(header: string | null, size: number): ByteRange | 'unsatisfiable' | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;

  if (m[1] === '') {
    const suffix = Number(m[2]);
    if (suffix === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || start > end) return 'unsatisfiable';
  return { start, end };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: `# pass 22`, `# fail 0`.

- [ ] **Step 5: `custom-worker.ts` (raiz)**

```ts
// @ts-ignore `.open-next/worker.js` é gerado no build do OpenNext
import { default as handler } from './.open-next/worker.js';
import { parseByteRange } from './lib/byte-range';

/*
  Os static assets do Workers ignoram Range (sempre 200 com o arquivo inteiro), e o Safari
  precisa de 206 para tocar vídeo. Os .mp4 vêm primeiro para cá (assets.run_worker_first
  em wrangler.jsonc); o resto segue para o Next via OpenNext.
*/
export default {
  async fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.endsWith('.mp4') && (request.method === 'GET' || request.method === 'HEAD')) {
      return serveVideo(request, env);
    }
    return handler.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<CloudflareEnv>;

async function serveVideo(request: Request, env: CloudflareEnv): Promise<Response> {
  const asset = await env.ASSETS.fetch(new Request(request.url, { method: 'GET' }));
  if (!asset.ok) return asset;

  const body = await asset.arrayBuffer();
  const size = body.byteLength;
  const headers = new Headers(asset.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.delete('Content-Length');

  const range = parseByteRange(request.headers.get('Range'), size);
  if (range === 'unsatisfiable') {
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  if (range === null) {
    headers.set('Content-Length', String(size));
    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
  }

  headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
  headers.set('Content-Length', String(range.end - range.start + 1));
  const part = request.method === 'HEAD' ? null : body.slice(range.start, range.end + 1);
  return new Response(part, { status: 206, headers });
}
```

Se o build do OpenNext exportar outros símbolos que o `wrangler.jsonc` usa (Durable Objects como `DOQueueHandler` ou `DOShardedTagCache`), reexportar também. Este projeto não usa nenhum. Conferir com `grep -n "^export" .open-next/worker.js` depois do build.

- [ ] **Step 6: `wrangler.jsonc`**

- `"main": ".open-next/worker.js"` vira `"main": "custom-worker.ts"`.
- Em `"assets"`, acrescentar `"run_worker_first": ["/*.mp4", "/**/*.mp4"]`.

Se o wrangler recusar esse padrão, checar a sintaxe aceita na documentação de `run_worker_first`: o padrão é glob, e `**` pode não ser suportado. Nesse caso usar `["/do-zero/*.mp4"]` e anotar.

- [ ] **Step 7: Tipos, lint e testes**

Run: `npx tsc --noEmit && npm test && npm run lint`
Expected:
- `tsc` limpo, e o `@ts-ignore` cobre o import do arquivo gerado;
- `# pass 22`;
- lint sem erro novo. O erro já existente em `components/footer.tsx` não conta.

Se o `tsc` reclamar de `custom-worker.ts` antes do build existir, manter o `@ts-ignore`. Não excluir o arquivo do `tsconfig`.

- [ ] **Step 8: Build e prévia local**

```bash
WRANGLER_HIDE_BANNER=true npx opennextjs-cloudflare build 2>&1 | tail -3
npx opennextjs-cloudflare preview --port 8788 > "$TEMP/cnine-preview.log" 2>&1 &
```

Esperar `Ready on`. Depois, com `B=http://127.0.0.1:8788`:

```bash
curl -s -o /dev/null -D - -H 'Range: bytes=0-99' $B/do-zero/vsl-do-zero-v1.mp4 | grep -iE '^HTTP|content-range|content-length|accept-ranges|content-type'
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' $B/do-zero/vsl-do-zero-v1.mp4
curl -s -o /dev/null -w '%{http_code}\n' -H 'Range: bytes=99999999-' $B/do-zero/vsl-do-zero-v1.mp4
curl -s -H 'Range: bytes=1000-1999' $B/do-zero/vsl-do-zero-v1.mp4 | cmp - <(tail -c +1001 public/do-zero/vsl-do-zero-v1.mp4 | head -c 1000) && echo "bytes iguais"
for p in / /do-zero-ao-lancamento /morar-no-paraguai /sitemap.xml; do echo "$(curl -s -o /dev/null -w '%{http_code}' $B$p) $p"; done
curl -s -o /dev/null -w '%{http_code}\n' "$B/api/ebook/paraguai/download?pix=invalido"
```

Expected:
- **Range 0-99:** `HTTP/1.1 206`, `Content-Range: bytes 0-99/6864721`, `Content-Length: 100`, `Accept-Ranges: bytes`, `Content-Type: video/mp4`.
- **Sem Range:** `200 6864721`.
- **Range fora do arquivo:** `416`.
- **Range 1000-1999:** `bytes iguais`.
- **Páginas:** `200` nas 4.
- **Download com Pix inválido:** `403`.

Parar só a prévia que este passo iniciou.

- [ ] **Step 9: Tamanho**

Run: `WRANGLER_HIDE_BANNER=true npx wrangler deploy --dry-run --outdir "$TEMP/cnine-dry" 2>&1 | grep -i gzip`
Expected: gzip ainda bem abaixo de 10240 KiB.

- [ ] **Step 10: Commit**

Também inserir esta tarefa no plano, entre a Task 6 e a Task 7, com o mesmo texto.

```bash
git add lib/byte-range.ts tests/byte-range.test.ts custom-worker.ts wrangler.jsonc docs/superpowers/plans/2026-12-14-cloudflare-workers.md
git commit -m "feat: vídeos .mp4 com Range (206) no Worker, para o Safari tocar o VSL"
```

---

### Task 7: Bucket, segredos e primeira publicação no workers.dev

Executada pelo controlador (sessão principal), não por subagente: mexe na conta Cloudflare.

- [ ] **Step 1: Criar o bucket privado**

Run: `WRANGLER_HIDE_BANNER=true npx wrangler r2 bucket create cnine-ebooks`
Expected: `Created bucket 'cnine-ebooks'`

- [ ] **Step 2: Subir os 9 arquivos para o R2 remoto**

```bash
for f in private/*.pdf.enc; do
  WRANGLER_HIDE_BANNER=true npx wrangler r2 object put "cnine-ebooks/$(basename "$f")" --file "$f" --remote >/dev/null && echo "ok $(basename "$f")"
done
```

Expected: 9 linhas `ok ...`.

Conferir pela API (MCP Cloudflare): `GET /accounts/{id}/r2/buckets/cnine-ebooks/objects` lista 9 objetos com tamanhos iguais aos de `ls -l private`.

- [ ] **Step 3: Primeira publicação**

Run: `WRANGLER_HIDE_BANNER=true npm run deploy 2>&1 | tail -8`
Expected: `https://cnine-site.natalcnine.workers.dev` no fim.

Sem os segredos, as rotas de Pix e de download respondem erro. As páginas já respondem 200.

- [ ] **Step 4: Segredos — o Alef roda**

Claude não lê nem digita valores de segredo. Pedir ao Alef que rode, no prompt do Claude Code, primeiro:

```
! npx wrangler secret bulk .env.local --name cnine-site
```

Esse comando sobe `ABACATEPAY_API_KEY`, `ABACATEPAY_WEBHOOK_SECRET` e `EBOOK_PARAGUAI_PDF_KEY`. Depois:

```
! npx wrangler secret put META_CAPI_TOKEN --name cnine-site
```

Esse último pede o valor, que o Alef cola do painel da Meta. Na Vercel ele está marcado como sensível e não dá para ler de volta.

Run: `WRANGLER_HIDE_BANNER=true npx wrangler secret list --name cnine-site`
Expected: os 4 nomes. A listagem não mostra valores.

- [ ] **Step 5: Variável pública**

`NEXT_PUBLIC_SITE_URL` não é necessária, porque o fallback já é `https://cnine.company` (Task 2). Nada a fazer.

- [ ] **Step 6: Checklist no workers.dev**

`B=https://cnine-site.natalcnine.workers.dev`. Rodar o mesmo bloco da Task 6, Step 6, com esse `B`.

Depois:

```bash
curl -s -X POST $B/api/pix -H 'content-type: application/json' -d '{"product":"dz-metodo"}' -o /dev/null -w '%{http_code}\n'
curl -s -X POST $B/api/abacatepay-webhook -H 'content-type: application/json' -d '{}' -o /dev/null -w '%{http_code}\n'
curl -s -X POST $B/api/client-error -H 'content-type: application/json' -d '{"message":"teste migracao"}' -o /dev/null -w '%{http_code}\n'
```

Expected:
- `403` no Pix de livro avulso;
- `401` ou `400` no webhook sem assinatura (não `500`);
- `2xx` no client-error.

- [ ] **Step 7: Pix de teste da série com bump**

Fazer `POST $B/api/pix` com o mesmo corpo que a página da série envia; conferir em `components/` como ela monta o pedido. Deve vir um Pix de R$ 56,90, que fica pendente e expira. Não pagar.

- [ ] **Step 8: Download real com Pix pago**

Listar um Pix pago do Paraguai pelo MCP da AbacatePay (`listPixTransactions`, status `PAID`, metadata do produto Paraguai). Pegar só o `id`.

```bash
curl -s "$B/api/ebook/paraguai/download?pix=<id>" -o "$TEMP/w.pdf" -w '%{http_code} %{content_type}\n'
node --env-file=.env.local --import ./tests/register.mjs -e "
const { readEbook } = await import('@/lib/ebook-file'); const { EBOOKS } = await import('@/lib/ebooks');
const { createHash } = await import('node:crypto'); const { readFileSync } = await import('node:fs');
const h = b => createHash('sha256').update(b).digest('hex');
console.log(h(await readEbook(EBOOKS.paraguai)) === h(readFileSync(process.env.TEMP + '/w.pdf')) ? 'SHA igual' : 'SHA DIFERENTE');
"
rm -f "$TEMP/w.pdf"
```

Expected: `200 application/pdf` e `SHA igual`.

- [ ] **Step 9: Logs**

Pela API (MCP Cloudflare) ou pelo painel, em Workers → cnine-site → Logs: nenhuma exceção durante o checklist.

---

### Task 8: Deploy automático pelo GitHub (Workers Builds)

- [ ] **Step 1: Push da branch**

Rodar `git push -u origin feat/cloudflare-workers`. A Vercel faz só um preview desta branch, sem tocar na produção.

- [ ] **Step 2: Conectar o repositório — o Alef autoriza**

No painel: Workers & Pages → cnine-site → Settings → Builds → Connect. Escolher o GitHub `alefdav/cnine_site`. O Alef instala e autoriza o app "Cloudflare Workers and Pages" no GitHub.

Configuração:
- Production branch: `main`
- Build command: `npx opennextjs-cloudflare build`
- Deploy command: `npx opennextjs-cloudflare deploy`
- Non-production branch deploy command: `npx opennextjs-cloudflare upload`
- Build variables: nenhuma.

- [ ] **Step 3: Conferir um build de branch**

Um push vazio (`git commit --allow-empty -m "ci: testa Workers Builds"` e push) deve gerar um build verde e uma versão de prévia. Conferir em Builds no painel.

---

### Task 9: Virada do domínio (só com OK explícito do Alef)

Pré-requisitos:
- a zona `cnine.company` (`743603804069c0f6376248e298c6308c`) está `active` na conta Pg;
- as Tasks 7 e 8 estão verdes.

Se a zona ainda estiver `pending`, esperar.

- [ ] **Step 1: Merge na main**

Merge de `feat/cloudflare-workers` na `main` e push. O Workers Builds publica o Worker de produção.

A Vercel também faz build da `main`. O build passa, porque o fallback de disco continua, e o domínio ainda aponta para a Vercel.

- [ ] **Step 2: Trocar os registros (MCP Cloudflare, zona `743603804069c0f6376248e298c6308c`)**

1. Guardar o JSON atual de `A @` e `CNAME www` no scratchpad, para a volta.
2. Apagar `A @ 216.198.79.1` e `CNAME www`.
3. Criar os Custom Domains do Worker com `PUT /accounts/{id}/workers/domains`, um para `cnine.company` e outro para `www.cnine.company`, com `service: "cnine-site"` e `zone_id` da zona.

Os registros de e-mail (MX, SPF, DKIM, DMARC, autodiscover/autoconfig) e `adv`, `fire`, `agenda`, `ftp`, `call`, `send`, `rsend` não são tocados.

- [ ] **Step 3: Conferir produção**

Rodar o checklist da Task 7 com `B=https://cnine.company`. Também:
- `curl -sI https://www.cnine.company/ | head -1` responde 200 ou redireciona para o apex;
- `nslookup -type=MX cnine.company 1.1.1.1` continua mostrando `mx1`/`mx2.hostinger.com`.

- [ ] **Step 4: Webhook da AbacatePay**

Pelo MCP da AbacatePay, `listWebhooks`: a URL é `https://cnine.company/api/abacatepay-webhook`. Não mudar nada.

- [ ] **Step 5: Volta atrás (só se algo falhar)**

1. Apagar os 2 Custom Domains.
2. Recriar `A @ 216.198.79.1` (DNS only) e o `CNAME www` a partir do JSON salvo.

A Vercel segue com o projeto e os domínios.

---

### Task 10: Fechamento

- [ ] **Step 1: Vault do Obsidian**

Em `C:\Users\alef\Documents\Alef\Contexto Claude\projetos\cnine-site\`:
- nota de sessão;
- linha no topo do `historico.md`;
- `ambiente.md`: Worker, bucket, comandos `npm run preview` e `npm run deploy`, URL do workers.dev, onde ficam os segredos (só nomes);
- `arquitetura.md`: R2, OpenNext;
- `decisoes.md`: nova ADR "Site na Cloudflare Workers com OpenNext".

`pendencias.md` recebe:
- desligar o Git do projeto na Vercel e remover os domínios depois de 1 a 2 semanas;
- apagar a zona antiga na conta Alefdav.

- [ ] **Step 2: Avisar o Alef**

Dizer o que está no ar, a URL do Worker e o que ficou pendente.
