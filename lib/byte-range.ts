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
