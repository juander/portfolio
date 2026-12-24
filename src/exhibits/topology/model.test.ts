import { describe, expect, it } from 'vitest';
import { contentFor } from '../../content';

import {
  TALL,
  WIDE,
  actionOf,
  placeNodes,
  pointAlong,
  press,
  routeEdges,
  start,
  toggle,
  type Signup,
} from './model';

const { fitcoreTopology } = contentFor('pt');
const ids = new Set(fitcoreTopology.nodes.map(({ id }) => id));

it('todo evento sai de um nó existente e chega a nós existentes', () => {
  for (const { from, to } of fitcoreTopology.events) {
    expect(ids).toContain(from);
    expect(to.length).toBeGreaterThan(0);
    for (const target of to) expect(ids).toContain(target);
  }
});

it('recusa um evento que cita um nó inexistente', () => {
  const [event] = fitcoreTopology.events;
  const broken = { ...fitcoreTopology, events: [{ ...event!, to: ['fantasma'] }] };
  expect(() => routeEdges(broken, WIDE)).toThrow('fantasma');
});

describe.each([
  ['largo', WIDE],
  ['alto', TALL],
])('diagrama %s', (_, frame) => {
  const boxes = placeNodes(fitcoreTopology, frame);
  const edges = routeEdges(fitcoreTopology, frame);

  it('desenha todos os nós dentro da moldura e sem sobreposição', () => {
    expect(boxes).toHaveLength(fitcoreTopology.nodes.length);
    for (const [i, box] of boxes.entries()) {
      expect(box.x + frame.node.width).toBeLessThanOrEqual(frame.width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + frame.node.height).toBeLessThanOrEqual(frame.height);
      for (const other of boxes.slice(i + 1)) {
        const apart =
          Math.abs(box.x - other.x) >= frame.node.width || Math.abs(box.y - other.y) >= frame.node.height;
        expect(apart).toBe(true);
      }
    }
  });

  it('liga cada evento a cada consumidor por um caminho que não atravessa nenhum nó', () => {
    expect(edges).toHaveLength(fitcoreTopology.events.reduce((sum, { to }) => sum + to.length, 0));
    for (const { points } of edges) {
      for (let t = 0.02; t < 0.99; t += 0.02) {
        const { x, y } = pointAlong(points, t);
        const inside = boxes.some(
          (box) => x > box.x && x < box.x + frame.node.width && y > box.y && y < box.y + frame.node.height,
        );
        expect(inside).toBe(false);
      }
    }
  });
});

it('percorre o caminho do começo ao fim', () => {
  const path = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 30 },
  ];
  expect(pointAlong(path, 0)).toEqual({ x: 0, y: 0 });
  expect(pointAlong(path, 0.5)).toEqual({ x: 10, y: 10 });
  expect(pointAlong(path, 1)).toEqual({ x: 10, y: 30 });
});

describe('cadastro de um funcionário', () => {
  const last = (frames: Signup[]) => frames.at(-1)!;
  const down = (pattern: boolean) => last(press(start(pattern)));

  it('começa com tudo no ar, e o primeiro passo é derrubar a Análise', () => {
    expect(actionOf(start(false))).toBe('drop');
    expect(down(false)).toMatchObject({ analyticsUp: false, record: 'none' });
    expect(actionOf(down(false))).toBe('register');
  });

  it('na chamada direta, com a Análise fora, o cadastro falha depois de chamar um de cada vez', () => {
    const frames = press(down(false));
    expect(frames.map(({ finance, analytics }) => [finance, analytics])).toEqual([
      ['calling', 'idle'],
      ['got', 'calling'],
      ['got', 'silent'],
    ]);
    expect(last(frames).record).toBe('failed');
    expect(actionOf(last(frames))).toBe('register');
  });

  it('com o aviso publicado, salva antes de publicar e o cadastro termina com a cópia esperando', () => {
    const frames = press(down(true));
    expect(frames[0]).toMatchObject({ record: 'saved', finance: 'idle', analytics: 'idle' });
    expect(frames[1]).toMatchObject({ finance: 'queued', analytics: 'queued' });
    expect(last(frames)).toMatchObject({ record: 'saved', finance: 'got', analytics: 'queued' });
    expect(actionOf(last(frames))).toBe('restore');
  });

  it('religada, a Análise recebe o que esperava na fila, e resta recomeçar', () => {
    const frames = press(last(press(down(true))));
    expect(frames[0]).toMatchObject({ analyticsUp: true, analytics: 'queued' });
    expect(last(frames)).toMatchObject({ analytics: 'got', record: 'saved' });
    expect(actionOf(last(frames))).toBe('restart');
    expect(press(last(frames))).toEqual([start(false)]);
  });

  it('trocar de caminho limpa o cadastro e mantém a Análise como estava', () => {
    const failed = last(press(down(false)));
    expect(toggle(failed, true)).toEqual({ ...start(true), analyticsUp: false });
  });
});
