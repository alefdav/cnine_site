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
import { TopBuy } from '@/components/c9/ebook/top-buy';
import { BuyTrigger } from '@/components/ebook/pix/buy-trigger';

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
  const meta = `6 livros, ${P.pages} páginas, download na hora`;
  const navLabel = `Comprar · ${P.priceLabel}`;

  return (
    <>
      {P.live && <SalesTracking product={P.pixel} />}
      <Clarity tags={{ page: 'ebook-dz-serie' }} />
      <DraftBanner ebook={P} />

      <section className="hero eb vsl">
        <HeroClouds />
        <div className="floor" />
        <EbookNav
          id="dz-nav"
          right={
            <BuyTrigger placement="nav" className="eb-nbuy">
              {navLabel}
            </BuyTrigger>
          }
        />
        <div className="w hv">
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
            Pix para {LEGAL_NAME}, {LEGAL_ID}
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
                  {P.pages} páginas e {P.chapters} capítulos, conferidos em {DZ_EDITION}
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
          <Author person={DZ_AUTHOR} />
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
      <TopBuy navId="dz-nav" label={navLabel} />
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
