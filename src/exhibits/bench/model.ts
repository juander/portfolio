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
  { id: 'pedido', label: 'Pedido', named: 'o pedido', at: 'no pedido', capacity: 7 },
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
  const queueBefore = before.growth[state.bottleneck] ?? 0;
  const consequence =
    queue > queueBefore
      ? `só cresceu mais rápido: ${queue} por semana, antes eram ${queueBefore}`
      : `segue crescendo ${queue} por semana`;
  return `A vazão continua em ${state.throughput} por semana. A fila ${jam.at} ${consequence}.`;
}
