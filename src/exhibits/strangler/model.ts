export const PARTS = 8;
export const INITIAL = 3;

export type Home = 'legado' | 'novo';

/** A migração segue a ordem das partes: quem já saiu do legado atende sozinho. */
export function homeOf(part: number, migrated: number): Home {
  return part < migrated ? 'novo' : 'legado';
}

/* Desenho. As medidas são frações da cena, as mesmas do CSS. */

export const LANES_PER_PART = 3;
const GATE = 0.16;
const GATE_END = 0.19;
/** Onde cada dono recebe o pedido: um pouco depois da borda do bloco. */
export const DESTINATION: Record<Home, number> = { legado: 0.5, novo: 0.86 };

/**
 * Altura em que a marca aparece, ou nada quando ela está atrás da fachada ou já foi entregue. Antes da
 * fachada há uma entrada só, estreita; depois dela cada pedido segue para o dono da sua parte.
 */
export function heightOfMark(x: number, lane: number, migrated: number): number | null {
  const home = homeOf(Math.floor(lane / LANES_PER_PART), migrated);
  if (x > DESTINATION[home] || (x > GATE && x < GATE_END)) return null;
  const spread = x < GATE ? 0.3 : 1;
  return ((lane + 0.5) / (PARTS * LANES_PER_PART) - 0.5) * spread + 0.5;
}
