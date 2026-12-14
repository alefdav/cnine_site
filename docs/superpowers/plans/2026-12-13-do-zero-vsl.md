# Página VSL da série Do Zero ao Lançamento: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A série passa a ser vendida numa página só, com o VSL no topo: 6 livros por R$ 47 e a Biblioteca de Prompts como order bump de R$ 9,90. As 7 páginas avulsas saem do ar.

**Architecture:** Preço, partes e bump continuam só em `lib/ebooks.ts`, e `resolvePurchase` segue sendo quem decide o que um Pix libera. O texto fica em `lib/do-zero.ts`, a página em `components/c9/ebook/series-page.tsx` e o estilo em `app/(c9)/c9.css`, no sistema visual c9 que já existe. O vídeo fica num bucket público do Cloudflare R2, com a URL em `DZ_VSL`; enquanto ela estiver vazia, o topo mostra o mosaico das capas.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Node 22 (`node:test` com remoção de tipos nativa), AbacatePay (Pix), Cloudflare R2, ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-13-do-zero-vsl-design.md`

**Regras do projeto (valem em todas as tarefas):**
- Copy sem travessão, sem jargão de marketing, sem depoimento, contador ou preço riscado.
- O repo é público: PDF em claro nunca entra no git, e a chave do PDF nunca aparece em terminal ou arquivo.
- Branch `feat/do-zero-vsl`. Commit em cada tarefa, sem push (push na `main` faz deploy).

---

## Mapa de arquivos

| Arquivo | Muda o quê |
|---|---|
| `tests/register.mjs`, `tests/alias-resolve.mjs` (novos) | Hook de resolução do alias `@/` e de import sem extensão, para o `node:test` |
| `tests/ebooks.test.ts` (novo) | Testes da oferta, do `resolvePurchase` e do `canSell` |
| `package.json` | Script `test` |
| `lib/ebooks.ts` | Série de 6 livros a R$ 47 com bump, Biblioteca a R$ 9,90, livros sem bump e sem upgrade, `canSell`, sai `DZ_SEPARATE_CENTS` |
| `app/api/pix/route.ts` | Recusa Pix de produto em rascunho fora do ambiente de desenvolvimento |
| `components/c9/ebook/pix-sheet.tsx` | Bump aparece na série; sai o bloco de upgrade |
| `next.config.ts` | Redirect 301 das páginas avulsas e dos obrigados avulsos |
| `app/(c9)/do-zero-ao-lancamento/[livro]/` e `components/c9/ebook/book-page.tsx` | Apagados |
| `app/(c9)/do-zero-ao-lancamento/obrigado/page.tsx` | Texto para 6 livros (+ bump) |
| `lib/do-zero.ts` | `DZ_SERIES` reescrito para a VSL, mais `DZ_VSL` e `DZ_AUTHOR` |
| `components/c9/ebook/series-page.tsx` | Página VSL |
| `components/c9/ebook/sections.tsx` | `Author` aceita foto, nome e cargo |
| `app/(c9)/c9.css` | Topo com vídeo e autor com foto |
| `public/do-zero/autor.webp` (já existe), `public/do-zero/vsl-poster.webp` (novo) | Imagens |
| `private/ebook-do-zero-*.pdf.enc` (novos, 7) | PDFs cifrados |

---

### Task 1: Hook de teste com `node:test`

O projeto não tem test runner, e instalar pacote exige confirmação. O Node 22.23 remove os tipos de `.ts` sozinho, então só falta resolver o `@/` e os imports sem extensão.

**Files:**
- Create: `tests/register.mjs`
- Create: `tests/alias-resolve.mjs`
- Create: `tests/smoke.test.ts`
- Modify: `package.json` (scripts)

- [ ] **Step 1: Criar o hook**

`tests/alias-resolve.mjs`:
```js
// Resolve o alias "@/..." (tsconfig paths) e imports sem extensão para o node:test.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const HAS_EXT = /\.[cm]?[jt]sx?$/;

export async function resolve(specifier, context, next) {
  let spec = specifier.startsWith('@/') ? new URL(specifier.slice(2), root).href : specifier;
  const local = spec.startsWith('file:') || spec.startsWith('./') || spec.startsWith('../');
  if (local && !HAS_EXT.test(spec)) {
    const base = spec.startsWith('file:') ? spec : new URL(spec, context.parentURL).href;
    for (const ext of ['.ts', '/index.ts']) {
      if (existsSync(fileURLToPath(base + ext))) return next(base + ext, context);
    }
  }
  return next(spec, context);
}
```

`tests/register.mjs`:
```js
import { register } from 'node:module';

register('./alias-resolve.mjs', import.meta.url);
```

- [ ] **Step 2: Teste de fumaça que importa pelo alias**

`tests/smoke.test.ts`:
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBRL } from '@/lib/ebooks';

test('o hook resolve @/ e formata em reais', () => {
  assert.equal(formatBRL(4700), 'R$ 47,00');
});
```

- [ ] **Step 3: Script `test` no package.json**

Em `"scripts"`, acrescentar:
```json
"test": "node --import ./tests/register.mjs --test \"tests/*.test.ts\""
```

- [ ] **Step 4: Rodar**

