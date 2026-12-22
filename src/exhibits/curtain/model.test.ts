import { describe, expect, it } from 'vitest';
import {
  MAX_BEND,
  REST,
  STILL,
  drapeOf,
  isSettled,
  restingAt,
  step,
  clampTip,
  fold,
  follow,
  openTip,
  opensOnRelease,
  restTip,
  type Motion,
  type Point,
  type Size,
} from './model';

const size: Size = { width: 1000, height: 400 };

const area = (polygon: Point[]) =>
  Math.abs(
    polygon.reduce((sum, a, i) => {
      const b = polygon[(i + 1) % polygon.length]!;
      return sum + a.x * b.y - b.x * a.y;
    }, 0),
  ) / 2;

describe('dobra', () => {
  it('sem puxar, o tecido é o retângulo inteiro e não há avesso', () => {
    const { cloth, flap } = fold(size, { x: size.width, y: 0 });
    expect(area(cloth)).toBe(size.width * size.height);
    expect(flap).toEqual([]);
  });

  it('a orelha em repouso tira um triângulo e o devolve espelhado', () => {
    const { cloth, flap } = fold(size, restTip(size));
    expect(area(cloth)).toBeCloseTo(size.width * size.height - (REST * REST) / 2);
    expect(area(flap)).toBeCloseTo((REST * REST) / 2);
  });

  it('a ponta do avesso é a própria ponta puxada', () => {
    const tip = { x: 700, y: 180 };
    const { flap } = fold(size, tip);
    expect(Math.min(...flap.map((point) => Math.hypot(point.x - tip.x, point.y - tip.y)))).toBeLessThan(0.01);
  });

  it('o tecido nunca sai do próprio retângulo quando a dobra cede', () => {
    for (const tip of [restTip(size), { x: 600, y: 300 }, { x: -200, y: 700 }, { x: 500, y: 20 }]) {
      for (const { x, y } of fold(size, tip, { sag: 10, trail: { x: 400, y: -300 }, wave: 14, phase: 2 })
        .cloth) {
        expect(x).toBeGreaterThanOrEqual(-MAX_BEND);
        expect(x).toBeLessThanOrEqual(size.width + MAX_BEND);
        expect(y).toBeGreaterThanOrEqual(-MAX_BEND);
        expect(y).toBeLessThanOrEqual(size.height + MAX_BEND);
      }
    }
  });

  it.each([
    [
      { width: 1440, height: 420 },
      { width: 520, height: 300 },
    ],
    [
      { width: 390, height: 700 },
      { width: 390, height: 330 },
    ],
  ])('aberta em %o, tudo o que precisa aparecer fica descoberto', (surface, revealed) => {
    const tip = openTip(surface, revealed);
    const corner = { x: surface.width - revealed.width, y: revealed.height };
    const toCorner = Math.hypot(corner.x - surface.width, corner.y);
    expect(toCorner).toBeLessThan(Math.hypot(corner.x - tip.x, corner.y - tip.y));
  });
});

describe('pano', () => {
  const target = { x: 500, y: 300 };
  const pull = () => {
    let fabric = restingAt(restTip(size));
    const frames = [fabric];
    for (let i = 0; i < 180; i++) frames.push((fabric = step(fabric, target, 1 / 60, false)));
    return frames;
  };

  it('o corpo fica para trás da ponta, ondula e depois assenta', () => {
    const moving = drapeOf(size, pull()[12]!);
    expect(moving.trail.x).toBeGreaterThan(20);
    expect(moving.wave).toBeGreaterThan(1);
    const last = pull().at(-1)!;
    expect(isSettled(last, target)).toBe(true);
    expect(Math.abs(drapeOf(size, last).wave)).toBeLessThan(0.3);
  });

  it('a borda muda sem salto de um quadro para o outro', () => {
    const edges = pull().map((fabric) =>
      fold(size, { x: fabric.x.value, y: fabric.y.value }, drapeOf(size, fabric)),
    );
    for (let i = 2; i < edges.length; i++) {
      const [before, after] = [edges[i - 1]!.pleats, edges[i]!.pleats];
      after.forEach((pleat, j) => {
        expect(
          Math.hypot(pleat.control.x - before[j]!.control.x, pleat.control.y - before[j]!.control.y),
        ).toBeLessThan(30);
      });
    }
  });

  it('parado, não há atraso nem ondulação', () => {
    expect(drapeOf(size, restingAt(restTip(size)))).toEqual({ ...STILL, sag: 0 });
  });
});

describe('soltar a ponta', () => {
  it('volta se mal saiu do lugar e abre com um puxão para baixo e para a esquerda', () => {
    expect(opensOnRelease(false, { x: -40, y: 30 })).toBe(false);
    expect(opensOnRelease(false, { x: -150, y: 90 })).toBe(true);
  });

  it('aberta, fecha quando a mão volta na direção do canto', () => {
    expect(opensOnRelease(true, { x: 30, y: -20 })).toBe(true);
    expect(opensOnRelease(true, { x: 200, y: 0 })).toBe(false);
  });

  it('a ponta não passa do canto para fora', () => {
    expect(clampTip(size, { x: 4000, y: -90 })).toEqual({ x: size.width - REST, y: REST / 2 });
  });
});

describe('mola', () => {
  const run = (steps: number) => {
    let motion: Motion = { value: 0, speed: 0 };
    const seen = [motion.value];
    for (let i = 0; i < steps; i++) {
      motion = follow(motion, 100, 1 / steps, 14);
      seen.push(motion.value);
    }
    return seen;
  };

  it('chega sem passar do alvo e sem salto', () => {
    const seen = run(60);
    expect(seen.at(-1)).toBeCloseTo(100, 2);
    expect(Math.max(...seen)).toBeLessThanOrEqual(100);
    expect(Math.max(...seen.slice(1).map((value, i) => value - seen[i]!))).toBeLessThan(10);
  });

  it('não depende da taxa de quadros', () => {
    expect(run(30).at(-1)).toBeCloseTo(run(144).at(-1)!, 8);
  });
});
