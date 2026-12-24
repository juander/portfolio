import { describe as group, expect, it } from 'vitest';
import type { Flow } from '../../lib/flow';
import {
  TRANSITION,
  combinations,
  evaluate,
  gatesFor,
  locate,
  neighbours,
  paceAt,
  settledFlow,
  stations,
  type DecisionId,
  type Layout,
} from './model';

/*
  Conferência do desenho contra a frase, usada por drawing.stacked.test.ts e drawing.wide.test.ts. São dois
  arquivos para rodarem em paralelo: cada largura simula as 42 combinações e as 192 trocas entre elas.
*/

const nameOf = (spent: readonly DecisionId[]) => spent.join(' + ') || 'nada';

const GUTTER = 24;

function layoutFor(width: number, stacked: boolean, lanes: number): Layout {
  const column = (width - 4 * GUTTER) / stations.length;
  return {
    width,
    stacked,
    lanes,
    rows: stations.map((_, i) =>
      stacked
        ? { left: 0, right: width, top: i * 120 }
        : { left: i * (column + GUTTER), right: i * (column + GUTTER) + column, top: 0 },
    ),
  };
}

/** As etapas do gargalo têm, cada uma, mais marcas à vista na sua faixa do que qualquer outra. */
function queuesMatch(flow: Flow, layout: Layout, jams: readonly number[]): boolean {
  const seen = stations.map(() => 0);
  for (const position of flow.position) {
    const { x, row } = locate(layout, position);
    const index = layout.stacked ? row : layout.rows.findIndex(({ left, right }) => x >= left && x < right);
    if (index >= 0 && x >= 0) seen[index] = (seen[index] ?? 0) + 1;
  }
  const least = Math.min(...jams.map((index) => seen[index] ?? 0));
  return seen.every((marks, index) => jams.includes(index) || marks < least);
}

export function checkDrawing(widths: readonly number[], stacked: boolean, lanes: number): void {
  group.each(widths)('desenho da bancada em %i px', (width) => {
    const layout = layoutFor(width, stacked, lanes);
    // Acomodar a fila é a parte cara: cada combinação é acomodada uma vez e segue para as trocas.
    const flows = new Map<readonly DecisionId[], Flow>();
    const flowOf = (spent: readonly DecisionId[]) => {
      const flow = flows.get(spent) ?? settledFlow(layout, evaluate(spent).capacities);
      flows.set(spent, flow);
      return flow;
    };

    it('nas 42 combinações, a maior fila está no gargalo da frase', () => {
      for (const spent of combinations)
        expect(queuesMatch(flowOf(spent), layout, evaluate(spent).jams), nameOf(spent)).toBe(true);
    });

    it.each([0, 1, 2])(
      `com %i gastas, gastar outra e devolvê-la move a fila em até ${TRANSITION} segundos`,
      (tokens) => {
        for (const spent of combinations.filter(({ length }) => length === tokens)) {
          const flow = flowOf(spent);
          const goTo = (next: readonly DecisionId[]) => {
            const { capacities, jams } = evaluate(next);
            for (let time = 0; time < TRANSITION; time += 1 / 30)
              flow.advance(gatesFor(layout, capacities, flow), paceAt(layout, time) / 30);
            expect(queuesMatch(flow, layout, jams), `de ${nameOf(spent)}, em ${nameOf(next)}`).toBe(true);
          };
          for (const next of neighbours(spent).filter(({ length }) => length > tokens)) {
            goTo(next);
            goTo(spent);
          }
        }
      },
    );
  });
}