Run: `npm test`
Expected: `# pass 1`, `# fail 0`. Se aparecer `ERR_UNKNOWN_FILE_EXTENSION`, o Node é anterior ao 22.18: rodar com `node --experimental-strip-types --import ./tests/register.mjs --test "tests/*.test.ts"` e pôr a flag no script.

- [ ] **Step 5: Commit**

```bash
git add tests/register.mjs tests/alias-resolve.mjs tests/smoke.test.ts package.json
git commit -m "test: node:test com alias @/ para testar lib sem dependência nova"
```

---

### Task 2: Oferta nova em `lib/ebooks.ts` (TDD)

**Files:**
- Create: `tests/ebooks.test.ts`
- Modify: `lib/ebooks.ts`

- [ ] **Step 1: Escrever os testes que falham**

`tests/ebooks.test.ts`:
```ts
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

test('canSell: rascunho só vende em desenvolvimento', () => {
  assert.equal(canSell(S, 'production'), false);
  assert.equal(canSell(S, undefined), false);
  assert.equal(canSell(S, 'development'), true);
  assert.equal(canSell(EBOOKS.paraguai, 'production'), true);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL. `canSell` não existe (SyntaxError de import) ou `S.priceCents` vale 7499.

- [ ] **Step 3: Mudar `lib/ebooks.ts`**

1. Em `dz(...)`, tirar o parâmetro `bump` e as linhas `bump,` e `upgrade: 'dz-serie',` do objeto retornado. A assinatura fica:
```ts
function dz(slug: EbookSlug, path: string, file: string, name: string, priceCents: number, pages: number, chapters: number): Ebook {
```
2. Nas 7 chamadas, tirar o último argumento. A Biblioteca passa a custar 990:
```ts
  'dz-metodo': dz('dz-metodo', 'o-metodo', 'O-Metodo', 'O Método', 2499, 31, 7),
  'dz-lovable': dz('dz-lovable', 'com-lovable', 'Com-Lovable', 'Com Lovable', 1799, 24, 5),
  'dz-claude': dz('dz-claude', 'com-o-claude', 'Com-o-Claude', 'Com o Claude', 1799, 20, 5),
  'dz-no-ar': dz('dz-no-ar', 'colocando-no-ar', 'Colocando-no-Ar', 'Colocando no Ar', 1799, 19, 6),
  'dz-tendencias': dz('dz-tendencias', 'identificando-tendencias', 'Identificando-Tendencias', 'Identificando Tendências', 1799, 19, 6),
  'dz-obsidian': dz('dz-obsidian', 'memoria-obsidian-ia', 'Memoria-Obsidian-IA', 'Memória com Obsidian + IA', 1799, 23, 7),
  // order bump da série
  'dz-prompts': dz('dz-prompts', 'biblioteca-de-prompts', 'Biblioteca-de-Prompts', 'Biblioteca de Prompts', 990, 25, 7),
```
Tirar a linha de comentário `// último argumento: o livro complementar oferecido no order bump`.

3. `DZ_PARTS` sem a Biblioteca:
```ts
const DZ_PARTS: EbookSlug[] = ['dz-metodo', 'dz-lovable', 'dz-claude', 'dz-no-ar', 'dz-tendencias', 'dz-obsidian'];
```
4. `dz-serie`:
```ts
  'dz-serie': {
    slug: 'dz-serie',
    externalId: 'ebook-do-zero-serie-completa-2026',
    name: 'Do Zero ao Lançamento: a série completa',
    shortName: 'Do Zero ao Lançamento (6 livros)',
    priceCents: 4700,
    priceLabel: 'R$ 47,00',
    pages: 136,
    chapters: 36,
    checkoutLine: `6 livros em PDF · 136 páginas · ${DZ_EDITION}`,
    fileName: '',
    parts: DZ_PARTS,
    bump: 'dz-prompts',
    cover: { src: '/do-zero/capa-o-metodo.webp', width: 600, height: 750 },
    salesPath: DZ_BASE,
    thankYouPath: `${DZ_BASE}/obrigado`,
    live: false,
    pixel: pixelProduct('ebook-do-zero-serie-completa-2026', 'Do Zero ao Lançamento: a série completa', 4700),
  },
```
5. Apagar `DZ_SEPARATE_CENTS` e o comentário dele. Trocar o comentário de `DZ_BOOKS` por `/* Os 6 livros da série, na ordem de leitura (a Biblioteca é o bump). */`.
6. No comentário da interface, trocar `O pacote não tem bump.` por `A série oferece a Biblioteca de Prompts.`, e no comentário do bloco da série trocar `(7 livros, ...)` por `(6 livros + a Biblioteca de Prompts como bump, conferidos em novembro de 2026)`.
7. Acrescentar depois de `ebookByExternalId`:
```ts
/*
  Rascunho (live: false) não vende: /api/pix recusa. A exceção é o
  `next dev`, para testar o checkout antes de pôr no ar.
*/
export function canSell(ebook: Ebook, env: string | undefined = process.env.NODE_ENV): boolean {
  return ebook.live || env === 'development';
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: `# pass 8`, `# fail 0`.

- [ ] **Step 5: Ver o que quebrou no tipo**

Run: `npx tsc --noEmit`
Expected: erros só em `components/c9/ebook/series-page.tsx` e `components/c9/ebook/pix-sheet.tsx` (import de `DZ_SEPARATE_CENTS`). Eles são corrigidos nas tasks 4 e 8. Não commitar com outros erros.

- [ ] **Step 6: Commit**

```bash
git add tests/ebooks.test.ts lib/ebooks.ts
git commit -m "feat(do-zero): série de 6 livros a R\$ 47 com a Biblioteca como order bump"
```

---

### Task 3: Trava de rascunho no `/api/pix`

**Files:**
- Modify: `app/api/pix/route.ts`

- [ ] **Step 1: Importar `canSell`**

```ts
import { EBOOKS, canSell, ebookBySlug, PIX_EXPIRES_IN_SECONDS } from '@/lib/ebooks';
```

- [ ] **Step 2: Recusar antes de criar o Pix**

Logo depois da linha `const amount = ebook.priceCents + (bump?.priceCents ?? 0);`:
```ts
  // Rascunho não vende (a página fica acessível pelo link, mas sem checkout).
  if (!canSell(ebook)) {
    return Response.json({ error: 'Este guia ainda não está à venda.' }, { status: 403 });
  }
```

- [ ] **Step 3: Comentário do topo**

No comentário do topo do arquivo, acrescentar a frase: `Produto em rascunho (live: false) recebe 403, exceto no next dev.`

- [ ] **Step 4: Verificar o tipo**

Run: `npx tsc --noEmit 2>&1 | grep "api/pix"`
Expected: nenhuma linha.

- [ ] **Step 5: Commit**

```bash
git add app/api/pix/route.ts
git commit -m "fix(pix): recusa Pix de produto em rascunho fora do next dev"
```

---

### Task 4: Order bump da série na janela do Pix

**Files:**
- Modify: `components/c9/ebook/pix-sheet.tsx`

- [ ] **Step 1: Tirar o upgrade**

- Import: `import { formatBRL, type EbookSlug } from '@/lib/ebooks';`
- Na desestruturação de `usePixCheckout(slug)`, tirar `upgradeEbook`.
- Condição do grupo: `{bumpEbook && (` no lugar de `{(bumpEbook || upgradeEbook) && (`.
- Apagar o bloco inteiro `{upgradeEbook && ( <label className={extra === 'upgrade' ...}> ... </label> )}`.
- Comentário do topo: trocar o parágrafo "Order bump (só nos livros, nunca na série)..." por:
```
  Order bump: marcar o livro complementar soma o preço dele ao Pix (na
  série, a Biblioteca de Prompts). `bumpPitch` diz por que ele combina.
```

- [ ] **Step 2: Verificar**

Run: `npx tsc --noEmit 2>&1 | grep pix-sheet; npx eslint components/c9/ebook/pix-sheet.tsx`
Expected: nenhuma saída.

- [ ] **Step 3: Commit**

```bash
git add components/c9/ebook/pix-sheet.tsx
git commit -m "feat(do-zero): janela do Pix mostra o order bump da série, sem upgrade"
```

---

### Task 5: Fim das páginas avulsas (301)

**Files:**
- Modify: `next.config.ts`
- Delete: `app/(c9)/do-zero-ao-lancamento/[livro]/page.tsx`, `app/(c9)/do-zero-ao-lancamento/[livro]/obrigado/page.tsx`, `components/c9/ebook/book-page.tsx`
- Modify: `app/(c9)/do-zero-ao-lancamento/obrigado/page.tsx`

- [ ] **Step 1: Redirects no `next.config.ts`**

Dentro de `nextConfig`, depois de `outputFileTracingIncludes`:
```ts
  // A série é vendida numa página só: as páginas avulsas e os obrigados avulsos vão para ela.
  async redirects() {
    const books = 'o-metodo|com-lovable|com-o-claude|colocando-no-ar|identificando-tendencias|memoria-obsidian-ia|biblioteca-de-prompts';
    return [
      { source: `/do-zero-ao-lancamento/:livro(${books})/obrigado`, destination: '/do-zero-ao-lancamento', statusCode: 301 },
      { source: `/do-zero-ao-lancamento/:livro(${books})`, destination: '/do-zero-ao-lancamento', statusCode: 301 },
    ];
  },
```

- [ ] **Step 2: Apagar as rotas e o componente**

```bash
git rm -r "app/(c9)/do-zero-ao-lancamento/[livro]" components/c9/ebook/book-page.tsx
```

- [ ] **Step 3: Obrigado da série**

Em `app/(c9)/do-zero-ao-lancamento/obrigado/page.tsx`:
- comentário: `/* Pós-compra da série: os 6 PDFs (e a Biblioteca, se veio no bump) liberados pelo mesmo Pix. */`
- `title: { absolute: 'Seus livros: Do Zero ao Lançamento' },`
- terceiro item de `firstSteps`:
```ts
  { title: 'Siga o plano de 30 dias', body: 'Cerca de uma hora por dia, do zero ao primeiro cliente. Cada capítulo termina com o prompt da etapa.' },
```

- [ ] **Step 4: Verificar que ninguém importa o que saiu**

Run: `grep -rn "book-page\|BookPageView" app components lib`
Expected: nenhuma linha.

- [ ] **Step 5: Commit**

```bash
git add next.config.ts "app/(c9)/do-zero-ao-lancamento/obrigado/page.tsx"
git commit -m "feat(do-zero): páginas avulsas redirecionam (301) para a série"
```

---

### Task 6: Texto da página VSL em `lib/do-zero.ts`

**Files:**
- Modify: `lib/do-zero.ts` (`DZ_SERIES`, novas `DZ_VSL` e `DZ_AUTHOR`)

- [ ] **Step 1: Reescrever os campos de `DZ_SERIES`**

Vocabulário da pesquisa de palavras (OpenSEO, Brasil, 2026-12-13): o público escreve "criar app com IA" (3.600/mês, KD 0), "criar site com IA" (4.400), "créditos lovable" (2.400 + 2.400 com acento), "lovable é gratuito" (590), "vibe coding" (33.100). "Sem programar" quase não é buscado (30/mês): fica no corpo, não no título.

```ts
  seoTitle: 'Criar app com IA, do zero ao primeiro cliente | 6 ebooks',
  description:
    '6 ebooks para criar app ou site com IA sem programar: validar a ideia, usar o Lovable sem queimar créditos, publicar de graça e cobrar. R$ 47 no Pix.',
  h1: ['Criar o app com IA leva cinco minutos.', 'O difícil é o que vem depois.'] as [string, string],
  lede: 'Seis livros com o que vem depois do código: o que construir, como validar, como usar o Lovable sem queimar os créditos, onde publicar de graça e como cobrar. Sem saber programar.',
```
`tools`, `plan`, `forWho` e `notFor` ficam como estão.

Em `pain.rows`, trocar a segunda linha (a dor com o nome que o público busca, e o mecanismo do livro Com Lovable):
```ts
      ['Queimar os créditos do Lovable no primeiro pedido', 'Um pedido gigante, um app que quebra na primeira mudança, e os créditos vão no conserto. As trilhas ensinam a planejar onde é grátis e construir onde gasta, uma tarefa por vez.'],
```

- [ ] **Step 2: FAQ**

Trocar o item `'Como recebo?'` e acrescentar o da Biblioteca antes de `'E se eu não gostar?'`:
```ts
    ['Como recebo?', 'Assim que o Pix é confirmado, a própria página mostra os 6 livros para baixar. Sem cadastro e sem sair daqui.'],
    ['O que é a Biblioteca de Prompts do checkout?', 'Um sétimo PDF, opcional: os prompts da série organizados por etapa do projeto, mais 6 do dia a dia do autor. Aparece no checkout por mais R$ 9,90. A série funciona sem ela, porque cada capítulo já termina com o prompt da etapa.'],
```

Acrescentar duas perguntas logo depois de `'Preciso saber programar?'` (as dúvidas que o público digita no Google):
```ts
    ['O Lovable é gratuito?', 'Tem plano grátis: 5 créditos por dia, até 30 por mês, conferido em novembro de 2026. Rende o mês inteiro ou acaba em dois dias, dependendo de como você pede. O livro Com Lovable ensina a escrever o pedido no Claude, de graça, e levar para o Lovable só o pedido pronto.'],
    ['Isso é vibe coding?', 'É o nome que pegou para construir conversando com a IA. A série cobre o que fica de fora quando se fala só disso: validar a ideia antes, não deixar a IA esquecer o projeto, publicar no lugar certo e cobrar.'],
```

- [ ] **Step 2b: Título do Open Graph**

Em `app/(c9)/do-zero-ao-lancamento/page.tsx`:
```ts
const OG_TITLE = 'Criar o app com IA leva cinco minutos. O difícil é o que vem depois.';
```
e o comentário do topo: `/* Página VSL da série Do Zero ao Lançamento (6 ebooks num Pix, a Biblioteca como order bump). */`. Incluir o arquivo no `git add` do Step 5.

- [ ] **Step 3: `DZ_VSL` e `DZ_AUTHOR`**

Depois de `DZ_SERIES`:
```ts
/*
  O VSL da página (brand/vsl-do-zero). Mora no Cloudflare R2; `src` vazio
  mostra o mosaico das capas no lugar. Versão nova do vídeo = arquivo novo
  (-v2, -v3), para não brigar com cache.
*/
export const DZ_VSL = {
  src: '',
  poster: '/do-zero/vsl-poster.webp',
  width: 1280,
  height: 720,
  label: 'Vídeo: Do Zero ao Lançamento em 2 minutos, com legenda',
};

/* Quem escreveu: a resposta ao "parece golpe" (previsão de 2026-11-17). Dados do LinkedIn do Alef. */
export const DZ_AUTHOR = {
  name: 'Alef David',
  role: 'Product Engineer na C9 Company',
  photo: '/do-zero/autor.webp',
  text: 'Há mais de 8 anos construo produtos web de ponta a ponta, para clientes da C9 e para projetos próprios. Os exemplos dos livros vêm desse trabalho: o painel de um clube que controlava mensalidades num caderno, a página de uma clínica com a paleta tirada das fotos da sala, o sistema de memória que nasceu de centenas de notas soltas.',
};
```

- [ ] **Step 4: Verificar**

Run: `grep -n "—" lib/do-zero.ts | head`
Expected: nenhuma linha nova (regra de nenhum travessão).

- [ ] **Step 5: Commit**

```bash
git add lib/do-zero.ts "app/(c9)/do-zero-ao-lancamento/page.tsx"
git commit -m "feat(do-zero): texto da página VSL com o vocabulário da pesquisa de palavras"
```

---

### Task 7: Vídeo para a web, poster e R2

Esta tarefa publica arquivo num serviço externo: confirmar com o Alef antes do upload (Step 4).

**Files:**
- Create: `public/do-zero/vsl-poster.webp`
- Create (fora do git): `brand/vsl-do-zero/vsl-do-zero-web.mp4`
- Modify: `lib/do-zero.ts` (`DZ_VSL.src`)

- [ ] **Step 1: Versão leve do vídeo (720p, faststart)**

```bash
cd brand/vsl-do-zero
ffmpeg -v error -y -i vsl-do-zero.mp4 -vf scale=1280:720 -c:v libx264 -preset slow -crf 25 -maxrate 3M -bufsize 6M -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart vsl-do-zero-web.mp4
ls -la vsl-do-zero-web.mp4
```
Expected: arquivo menor que 15 MB. Se passar, subir `-crf` para 28.

- [ ] **Step 2: Poster (o quadro do título)**

```bash
ffmpeg -v error -y -ss 9 -i vsl-do-zero.mp4 -frames:v 1 -vf scale=1280:720 -c:v libwebp -quality 82 ../../public/do-zero/vsl-poster.webp
```
Abrir o webp e conferir que mostra "Do Zero ao Lançamento". Se não mostrar, achar o quadro em `brand/vsl-do-zero/timeline.json` (scene 0, palavra "Do", campo `f` ÷ 30 + 1 s) e refazer.

- [ ] **Step 3: Conferir a conta Cloudflare**

Pelo conector da Cloudflare: listar as contas, os buckets R2 e as zonas. Anotar se `cnine.company` é uma zona da conta (define se dá para usar domínio próprio).

- [ ] **Step 4: CONFIRMAR com o Alef**

Mostrar: nome do bucket (`c9-media`), chave (`do-zero/vsl-do-zero-v1.mp4`), tamanho e endereço público (`media.cnine.company` se a zona existir; senão, o `r2.dev` do bucket, que é limitado e serve para começar). Só seguir com um sim.

- [ ] **Step 5: Criar o bucket, subir e liberar leitura pública**

- Criar o bucket `c9-media` (se não existir).
- Subir o arquivo com `Content-Type: video/mp4`, pela API de objetos do R2 no conector da Cloudflare. Se o conector não subir objeto, usar `npx wrangler r2 object put c9-media/do-zero/vsl-do-zero-v1.mp4 --file brand/vsl-do-zero/vsl-do-zero-web.mp4 --content-type video/mp4 --remote`, mas só com confirmação, porque baixa o wrangler.
- Ligar o acesso público: domínio próprio `media.cnine.company` ou o domínio `r2.dev`.

- [ ] **Step 6: Conferir o arquivo público**

```bash
curl -sI <URL_PUBLICA> | grep -iE "^HTTP|content-type|content-length|accept-ranges"
```
Expected: `200`, `video/mp4`, o tamanho do Step 1 e `accept-ranges: bytes`.

- [ ] **Step 7: Ligar na página e commitar**

Em `lib/do-zero.ts`, `DZ_VSL.src` = URL pública do Step 6.
```bash
git add lib/do-zero.ts public/do-zero/vsl-poster.webp
git commit -m "feat(do-zero): VSL no R2 e poster"
```

---

### Task 8: Página VSL

**Files:**
- Modify: `components/c9/ebook/sections.tsx` (`Author`)
- Modify: `components/c9/ebook/series-page.tsx`
- Modify: `app/(c9)/c9.css`

- [ ] **Step 1: `Author` com foto, nome e cargo**

Em `components/c9/ebook/sections.tsx`, trocar `Author()` por uma versão que aceita a pessoa, mantendo o texto antigo como padrão (para nenhum outro uso mudar):
```tsx
export function Author({ person }: { person?: { name: string; role: string; photo: string; text: string; legal?: string } }) {
  if (!person) {
    return (
      <div className="eb-author">
        <span className="ic">
          <Icon name="code" />
        </span>
        <p>
          <b>Quem escreveu.</b> O dev que constrói os sites, sistemas e páginas de venda da C9, para clientes e para projetos
          próprios. Os exemplos vêm desse trabalho: o painel de um clube que controlava mensalidades num caderno, a página de
          uma clínica com a paleta tirada das fotos da sala, o sistema de memória que nasceu de centenas de notas soltas.
        </p>
      </div>
    );
  }
  return (
    <div className="eb-author pic">
      <Image src={person.photo} alt={`Foto de ${person.name}`} width={400} height={400} sizes="72px" />
      <p>
        <b>
          Quem escreveu: {person.name}, {person.role}.
        </b>{' '}
        {person.text}
        {person.legal && <small>{person.legal}</small>}
      </p>
    </div>
  );
}
```
Se `Image` ainda não for importado em `sections.tsx`, acrescentar `import Image from 'next/image';`.

- [ ] **Step 2: Reescrever `series-page.tsx`**

Conteúdo completo:
```tsx
import Image from 'next/image';
import { SITE_URL } from '@/lib/c9';
import { LEGAL_ID, LEGAL_NAME } from '@/lib/content';
import { DZ_AUTHOR, DZ_EDITION, DZ_PAGES, DZ_SAMPLE_PAGES, DZ_SERIES, DZ_VSL, type DzPath } from '@/lib/do-zero';
import { DZ_BOOKS, EBOOKS } from '@/lib/ebooks';
import { HeroClouds, Grain } from '@/components/c9/clouds';
import { Icon } from '@/components/c9/icon';
import { Lines } from '@/components/c9/chrome';
import { Clarity } from '@/components/clarity';
import { SalesTracking } from '@/components/ebook/sales-tracking';
import { BuyBlock, DraftBanner, EbookFooter, EbookNav, StickyBuy } from '@/components/c9/ebook/chrome';
import { Author, Band, Closing, Faq, FaqJsonLd, Fit, Offer, Pain, Sample } from '@/components/c9/ebook/sections';
import { PixSheet } from '@/components/c9/ebook/pix-sheet';

/*
  Página VSL da série (6 livros num Pix, a Biblioteca de Prompts como order
  bump). Ordem: vídeo e botão no topo (ticket baixo mostra o preço cedo),
  dor, plano, os livros, o grátis, para quem é + autor, amostra, oferta,
  FAQ, fechamento. Sem âncora de preço: não há livro avulso à venda.
*/

const SAMPLE: [DzPath, number][] = [
  ['o-metodo', 1],
  ['com-lovable', 2],
  ['com-o-claude', 3],
  ['colocando-no-ar', 1],
  ['identificando-tendencias', 1],
  ['memoria-obsidian-ia', 1],
];

const BY_SLUG = new Map(Object.values(DZ_PAGES).map((b) => [b.slug, b]));
const BUMP_PITCH = 'os prompts da série, organizados por etapa';

function Covers() {
  return (
    <div className="art eb-shelf">
      <div className="top">
        <Icon name="layers" size={18} />
        Do Zero ao Lançamento
        <span>PDF</span>
      </div>
      <div className="grid">
        {DZ_BOOKS.map((b, i) => (
          <Image
            key={b.slug}
            src={b.cover.src}
            alt={`Capa: ${b.shortName}`}
            width={b.cover.width}
            height={b.cover.height}
            sizes="(min-width: 900px) 110px, 22vw"
            priority={i < 4}
          />
        ))}
      </div>
    </div>
  );
}

export function SeriesPageView() {
  const P = EBOOKS['dz-serie'];
  const S = DZ_SERIES;
  const label = `Quero a série por ${P.priceLabel}`;
  const meta = `6 livros · ${P.pages} páginas · download na hora`;

  return (
    <>
      {P.live && <SalesTracking product={P.pixel} />}
      <Clarity tags={{ page: 'ebook-dz-serie' }} />
      <DraftBanner ebook={P} />

      <section className="hero eb vsl">
        <HeroClouds />
        <div className="floor" />
        <EbookNav right={<span className="eb-ed">Conferido em {DZ_EDITION}</span>} />
        <div className="w hv">
          <p className="badge">
            <b>6 ebooks</b>Série Do Zero ao Lançamento
          </p>
          <h1>
            {S.h1[0]}
            <br />
            <span>{S.h1[1]}</span>
          </h1>
          <div className="eb-vsl">
            {DZ_VSL.src ? (
              <video
                controls
                playsInline
                preload="none"
                poster={DZ_VSL.poster}
                width={DZ_VSL.width}
                height={DZ_VSL.height}
                aria-label={DZ_VSL.label}
              >
                <source src={DZ_VSL.src} type="video/mp4" />
              </video>
            ) : (
              <Covers />
            )}
          </div>
          <p className="l">{S.lede}</p>
          <BuyBlock ebook={P} label={label} meta={meta} placement="hero" more={{ href: '#livros', text: 'Ver os 6 livros' }} />
          <p className="eb-safe">
            <Icon name="shield" size={18} />7 dias para pedir o dinheiro de volta · Pix para {LEGAL_NAME}, {LEGAL_ID}
          </p>
        </div>
        <Grain id="g1" />
      </section>

      <main>
        <Pain {...S.pain} />

        <Band
          band={{
            kind: 'steps',
            h2: 'O resto tem\num caminho.',
            lede: 'Ideia, validar, construir em etapas, publicar, cobrar. O plano de 30 dias amarra a série: cerca de uma hora por dia, sem gastar nada para começar.',
            items: S.plan,
          }}
          seed={33}
        />

        <section className="eb-in" id="livros">
          <div className="w">
            <div className="ih">
              <div>
                <h2>
                  Seis livros,
                  <br />
                  um caminho só.
                </h2>
                <p className="eb-meta">
                  {P.pages} páginas · {P.chapters} capítulos · conferido em {DZ_EDITION}
                </p>
              </div>
              <p className="lede">Comece pelo Método. Escolha uma trilha de construção. Abra os outros quando chegar a hora.</p>
            </div>
            <div className="eb-books">
              {DZ_BOOKS.map((b) => {
                const page = BY_SLUG.get(b.slug)!;
                return (
                  <div key={b.slug} className="eb-bk">
                    <Image src={b.cover.src} alt="" width={b.cover.width} height={b.cover.height} sizes="(min-width: 900px) 260px, 96px" />
                    <span className="role">{page.role}</span>
                    <h3>{b.shortName}</h3>
                    <p>{page.card}</p>
                    <span className="go">{b.pages} páginas</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="eb-tools-s">
          <div className="w">
            <div className="ih">
              <h2>
                <Lines text={'Tudo começa\nno plano grátis.'} />
              </h2>
              <p className="lede">Os livros dizem onde o grátis acaba antes que ele te pegue. Limites conferidos em {DZ_EDITION}.</p>
            </div>
            <div className="eb-tools" role="table" aria-label="Ferramentas da série e o limite do plano grátis">
              {S.tools.map(([name, use, limit]) => (
                <div key={name} role="row" className={name === 'Claude Code' ? 'paid' : undefined}>
                  <b role="cell">{name}</b>
                  <span role="cell">{use}</span>
                  <p role="cell">{limit}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <Fit forWho={S.forWho} notFor={S.notFor}>
          <Author person={{ ...DZ_AUTHOR, legal: `${LEGAL_NAME} · ${LEGAL_ID}` }} />
        </Fit>

        <Sample
          from={DZ_PAGES['o-metodo'].sample.from + ' · O Método'}
          prompt={DZ_PAGES['o-metodo'].sample.prompt}
          pages={SAMPLE.map(([path, i]) => ({
            src: `/do-zero/pagina-${path}-${i}.webp`,
            caption: `${EBOOKS[DZ_PAGES[path].slug].shortName} · ${DZ_SAMPLE_PAGES[path][i - 1].split(' · ')[1]}`,
          }))}
        />

        <Offer
          ebook={P}
          label={label}
          rows={[
            ...DZ_BOOKS.map((b) => ({ text: `${b.shortName} · ${b.pages} páginas` })),
            { text: 'Download dos 6 PDFs na hora, assim que o Pix cai' },
            { text: `No checkout, se quiser: a Biblioteca de Prompts por mais ${EBOOKS['dz-prompts'].priceLabel}` },
          ]}
        />

        <Faq faq={S.faq} topic="a série Do Zero ao Lançamento" />
      </main>

      <Closing h2={'Os cinco minutos, a IA faz.\nO resto, agora, você sabe.'} meta={meta} label={label} seed={77} />
      <EbookFooter />
      <StickyBuy ebook={P} label="Quero a série" />
      <PixSheet ebook="dz-serie" bumpPitch={BUMP_PITCH} />

      <FaqJsonLd
        faq={S.faq}
        product={{
          name: P.name,
          description: S.description,
          url: `${SITE_URL}${P.salesPath}`,
          image: `${SITE_URL}/do-zero/og-serie.jpg`,
          price: P.priceCents / 100,
        }}
      />
    </>
  );
}
```

- [ ] **Step 3: CSS**

Em `app/(c9)/c9.css`, depois da linha `.c9 .hero.eb .badge { margin-bottom: 24px }`:
```css
/* VSL: topo em coluna, vídeo grande no meio */
.c9 .hero.eb.vsl .hv { position: relative; z-index: 5; display: grid; justify-items: center; text-align: center; padding: 48px 0 220px; max-width: 920px }
.c9 .hero.eb.vsl h1 { font-size: 52px; max-width: 18ch }
.c9 .hero.eb.vsl .l { max-width: 62ch; margin-top: 28px }
.c9 .eb-vsl { width: 100%; margin-top: 32px }
.c9 .eb-vsl video { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; border-radius: 16px; background: var(--ink); box-shadow: 0 30px 80px var(--shade), 0 0 0 1px var(--on-line) }
.c9 .eb-vsl .eb-shelf { max-width: 560px; margin: 0 auto; text-align: left }
.c9 .hero.eb.vsl .eb-buy { margin-top: 28px; justify-items: center }
.c9 .hero.eb.vsl .eb-buy .eb-row, .c9 .hero.eb.vsl .eb-buy .btns { justify-content: center }
.c9 .eb-safe { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 16px; font-size: 14px; color: var(--on-soft) }
.c9 .eb-author.pic { grid-template-columns: 72px minmax(0, 1fr) }
.c9 .eb-author.pic img { width: 72px; height: 72px; border-radius: 50%; object-fit: cover; box-shadow: 0 0 0 1px var(--line-2) }
.c9 .eb-author small { display: block; margin-top: 8px; font-size: 13px; color: var(--faint, var(--muted)) }
.c9 div.eb-bk { cursor: default }
```
No bloco `@media` de celular que contém `.c9 .hg { padding: 40px 0 200px }`, acrescentar:
```css
  .c9 .hero.eb.vsl .hv { padding: 32px 0 180px }
  .c9 .hero.eb.vsl h1 { font-size: 34px }
  .c9 .eb-vsl video { border-radius: 10px }
  .c9 .eb-safe { flex-wrap: wrap; font-size: 13px }
```

- [ ] **Step 4: Tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erro. Se `Offer` reclamar de `price` ausente, ele já é opcional (`price?: string`): conferir o import.

- [ ] **Step 5: Olhar a página de verdade**

Run: `npm run dev` (em segundo plano) e abrir `http://localhost:3000/do-zero-ao-lancamento` em 1440x900 e em 390x844 (Playwright ou Chrome).
Conferir:
- vídeo com poster (ou o mosaico, se `src` estiver vazio);
- o h1 em 2 linhas no desktop;
- botão e linha de garantia com CNPJ visíveis sem rolar, no desktop;
- bloco do autor com a foto redonda;
- nenhum "7 livros", "Separados" ou "R$ 74,99" na página.

Run: `curl -s localhost:3000/do-zero-ao-lancamento | grep -oE "7 livros|Separados|74,99" | sort | uniq -c`
Expected: nenhuma linha.

- [ ] **Step 6: Commit**

```bash
git add components/c9/ebook/sections.tsx components/c9/ebook/series-page.tsx "app/(c9)/c9.css"
git commit -m "feat(do-zero): página VSL da série, com vídeo no topo e autor com foto"
```

---

### Task 9: PDFs cifrados

**Files:**
- Create: `private/ebook-do-zero-{o-metodo,com-lovable,com-o-claude,colocando-no-ar,identificando-tendencias,memoria-obsidian-ia,biblioteca-de-prompts}.pdf.enc`

- [ ] **Step 1: Provar que a chave local é a de produção**

Ela tem que abrir o PDF do Paraguai, que a produção decifra:
```bash
node --env-file=.env.local -e "const c=require('crypto'),fs=require('fs');const k=Buffer.from(process.env.EBOOK_PDF_KEY??process.env.EBOOK_PARAGUAI_PDF_KEY,'base64');const b=fs.readFileSync('private/ebook-paraguai.pdf.enc');const d=c.createDecipheriv('aes-256-gcm',k,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));console.log(Buffer.concat([d.update(b.subarray(28)),d.final()]).subarray(0,5).toString())"
```
Expected: `%PDF-`. Se der `Unsupported state or unable to authenticate data`, parar: a chave local não é a de produção.

- [ ] **Step 2: Cifrar**

```bash
node --env-file=.env.local scripts/encrypt-do-zero.mjs D:/workspace/ALEF/do-zero-ao-lancamento/pdf
```
Expected: 7 linhas `private/ebook-do-zero-<livro>.pdf.enc: N bytes cifrados`.

- [ ] **Step 3: Decifrar os 7 de volta**

```bash
node --env-file=.env.local -e "const c=require('crypto'),fs=require('fs');const k=Buffer.from(process.env.EBOOK_PDF_KEY??process.env.EBOOK_PARAGUAI_PDF_KEY,'base64');for(const f of fs.readdirSync('private').filter(f=>f.startsWith('ebook-do-zero-'))){const b=fs.readFileSync('private/'+f);const d=c.createDecipheriv('aes-256-gcm',k,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));const o=Buffer.concat([d.update(b.subarray(28)),d.final()]);console.log(f,o.subarray(0,5).toString(),o.length)}"
```
Expected: 7 linhas com `%PDF-`.

- [ ] **Step 4: Conferir que só o cifrado vai para o git**

Run: `git status --short private/ && git check-ignore -v D:/workspace/ALEF/do-zero-ao-lancamento/pdf/*.pdf || true`
Expected: só os 7 `.pdf.enc` novos. Nenhum `.pdf` do projeto aparece (a pasta dos PDFs fica fora do repo).

- [ ] **Step 5: Commit**

```bash
git add private/ebook-do-zero-*.pdf.enc
git commit -m "feat(do-zero): PDFs da série cifrados (6 livros + Biblioteca do bump)"
```

---

### Task 10: Verificação final

- [ ] **Step 1: Testes, tipos, lint e build**

```bash
npm test && npx tsc --noEmit && npm run lint && npm run build
```
Expected: tudo verde. No resumo do build, a rota `/do-zero-ao-lancamento/[livro]` não aparece.

- [ ] **Step 2: Produção local: trava e redirects**

```bash
npm run start &
sleep 5
curl -s -o /dev/null -w "%{http_code}\n" -X POST localhost:3000/api/pix -H "content-type: application/json" -d '{"product":"dz-serie"}'
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" localhost:3000/do-zero-ao-lancamento/o-metodo
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" localhost:3000/do-zero-ao-lancamento/com-lovable/obrigado
curl -s -o /dev/null -w "%{http_code}\n" localhost:3000/do-zero-ao-lancamento
```
Expected: `403`; `301 http://localhost:3000/do-zero-ao-lancamento` (duas vezes); `200`. Parar o servidor depois (pelo id do processo).

- [ ] **Step 3: Sitemap**

Run: `curl -s localhost:3000/sitemap.xml | grep -c do-zero` (com o servidor de produção ainda no ar)
Expected: `0` (a série segue `live: false`).

- [ ] **Step 4: Avisar o que fica com o Alef**

Antes de `live: true`:
- revisar a página no ar em preview;
- trocar `og-serie.jpg` se a imagem mostrar 7 livros;
- subir a versão com música como `-v2` e trocar `DZ_VSL.src`;
- testar um Pix real de ponta a ponta (pago, ou simulado no modo dev da AbacatePay).
