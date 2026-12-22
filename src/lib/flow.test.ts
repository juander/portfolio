import { describe, expect, it } from 'vitest';
import { Flow, type Gate } from './flow';

const config = { lanes: 6, marksPerLane: 20, speed: 100, pitch: 5, start: -50, end: 400 };
const gates: Gate[] = [
  { at: 100, rate: 60 },
  { at: 200, rate: 10 },
  { at: 300, rate: 60 },
];

const heading = (flow: Flow, gate: number) => [...flow.next].filter((next) => next === gate).length;

describe('Flow', () => {
  it('aceita uma peça oculta, sem nenhuma marca', () => {
    const flow = new Flow({ ...config, lanes: 0 }, gates);
    flow.advance(gates, 1);
    expect(flow.count).toBe(0);
  });

  it('acumula as marcas antes da passagem mais lenta', () => {
    const flow = new Flow(config, gates);
    flow.advance(gates, 30);
    expect(heading(flow, 1)).toBeGreaterThan(flow.count * 0.6);
  });

  it('muda a fila de lugar quando o gargalo muda', () => {
    const flow = new Flow(config, gates);
    flow.advance(gates, 30);
    const moved = [gates[0]!, { at: 200, rate: 60 }, { at: 300, rate: 10 }];
    flow.advance(moved, 30);
    expect(heading(flow, 2)).toBeGreaterThan(heading(flow, 1));
  });

  it('nunca deixa uma marca atravessar uma passagem fechada nem encostar na da frente', () => {
    const closed = [{ at: 100, rate: 0 }];
    const flow = new Flow(config, closed);
    flow.advance(closed, 60);
    expect(new Set([...flow.position].map((x, mark) => `${flow.laneOf(mark)}:${x.toFixed(3)}`)).size).toBe(
      flow.count,
    );
    for (let mark = 0; mark < flow.count; mark++) {
      expect(flow.position[mark]).toBeLessThanOrEqual(100);
      const leader = flow.position[(mark - config.lanes + flow.count) % flow.count]!;
      const distance = leader - flow.position[mark]!;
      if (distance > 0) expect(distance).toBeGreaterThan(config.pitch - 1e-6);
    }
  });

  it('mantém a distância quando a passagem recua sobre a fila', () => {
    const flow = new Flow(config, gates);
    flow.advance(gates, 30);
    const pulled = [gates[0]!, { at: 150, rate: 10 }, gates[2]!];
    flow.advance(pulled, 1);
    const places = [...flow.position].map((x, mark) => `${flow.laneOf(mark)}:${x.toFixed(3)}`);
    expect(new Set(places).size).toBe(flow.count);
  });

  it.each([1, 5, 14, 20, 24, 97, 100, 101, 103, 202, 303])(
    'com %i marcas por faixa, só a passagem lenta forma fila',
    (marksPerLane) => {
      const end = 4 * marksPerLane + 100;
      const flowConfig = { lanes: 6, marksPerLane, speed: end / 4, pitch: 1, start: 0, end };
      const passages = [
        { at: end * 0.25, rate: 1e6 },
        { at: end * 0.5, rate: (6 * marksPerLane) / 20 },
        { at: end * 0.75, rate: 1e6 },
      ];
      const flow = new Flow(flowConfig, passages);
      flow.advance(passages, 60);
      expect(heading(flow, 1)).toBeGreaterThan(flow.count * 0.6);
    },
  );

  it('é determinístico', () => {
    const [a, b] = [new Flow(config, gates), new Flow(config, gates)];
    a.advance(gates, 5);
    b.advance(gates, 5);
    expect([...a.position]).toEqual([...b.position]);
  });
});
