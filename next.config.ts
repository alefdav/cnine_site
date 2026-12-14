import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  // Os PDFs cifrados dos guias são lidos em tempo de execução: precisam ir junto com a função que os entrega.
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
