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
