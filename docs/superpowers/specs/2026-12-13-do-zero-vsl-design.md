# Do Zero ao Lançamento: página VSL da série com order bump

- **Data:** 2026-12-13
- **Status:** aprovado (Alef, 2026-12-13), com as decisões da seção "Decisões de 2026-12-13"
- **Guia de referência:** "Guia de páginas de venda com VSL" (Alef, 2026-12-13), adaptado às regras da série (sem depoimento, contador, estoque nem preço riscado)

## Objetivo

Vender só a série completa numa página com vídeo de vendas (VSL) no topo, com a Biblioteca de Prompts oferecida como order bump no checkout. Sai a escada de 7 páginas avulsas.

## Oferta

| Item | Hoje | Novo |
|---|---|---|
| Série | 7 livros, R$ 74,99, 161 págs, 43 caps. | **6 livros, R$ 47,00**, 136 págs, 36 caps. (sem a Biblioteca) |
| Biblioteca de Prompts | livro 7 da série, R$ 12,99 avulso | **order bump da série, R$ 9,90** |
| Livros avulsos | 7 páginas, bump e upgrade por livro | fora de venda; páginas redirecionam (301) para a série |

- Um Pix libera os 6 PDFs; com o bump, libera também a Biblioteca.
- Garantia de 7 dias mantida (texto `REFUND` de `lib/do-zero.ts`).

## Mudanças no código

### 1. Dados (`lib/ebooks.ts`)
- `dz-serie`: `priceCents: 4700`, `parts` sem `dz-prompts`, `pages: 136`, `chapters: 36`, `checkoutLine` "6 livros em PDF", `bump: 'dz-prompts'`.
- `dz-prompts`: `priceCents: 990`.
- Os 6 livros avulsos e a Biblioteca deixam de ter `bump` e `upgrade` (nenhuma página os vende).
- `DZ_SEPARATE_CENTS` e o texto "Separados, saem por" saem: sem avulso à venda, a âncora deixaria de ser verdadeira.
- `resolvePurchase` e `/api/pix` já tratam bump genérico (metadata.bump + valor exato). Só cai o comentário/regra "o pacote não tem bump".

### 2. Checkout (`components/c9/ebook/pix-sheet.tsx`, `app/api/pix/route.ts`)
- O bump passa a aparecer na série: "Sim, quero também a Biblioteca de Prompts + R$ 9,90 · os 42 prompts da série, um para cada etapa".
- **Trava de rascunho:** `/api/pix` recusa criar Pix para produto com `live: false` (o botão mostra "Em breve"). Exceção para teste: só em ambiente de desenvolvimento.

### 3. Rotas
- `/do-zero-ao-lancamento`: vira a página VSL (seção abaixo).
- `/do-zero-ao-lancamento/[livro]` e `/[livro]/obrigado`: redirect 301 para `/do-zero-ao-lancamento` (via `next.config` ou `redirect()` na rota). O obrigado da série continua.
- Sitemap: só a série, quando `live: true`.

### 4. PDFs (`private/`)
- Cifrar os 7 PDFs (os 6 da série + a Biblioteca, que o bump libera) de `D:\workspace\ALEF\do-zero-ao-lancamento\pdf\` com `node --env-file=.env.local scripts/encrypt-do-zero.mjs <pasta>`. A chave fica no `.env.local` (`EBOOK_PARAGUAI_PDF_KEY`), nunca no terminal nem em arquivo versionado.
- Antes de cifrar, conferir que a chave local abre `private/ebook-paraguai.pdf.enc` (prova de que é a mesma da produção).
- Commitar os 7 `.pdf.enc`. Os PDFs em claro nunca entram no repo (ele é público).

## Página VSL (`components/c9/ebook/series-page.tsx`, texto em `lib/do-zero.ts`)

Visual c9 que já existe (céu cobalto, nuvens em retícula). Ordem do guia, compactada para ticket baixo:

1. **Topo:** headline curta + subheadline, vídeo, botão "Quero a série por R$ 47" (visível desde o início: ticket baixo mostra o preço cedo), e embaixo do botão: garantia de 7 dias + "Pix para C9 COMPANY LTDA, CNPJ 39.710.160/0001-60" (de `LEGAL_NAME`/`LEGAL_ID` em `lib/content.ts`).
2. **Dor:** três linhas, reaproveitando `pain` de O Método ("projeto com IA morre antes do código").
3. **Mecanismo:** "a parte difícil não é o código" em 4 passos (ideia, validar, construir em etapas, cobrar).
4. **Os 6 livros (stack):** capa + a transformação de cada um, sem valor por item.
5. **Amostra:** páginas reais dos livros (`public/do-zero/pagina-*.webp`).
6. **Autor (no lugar de prova social):** Alef David, foto (`public/do-zero/autor.webp`, do LinkedIn), "Product Engineer, há mais de 8 anos constrói produtos web de ponta a ponta", os exemplos reais anônimos do `Author()` atual, empresa e CNPJ. Responde à objeção nº 1 da previsão ("parece golpe").
7. **Garantia:** 7 dias, Pix de volta pelo WhatsApp.
8. **FAQ:** reaproveitar e enxugar o da série.
9. **Fechamento:** botão de novo.

Sem cronômetro, sem urgência inventada, sem depoimento.

### Vídeo na página
- Até o VSL ficar pronto: o topo mostra o mosaico das capas no lugar do vídeo, e a página funciona sem vídeo.
- Hospedagem: Cloudflare R2 (plano grátis, sem custo de saída), MP4 com `poster` e `preload="none"`, legendas queimadas no vídeo. Sem autoplay com som.

## VSL (projeto separado, depois da página)

- 2 a 3 min, motion design + voz de IA pt-BR (ElevenLabs), formato "VSL em texto": uma ideia por tela, legenda grande para celular, narração no ritmo da leitura.
- Roteiro pelo método Schwartz (consciência 3, sofisticação 4): gancho "travou no Lovable?" → problema → mecanismo → os 6 livros → oferta R$ 47 → garantia → CTA.
- Produção com `motion-movie-expert` + `mosaic-loop-product-motion` e as regras de `_regras-video.md`. Roteiro e storyboard aprovados pelo Alef antes do render.
- Tem spec e plano próprios.

## Fora do escopo
- Anúncios, campanha e pixel além do que já existe.
- A/B de preço (fica para depois do primeiro dado real).

## Decisões de 2026-12-13
- Autor com nome e foto (Alef David); dados e foto do LinkedIn dele.
- Seção de ancoragem de preço removida (sem número defensável).
- CNPJ já existe no código (`LEGAL_ID`).
- VSL pronto (`brand/vsl-do-zero/vsl-do-zero.mp4`, 1:58, voz Pedro). Hospedagem: Cloudflare R2 público; a página lê a URL de `DZ_VSL` em `lib/do-zero.ts` e mostra o mosaico se estiver vazia. A versão com música troca só o arquivo.

## Testes
- `resolvePurchase`: série sozinha (4700) libera 6 arquivos; série + bump (5690) libera 7; valor diferente não libera nada.
- `/api/pix` recusa produto com `live: false` fora de dev.
- Redirect 301 das 7 páginas avulsas e dos obrigados avulsos.
- Download decifra os 7 PDFs com a chave local (teste ponta a ponta em dev com Pix simulado da AbacatePay).
- `tsc`, `eslint` e `next build` limpos.
