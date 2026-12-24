/**
 * A boca do túnel do convite: retângulos concêntricos que levam ao ponto de fuga e marcas (pedidos) que
 * entram pelas paredes. Coordenadas em fração da caixa, para o servidor e o canvas desenharem igual.
 */
export const VANISH = { x: 0.5, y: 0.46 };
const DEPTH = 10;
/** Quanto cada quadro encolhe em relação ao anterior. */
const RATIO = 0.76;
/** Fração do túnel que uma marca percorre por segundo. */
const SPEED = 0.085;
const MARK = 12;

export interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
  alpha: number;
}

/** Onde o túnel termina: um ponto no convite, uma parede com texto na entrada da noite. */
export type Far = Pick<Frame, 'left' | 'top' | 'width' | 'height'>;

const POINT: Far = { left: VANISH.x, top: VANISH.y, width: 0, height: 0 };

export interface Mark {
  x: number;
  y: number;
  /** Lado do quadrado, em pixels de CSS. */
  size: number;
  alpha: number;
}

const scaleAt = (depth: number) => RATIO ** depth;

/** Ponto da boca visto a uma profundidade: vai em direção ao mesmo ponto do fundo. */
const project = (x: number, y: number, scale: number, far: Far) => {
  const end = { x: far.left + x * far.width, y: far.top + y * far.height };
  return { x: end.x + (x - end.x) * scale, y: end.y + (y - end.y) * scale };
};

const fraction = (value: number) => value - Math.floor(value);

/** `advance` entre 0 e 1 traz cada quadro um passo para perto; o resultado repete a cada inteiro. */
export function frames(advance: number, far: Far = POINT): Frame[] {
  const step = fraction(advance);
  return Array.from({ length: DEPTH }, (_, i) => {
    const depth = i + 1 - step;
    const scale = scaleAt(depth);
    const { x, y } = project(0, 0, scale, far);
    const end = project(1, 1, scale, far);
    // O quadro mais próximo some ao chegar à boca e o mais fundo nasce aos poucos.
    const arriving = Math.min(depth, 1);
    const leaving = Math.min(DEPTH - depth, 1);
    return {
      left: x,
      top: y,
      width: end.x - x,
      height: end.y - y,
      alpha: (0.14 + 0.5 * scale) * arriving * leaving,
    };
  });
}

/** A maioria anda no chão; o resto se divide entre as paredes e o teto. */
function wall(index: number, lane: number): [number, number] {
  const slot = index % 10;
  if (slot < 5) return [lane, 1];
  if (slot < 7) return [0, lane];
  if (slot < 9) return [1, lane];
  return [lane, 0];
}

export function marks(time: number, count: number, far: Far = POINT): Mark[] {
  return Array.from({ length: count }, (_, i) => {
    // Sequências irracionais espalham sem sorteio: o mesmo instante dá sempre o mesmo desenho.
    const lane = 0.04 + 0.92 * fraction(i * 0.618034);
    const speed = SPEED * (0.75 + 0.5 * fraction(i * 0.445042));
    const travel = fraction(i * 0.754878 + time * speed);
    const scale = scaleAt(travel * DEPTH);
    const { x, y } = project(...wall(i, lane), scale, far);
    const alpha = Math.min(1, travel * 9, (1 - travel) * 6) * (0.45 + 0.55 * Math.sqrt(scale));
    return { x, y, size: 1.4 + MARK * scale, alpha };
  });
}
