/*
 * Geometria de um tecido preso em três lados e puxado pelo canto superior direito. Sem DOM.
 * A dobra é a mediatriz entre o canto e a ponta puxada: o que fica do lado do canto levanta,
 * revela o que está atrás e reaparece espelhado sobre o resto, como o avesso do pano.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Pleat {
  from: Point;
  control: Point;
  to: Point;
}

export interface Fold {
  /** Parte do tecido que continua no lugar. */
  cloth: Point[];
  /** Avesso dobrado sobre o tecido. Vazio quando nada foi puxado. */
  flap: Point[];
  /** Vincos que partem da ponta. */
  pleats: Pleat[];
}

/** Lado da orelha dobrada em repouso e com o ponteiro ou o foco sobre ela. */
export const REST = 36;
export const LIFT = 52;

const SAMPLES = 24;
/** Onde cada vinco chega na dobra e que trecho dele aparece. */
const PLEATS = [
  { at: 0.16, from: 0.2, to: 0.7 },
  { at: 0.33, from: 0.1, to: 0.92 },
  { at: 0.5, from: 0.24, to: 0.8 },
  { at: 0.68, from: 0.08, to: 0.88 },
  { at: 0.84, from: 0.18, to: 0.66 },
];
const EPSILON = 0.01;

const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** Corta o polígono pelo semiplano em que `side` é negativo ou nulo (Sutherland–Hodgman). */
function clip(polygon: readonly Point[], side: (point: Point) => number): Point[] {
  return polygon.flatMap((from, index) => {
    const to = polygon[(index + 1) % polygon.length] as Point;
    const [a, b] = [side(from), side(to)];
    const kept = a <= 0 ? [from] : [];
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) kept.push(lerp(from, to, a / (a - b)));
    return kept;
  });
}

/** Como o pano está cedendo num instante. */
export interface Drape {
  /** Barriga das bordas, em px. */
  sag: number;
  /** Para onde as bordas ficaram, em relação à ponta: o atraso do pano. */
  trail: Point;
  /** Altura da ondulação, em px, e posição dela ao longo da borda, em radianos. */
  wave: number;
  phase: number;
}

export const STILL: Drape = { sag: 0, trail: { x: 0, y: 0 }, wave: 0, phase: 0 };

/** Nenhuma borda se afasta mais que isto da reta. */
export const MAX_BEND = 32;

const within = (value: number, limit: number) => Math.min(Math.max(value, -limit), limit);

export function fold({ width, height }: Size, tip: Point, drape: Drape = STILL): Fold {
  const corner = { x: width, y: 0 };
  const rect = [{ x: 0, y: 0 }, corner, { x: width, y: height }, { x: 0, y: height }];
  const distance = Math.hypot(corner.x - tip.x, corner.y - tip.y);
  if (distance < 1) return { cloth: rect, flap: [], pleats: [] };

  const normal = { x: (corner.x - tip.x) / distance, y: (corner.y - tip.y) / distance };
  const tangent = { x: -normal.y, y: normal.x };
  const middle = lerp(corner, tip, 0.5);
  /** Distância até a dobra, positiva do lado do canto. */
  const side = ({ x, y }: Point) => (x - middle.x) * normal.x + (y - middle.y) * normal.y;
  const onFold = (point: Point) => Math.abs(side(point)) < EPSILON;
  const along = ({ x, y }: Point) => x * tangent.x + y * tangent.y;
  const limit = Math.min(MAX_BEND, distance / 8);
  const drag = drape.trail.x * normal.x + drape.trail.y * normal.y;
  const sway = drape.trail.x * tangent.x + drape.trail.y * tangent.y;

  /**
   * Ponto da dobra em `t`, sempre contado no mesmo sentido, para o tecido e o avesso coincidirem.
   * As pontas ficam presas; o meio cede, atrasa e ondula.
   */
  const creaseAt = (from: Point, to: Point, t: number): Point => {
    const [a, b] = along(from) <= along(to) ? [from, to] : [to, from];
    const offset = within(
      Math.sin(Math.PI * t) *
        (drape.sag + drag * 0.25 + (sway * 0.12 + drape.wave) * Math.sin(3 * Math.PI * t - drape.phase)),
      limit,
    );
    const point = lerp(a, b, t);
    return { x: point.x + normal.x * offset, y: point.y + normal.y * offset };
  };

  /** Borda solta do avesso: pende para baixo, fica para trás e ondula. */
  const hemAt = (from: Point, to: Point, t: number): Point => {
    const point = lerp(from, to, t);
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const across = { x: (from.y - to.y) / length, y: (to.x - from.x) / length };
    const ripple = drape.wave * 0.7 * Math.sin(2 * Math.PI * t + drape.phase);
    const belly = Math.sin(Math.PI * t);
    return {
      x: point.x + belly * within(drape.trail.x * 0.2 + across.x * ripple, limit),
      y: point.y + belly * within(drape.sag + drape.trail.y * 0.2 + across.y * ripple, limit),
    };
  };

  /** Troca cada aresta pela curva dela; `reverse` diz que a aresta corre contra o sentido da dobra. */
  const curve = (polygon: readonly Point[], freeEdges: boolean): Point[] =>
    polygon.flatMap((from, index) => {
      const to = polygon[(index + 1) % polygon.length] as Point;
      const creased = onFold(from) && onFold(to);
      if (!creased && !freeEdges) return [from];
      const reverse = along(from) > along(to);
      return Array.from({ length: SAMPLES }, (_, i) =>
        creased ? creaseAt(from, to, reverse ? 1 - i / SAMPLES : i / SAMPLES) : hemAt(from, to, i / SAMPLES),
      );
    });

  const cloth = clip(rect, side);
  const lifted = clip(rect, (point) => -side(point));
  const mirrored = lifted.map((point) => {
    const twice = 2 * side(point);
    return { x: point.x - twice * normal.x, y: point.y - twice * normal.y };
  });

  const creased = mirrored.filter(onFold);
  const [start, end] = [creased[0], creased[1]];
  const reach = Math.min(distance / 2, MAX_BEND);
  const pleats =
    start && end
      ? PLEATS.map(({ at, from, to }, index) => {
          const foot = creaseAt(start, end, at);
          const a = lerp(tip, foot, from);
          // Na orelha quase fechada não cabe vinco: eles crescem junto com o puxão, sem aparecer de repente.
          const b = lerp(a, lerp(tip, foot, to), Math.min(Math.max((distance - 70) / 160, 0), 1));
          const half = lerp(a, b, 0.5);
          const bulge = within(
            reach * 0.25 * Math.sin(index * 2.4 + distance / 90) +
              drape.wave * Math.sin(index * 1.7 - drape.phase) +
              sway * 0.15,
            limit,
          );
          return {
            from: a,
            control: { x: half.x + tangent.x * bulge, y: half.y + tangent.y * bulge },
            to: b,
          };
        })
      : [];

  return { cloth: curve(cloth, false), flap: curve(mirrored, true), pleats };
}

