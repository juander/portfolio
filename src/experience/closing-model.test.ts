import { describe, expect, it } from 'vitest';
import {
  buildShareHash,
  keyMomentsOf,
  nodeOfCause,
  nodeOfLoss,
  parseShareHash,
  timelineOf,
} from './closing-model';
import { drawingOf } from './board';
import { encode, reportOf, type Choices } from './model';

const HELD: Choices = {
  machine: ['replicas'],
  database: ['cache'],
  payment: ['breaker'],
  charge: ['key'],
  network: ['refuse'],
  door: ['waiting'],
};

const DEGRADED: Choices = {
  machine: ['replicas'],
  database: ['cache'],
  payment: ['queue'],
  charge: ['key'],
  network: ['quota'],
  door: ['open'],
};

const FELL: Choices = {
  machine: ['bigger'],
  database: ['connections'],
  payment: ['retry'],
  charge: ['key'],
  network: ['both'],
  door: ['open'],
};

const SCALED_FELL: Choices = {
  machine: ['replicas'],
  database: ['connections'],
  payment: ['queue'],
  charge: ['key', 'saga'],
  network: ['quota'],
  door: ['machines'],
};

describe('parseShareHash e buildShareHash', () => {
  it('codifica e decodifica um link completo ida e volta', () => {
    const hash = buildShareHash(HELD);
    expect(hash).toBe(`#n=${encode(HELD)}`);
    const parsed = parseShareHash(hash);
    expect(parsed.status).toBe('valid');
    if (parsed.status === 'valid') {
      expect(parsed.choices).toEqual(HELD);
      expect(parsed.code).toBe(encode(HELD));
    }
  });

  it('devolve none quando não há hash #n=', () => {
    expect(parseShareHash('')).toEqual({ status: 'none' });
    expect(parseShareHash('#conteudo')).toEqual({ status: 'none' });
  });

  it('devolve invalid para hash corrompido, vazio ou incompleto', () => {
    expect(parseShareHash('#n=')).toEqual({ status: 'invalid' });
    expect(parseShareHash('#n=invalido')).toEqual({ status: 'invalid' });
    // Escolha incompleta (só 14h): não serve para abrir relatório.
    const partial = encode({ machine: ['replicas'] });
    expect(parseShareHash(`#n=${partial}`)).toEqual({ status: 'invalid' });
  });
});

describe('timelineOf', () => {
  it.each([
    ['aguentou', HELD, 'held'],
    ['degradou', DEGRADED, 'degraded'],
    ['caiu (retry storm)', FELL, 'fell'],
    ['caiu (mais máquinas)', SCALED_FELL, 'fell'],
  ] as const)(
    'dura entre 35 e 45 s, com 3,5 a 4 s por evento e 6 s no que cedeu, e aponta nós existentes (%s)',
    (_label, choices, expected) => {
      const report = reportOf(choices);
      expect(report.outcome).toBe(expected);
      const timeline = timelineOf(choices, report);

      expect(timeline.steps).toHaveLength(30);
      expect(timeline.totalSeconds).toBeGreaterThanOrEqual(35);
      expect(timeline.totalSeconds).toBeLessThanOrEqual(45);
      for (const step of timeline.steps.filter(({ event }) => event)) {
        expect(step.seconds).toBeGreaterThanOrEqual(3.5);
        expect(step.seconds).toBeLessThanOrEqual(step.event?.kind === 'collapse' ? 6 : 4);
      }

      const present = new Set(drawingOf(choices, 'network').nodes.map(({ id }) => id));
      for (const step of timeline.steps) {
        if (step.event) {
          expect(present.has(step.event.target)).toBe(true);
          for (const rel of step.event.related) expect(present.has(rel)).toBe(true);
        }
      }

      if (expected === 'fell') {
        expect(timeline.collapseMinute).not.toBeNull();
        expect(timeline.collapseNode).not.toBeNull();
        expect(present.has(timeline.collapseNode!)).toBe(true);
      } else {
        expect(timeline.collapseMinute).toBeNull();
        expect(timeline.collapseNode).toBeNull();
      }
    },
  );

  it('inclui os eventos esperados nos minutos certos (provedor, cache, rede, máquina)', () => {
    const report = reportOf(HELD);
    const timeline = timelineOf(HELD, report);
    expect(timeline.steps[3]?.event?.kind).toBe('slow');
    expect(timeline.steps[3]?.event?.target).toBe('payment');
    expect(timeline.steps[5]?.event?.kind).toBe('expired');
    expect(timeline.steps[5]?.event?.target).toBe('cache');
    expect(timeline.steps[6]?.event?.kind).toBe('split');
    expect(timeline.steps[6]?.event?.target).toBe('far-app');
    expect(timeline.steps[14]?.event?.kind).toBe('lost');
    expect(timeline.steps[14]?.event?.target).toBe('app');
  });

  it('keyMomentsOf devolve início, eventos e fim em ordem crescente', () => {
    const report = reportOf(HELD);
    const timeline = timelineOf(HELD, report);
    const moments = keyMomentsOf(timeline, report);
    expect(moments[0]?.minute.minute).toBe(0);
    expect(moments.at(-1)?.minute.minute).toBe(29);
    const kinds = moments.map((m) => m.event?.kind).filter(Boolean);
    expect(kinds).toContain('slow');
    expect(kinds).toContain('expired');
    expect(kinds).toContain('split');
    expect(kinds).toContain('lost');
  });

  it('nodeOfLoss e nodeOfCause sempre apontam para nós presentes no desenho', () => {
    for (const choices of [HELD, DEGRADED, FELL, SCALED_FELL]) {
      const report = reportOf(choices);
      const present = new Set(drawingOf(choices, 'network').nodes.map(({ id }) => id));
      for (const cause of report.causes) {
        expect(present.has(nodeOfCause(cause, choices))).toBe(true);
      }
      for (const m of report.minutes) {
        if (m.strain) expect(present.has(nodeOfLoss(m.strain, choices))).toBe(true);
      }
    }
  });
});
