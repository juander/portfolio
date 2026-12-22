import { describe, expect, it } from 'vitest';
import { contentFor } from '../../content';

import { TALL, WIDE, placeNodes, pointAlong, routeEdges } from './model';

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