/**
 * Ponta com a cortina aberta: a dobra, a 45 graus, passa além do canto de baixo do que precisa
 * aparecer, medido a partir do canto superior direito.
 */
export function openTip({ width }: Size, revealed: Size, slack = 32): Point {
  const leg = revealed.width + revealed.height + slack;
  return { x: width - leg, y: leg };
}

export const restTip = ({ width }: Size, side = REST): Point => ({ x: width - side, y: side });

/** A ponta só sai de dentro do pano para baixo e para a esquerda. */
export const clampTip = ({ width }: Size, { x, y }: Point): Point => ({
  x: Math.min(Math.max(x, -width), width - REST),
  y: Math.max(y, REST / 2),
});

/** Quanto a mão precisa andar para a cortina mudar de estado. */
export const PULL = 150;

/**
 * Ao soltar, um puxão curto basta: para baixo e para a esquerda abre, de volta ao canto fecha. Vale o
 * caminho da mão, porque aberta a ponta fica fora da peça.
 */
export function opensOnRelease(wasOpen: boolean, moved: Point): boolean {
  const pulled = moved.y - moved.x;
  return wasOpen ? pulled > -PULL : pulled > PULL;
}

export interface Motion {
  value: number;
  speed: number;
}

/** Mola com amortecimento crítico: assenta sem passar do ponto e não depende da taxa de quadros. */
export function follow({ value, speed }: Motion, target: number, dt: number, stiffness: number): Motion {
  const offset = value - target;
  const drift = speed + stiffness * offset;
  const decay = Math.exp(-stiffness * dt);
  return {
    value: target + (offset + drift * dt) * decay,
    speed: (speed - stiffness * drift * dt) * decay,
  };
}

/** A ponta e o que o pano faz atrás dela. */
export interface Fabric {
  x: Motion;
  y: Motion;
  /** Segue a ponta com mais atraso que ela segue o ponteiro. */
  trailX: Motion;
  trailY: Motion;
  wave: Motion;
  phase: number;
}

/** Rigidez das molas: a ponta presa ao ponteiro, a ponta solta, o corpo do pano e a ondulação. */
const HELD = 20;
const LOOSE = 10;
const BODY = 8;
const RIPPLE = 6;

const at = (value: number): Motion => ({ value, speed: 0 });

export const restingAt = ({ x, y }: Point, phase = 0): Fabric => ({
  x: at(x),
  y: at(y),
  trailX: at(x),
  trailY: at(y),
  wave: at(0),
  phase,
});

export function step(fabric: Fabric, target: Point, dt: number, held: boolean): Fabric {
  const x = follow(fabric.x, target.x, dt, held ? HELD : LOOSE);
  const y = follow(fabric.y, target.y, dt, held ? HELD : LOOSE);
  const speed = Math.hypot(x.speed, y.speed);
  return {
    x,
    y,
    trailX: follow(fabric.trailX, x.value, dt, BODY),
    trailY: follow(fabric.trailY, y.value, dt, BODY),
    wave: follow(fabric.wave, Math.min(14, speed / 70), dt, RIPPLE),
    // A ondulação corre com o caminho percorrido, não com o relógio: parada a mão, ela não treme.
    phase: fabric.phase + Math.hypot(x.value - fabric.x.value, y.value - fabric.y.value) / 70,
  };
}

export function isSettled({ x, y, trailX, trailY, wave }: Fabric, target: Point): boolean {
  return (
    Math.hypot(x.value - target.x, y.value - target.y) < 0.3 &&
    Math.hypot(trailX.value - target.x, trailY.value - target.y) < 1 &&
    Math.hypot(x.speed, y.speed) < 3 &&
    Math.abs(wave.value) < 0.3
  );
}

export const drapeOf = (size: Size, { x, y, trailX, trailY, wave, phase }: Fabric): Drape => ({
  sag: Math.min(10, Math.max(0, size.width - x.value - REST) / 36),
  trail: { x: trailX.value - x.value, y: trailY.value - y.value },
  wave: wave.value,
  phase,
});
