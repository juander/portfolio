import { Flow, type Gate } from '../../lib/flow';

export type StationId = 'pedido' | 'regra' | 'codigo' | 'revisao' | 'producao';

/** Linha de trabalho com cinco etapas. As unidades são pedidos por semana. */
export interface Station {
  id: StationId;
  capacity: number;
}

export const DEMAND = 9;
export const BOOST = 5;
/** Maior capacidade possível: é ela que ocupa a largura toda reservada para um bloco. */
export const MAX_CAPACITY = 15;

export const stations: Station[] = [
  { id: 'pedido', capacity: 10 },
  { id: 'regra', capacity: 4 },
  { id: 'codigo', capacity: 9 },
  { id: 'revisao', capacity: 6 },
  { id: 'producao', capacity: 10 },
];

export interface LineState {
  reinforced: number | null;
  capacities: number[];
  throughput: number;
  bottleneck: number;
  /** Quanto a fila antes de cada etapa cresce por semana. */
  growth: number[];
}

export function evaluate(reinforced: number | null): LineState {
  const capacities = stations.map(({ capacity }, index) => capacity + (index === reinforced ? BOOST : 0));
  let arriving = DEMAND;
  const growth = capacities.map((capacity) => {
    const leaving = Math.min(arriving, capacity);
    const waiting = arriving - leaving;
    arriving = leaving;
    return waiting;
  });
  return {
    reinforced,
    capacities,
    throughput: arriving,
    bottleneck: capacities.indexOf(Math.min(...capacities)),
    growth,
  };
}

/* Desenho. As medidas são em px, relativas à área da linha. */

export const MARK = 5;
export const PITCH = 9;
/** Parte da etapa que o bloco ocupa na capacidade máxima; o resto é espaço para a fila. */
export const BLOCK_SHARE = 0.6;
/** Segundos para uma marca livre atravessar a linha inteira. Empilhada, a linha é bem mais comprida. */
const lapOf = ({ stacked }: Layout): number => (stacked ? 16 : 11);
/** Fração das marcas em trânsito quando a etapa que limita tem a capacidade inicial da regra de negócio. */
const IN_TRANSIT = 0.17;

export interface Layout {
  /** Faixa em que cada etapa é desenhada. */
  rows: { left: number; right: number; top: number }[];
  width: number;
  /** Etapas empilhadas: o fluxo sai pela direita de uma faixa e entra pela esquerda da seguinte. */
  stacked: boolean;
  lanes: number;
}

const marksPerLane = ({ width, stacked }: Layout) =>
  stacked ? Math.round(width / 19) : Math.min(15, Math.round(width / 98));

export function blockWidth(layout: Layout, index: number, capacity: number): number {
  const row = layout.rows[index];
  return row ? ((row.right - row.left) * BLOCK_SHARE * capacity) / MAX_CAPACITY : 0;
}

/**
 * Passagens do fluxo. A primeira fica fora da tela e é a chegada de pedidos. O quadrado exagera só no
 * desenho a diferença entre as etapas, para a fila mudar de lugar depressa; os números da frase não passam
 * por aqui.
 */
export function gatesFor(layout: Layout, capacities: readonly number[]): Gate[] {
  const marks = marksPerLane(layout) * layout.lanes;
  const slowest = Math.min(...stations.map(({ capacity }) => capacity));
  const rateOf = (capacity: number) => ((capacity / slowest) ** 2 * marks * IN_TRANSIT) / lapOf(layout);
  return [
    { at: -20, rate: rateOf(DEMAND) },
    ...layout.rows.map(({ right }, index) => {
      const capacity = capacities[index] ?? 0;
      const rowStart = layout.stacked ? index * layout.width : 0;
      return { at: rowStart + right - blockWidth(layout, index, capacity) - PITCH, rate: rateOf(capacity) };
    }),
  ];
}

/** Marcas já acomodadas na fila que a linha forma com estas capacidades. */
export function settledFlow(layout: Layout, capacities: readonly number[]): Flow {
  const start = -60;
  const end = layout.width * (layout.stacked ? layout.rows.length : 1) + 10;
  const gates = gatesFor(layout, capacities);
  const flow = new Flow(
    {
      lanes: layout.lanes,
      marksPerLane: marksPerLane(layout),
      speed: (end - start) / lapOf(layout),
      pitch: PITCH,
      start,
      end,
    },
    gates,
  );
  flow.advance(gates, 5 * lapOf(layout));
  return flow;
}

export function locate({ width, stacked, rows }: Layout, position: number): { x: number; row: number } {
  const row = stacked ? Math.min(Math.max(Math.floor(position / width), 0), rows.length - 1) : 0;
  return { x: position - row * width, row };
}

/** Em até este tempo depois de uma escolha a fila já está onde a frase diz. */
export const TRANSITION = 6;

/** Depois de uma escolha o tempo corre mais depressa e volta aos poucos ao normal. */
export const paceAt = (sinceChoice: number): number =>
  1 + 2 * Math.exp(-Math.max(0, sinceChoice - 4.7) / 0.35);
