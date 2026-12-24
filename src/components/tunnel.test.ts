import { describe, expect, it } from 'vitest';
import { VANISH, frames, marks } from './tunnel';

const inside = (value: number) => value >= 0 && value <= 1;

describe('túnel do convite', () => {
  it('os quadros são concêntricos: cada um cabe no anterior, até o ponto de fuga', () => {
    const all = frames(0);
    expect(all.length).toBeGreaterThan(6);
    all.slice(1).forEach((frame, i) => {
      const outer = all[i]!;
      expect(frame.left).toBeGreaterThan(outer.left);
      expect(frame.top).toBeGreaterThan(outer.top);
      expect(frame.left + frame.width).toBeLessThan(outer.left + outer.width);
      expect(frame.top + frame.height).toBeLessThan(outer.top + outer.height);
    });
    const far = all.at(-1)!;
    expect(far.left).toBeLessThan(VANISH.x);
    expect(far.left + far.width).toBeGreaterThan(VANISH.x);
  });

  it('avançar aproxima os quadros sem tirar nenhum da boca', () => {
    const still = frames(0);
    const closer = frames(0.5);
    expect(closer[2]!.width).toBeGreaterThan(still[2]!.width);
    closer.forEach(({ left, top, width, height }) => {
      expect([left, top, left + width, top + height].every(inside)).toBe(true);
    });
  });

  it('o desenho é sempre o mesmo para o mesmo instante, dentro da boca', () => {
    expect(marks(3, 80)).toEqual(marks(3, 80));
    marks(7.3, 200).forEach(({ x, y, size, alpha }) => {
      expect([x, y, alpha].every(inside)).toBe(true);
      expect(size).toBeGreaterThan(0);
    });
  });

  it('com o tempo, as marcas entram: ficam menores e mais perto do ponto de fuga', () => {
    const before = marks(0, 60);
    const after = marks(0.2, 60);
    const distance = ({ x, y }: { x: number; y: number }) => Math.hypot(x - VANISH.x, y - VANISH.y);
    const moved = after.filter((mark, i) => mark.size < before[i]!.size);
    // Só quem chegou ao fundo recomeça na boca.
    expect(moved.length).toBeGreaterThan(50);
    after.forEach((mark, i) => {
      if (mark.size < before[i]!.size) expect(distance(mark)).toBeLessThan(distance(before[i]!));
    });
  });
});
