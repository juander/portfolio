import { Flow, type Gate } from '../../lib/flow';

/** Linha de trabalho com cinco etapas. As unidades são pedidos por semana. */
export interface Station {
  id: string;
  label: string;
  /** Com artigo, para as frases: "a revisão". */
  named: string;
  /** Com preposição: "na revisão". */
  at: string;
  capacity: number;
}

export const DEMAND = 9;
export const BOOST = 5;
/** Maior capacidade possível: é ela que ocupa a largura toda reservada para um bloco. */
export const MAX_CAPACITY = 15;

export const stations: Station[] = [
  { id: 'pedido', label: 'Pedido', named: 'o pedido', at: 'no pedido', capacity: 10 },
  {
    id: 'regra',
    label: 'Regra de negócio',
    named: 'a regra de negócio',
    at: 'na regra de negócio',
    capacity: 4,
  },
  { id: 'codigo', label: 'Código', named: 'o código', at: 'no código', capacity: 9 },
  { id: 'revisao', label: 'Revisão', named: 'a revisão', at: 'na revisão', capacity: 6 },
  { id: 'producao', label: 'Produção', named: 'a produção', at: 'na produção', capacity: 10 },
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

export function describe(state: LineState): string {
  const before = evaluate(null);
  const jam = stations[state.bottleneck] as Station;
  const queue = state.growth[state.bottleneck] ?? 0;
  if (state.reinforced === null) {
    return `Entram ${DEMAND} pedidos por semana e saem\u00a0${state.throughput}. O trabalho para ${jam.at}.`;
  }
  if (state.throughput > before.throughput) {
    return `A vazão subiu de ${before.throughput} para ${state.throughput} por semana. Agora quem limita é ${jam.named}.`;
  }
  return `A vazão continua em ${state.throughput} por semana. A fila ${jam.at} segue crescendo ${queue} por semana.`;
}

/* Desenho. As medidas são em px, relativas à área da linha. */

export const MARK = 5;
export const PITCH = 9;
/** Parte da etapa que o bloco ocupa na capacidade máxima; o resto é espaço para a fila. */
export const BLOCK_SHARE = 0.6;
/** Segundos para uma marca livre atravessar a linha inteira, em qualquer largura de tela. */
const LAP = 7;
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
  stacked ? Math.round(width / 11) : Math.min(24, Math.round(width / 62));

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
  const rateOf = (capacity: number) => ((capacity / slowest) ** 2 * marks * IN_TRANSIT) / LAP;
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
      speed: (end - start) / LAP,
      pitch: PITCH,
      start,
      end,
    },
    gates,
  );
  flow.advance(gates, 5 * LAP);
  return flow;
}

export function locate({ width, stacked, rows }: Layout, position: number): { x: number; row: number } {
  const row = stacked ? Math.min(Math.max(Math.floor(position / width), 0), rows.length - 1) : 0;
  return { x: position - row * width, row };
}

/** Em até este tempo depois de uma escolha a fila já está onde a frase diz. */
export const TRANSITION = 3;

/** Depois de uma escolha o tempo corre mais depressa e volta aos poucos ao normal. */
export const paceAt = (sinceChoice: number): number =>
  1 + 9 * Math.exp(-Math.max(0, sinceChoice - 1.7) / 0.35);
