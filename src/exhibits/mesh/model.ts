/** Distância entre as marcas e alcance do ponteiro, em pixels. */
export const SPACING = 32;
export const RADIUS = 150;
/** Quanto uma marca foge, no máximo. */
export const PUSH = 14;

/** Onde a marca é desenhada: para longe do ponteiro, mais forte de perto e nada fora do alcance. */
export function pushed(x: number, y: number, px: number, py: number, strength: number): [number, number] {
  const dx = x - px;
  const dy = y - py;
  const distance = Math.hypot(dx, dy);
  if (distance === 0 || distance >= RADIUS) return [x, y];
  const near = 1 - distance / RADIUS;
  const shift = (PUSH * near * near * strength) / distance;
  return [x + dx * shift, y + dy * shift];
}
