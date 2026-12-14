// eslint-disable-next-line @typescript-eslint/ban-ts-comment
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
  const asset = await env.ASSETS!.fetch(new Request(request.url, { method: 'GET' }));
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
