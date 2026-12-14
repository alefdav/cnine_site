import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // As imagens já vão em webp no tamanho de uso; sem otimização sob demanda no Worker.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  // Fallback de disco dos PDFs (next dev e Vercel). No Worker eles vêm do R2 (lib/ebook-source.ts).
  outputFileTracingIncludes: {
    "/api/ebook/[slug]/download": ["./private/*.pdf.enc"],
  },
  // A série é vendida numa página só: as páginas avulsas e os obrigados avulsos vão para ela.
  async redirects() {
    const books = 'o-metodo|com-lovable|com-o-claude|colocando-no-ar|identificando-tendencias|memoria-obsidian-ia|biblioteca-de-prompts';
    return [
      { source: `/do-zero-ao-lancamento/:livro(${books})/obrigado`, destination: '/do-zero-ao-lancamento', statusCode: 301 },
      { source: `/do-zero-ao-lancamento/:livro(${books})`, destination: '/do-zero-ao-lancamento', statusCode: 301 },
    ];
  },
};

export default nextConfig;

// Em `next dev`, expõe os bindings do wrangler.jsonc (EBOOKS) via getCloudflareContext().
initOpenNextCloudflareForDev();
