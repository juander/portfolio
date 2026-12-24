import { Flow, type Gate } from '../../lib/flow';

export type StationId = 'regra' | 'codigo' | 'revisao' | 'testes' | 'publicacao';
export type DecisionId = 'conversar' | 'contratar' | 'ia' | 'prs' | 'testes' | 'deploy';

/** Linha de trabalho com cinco etapas. As unidades são pedidos por semana. */
export interface Station {
  id: StationId;
  capacity: number;
}

/** O que uma decisão soma ou tira de cada etapa. */
export interface Decision {
  id: DecisionId;
  effect: Partial<Record<StationId, number>>;
}

export const DEMAND = 9;
/** Fichas para gastar. Cada decisão custa uma. */
export const TOKENS = 3;
/** Maior capacidade possível: é ela que ocupa a largura toda reservada para um bloco. */
export const MAX_CAPACITY = 15;

export const stations: Station[] = [
  { id: 'regra', capacity: 4 },
  { id: 'codigo', capacity: 7 },
  { id: 'revisao', capacity: 7 },
  { id: 'testes', capacity: 6 },
  { id: 'publicacao', capacity: 5 },
];

/**
 * Na ordem em que costumam ser lembradas numa reunião. O porquê de cada custo:
 * - contratar: quem conhece a regra e quem revisa param para ensinar quem chegou (Lei de Brooks);
 * - ia: mais código na mesma semana é mais código, e maior, para as mesmas pessoas revisarem;
 * - testes: alguém deixa de programar para escrever e manter a suíte; em troca, ela pega antes do revisor
 *   o que ele pegaria e tira a conferência manual da publicação;
 * - prs: mudança pequena é fácil de revisar e de testar, mas são mais entregas para publicar;
 * - deploy: publicar mais vezes pede conferir mais vezes;
 * - conversar: as conversas ocupam horas de quem programa.
 */
export const decisions: Decision[] = [
  { id: 'contratar', effect: { regra: -1, codigo: 2, revisao: -1 } },
  { id: 'ia', effect: { codigo: 6, revisao: -3 } },
  { id: 'testes', effect: { codigo: -1, revisao: 2, testes: 5, publicacao: 1 } },
  { id: 'prs', effect: { revisao: 5, testes: 1, publicacao: -1 } },
  { id: 'deploy', effect: { testes: -1, publicacao: 5 } },
  { id: 'conversar', effect: { regra: 5, codigo: -1 } },
];

export interface LineState {
  /** Decisões tomadas, na ordem em que as fichas foram gastas. */
  spent: readonly DecisionId[];
  capacities: number[];
  throughput: number;
  /** Etapas que limitam a linha. São duas quando empatam: melhorar uma só não adianta. */
  jams: number[];
  /** Quanto a fila antes de cada etapa cresce por semana. */
  growth: number[];
}

/** Efeito de uma decisão em cada etapa, na ordem da linha. */
export const effectOf = (id: DecisionId): number[] =>
  stations.map((station) => decisions.find((decision) => decision.id === id)?.effect[station.id] ?? 0);

export function evaluate(spent: readonly DecisionId[]): LineState {
  const effects = spent.map(effectOf);
  const capacities = stations.map(({ capacity }, index) =>
    effects.reduce((sum, effect) => sum + (effect[index] ?? 0), capacity),
  );
  const least = Math.min(...capacities);
  let arriving = DEMAND;
  const growth = capacities.map((capacity) => {
    const leaving = Math.min(arriving, capacity);
    const waiting = arriving - leaving;
    arriving = leaving;
    return waiting;
  });
  return {
    spent,
    capacities,
    throughput: arriving,
    jams: capacities.flatMap((capacity, index) => (capacity === least ? [index] : [])),
    growth,
  };
}

/** Gasta uma ficha na decisão ou, se ela já foi tomada, devolve a ficha. Sem ficha livre, nada muda. */
export function toggle(spent: readonly DecisionId[], id: DecisionId): readonly DecisionId[] {
  if (spent.includes(id)) return spent.filter((other) => other !== id);
  return spent.length < TOKENS ? [...spent, id] : spent;
}

/** Tudo o que dá para fazer com as fichas, inclusive não gastar nenhuma. */
export const combinations: DecisionId[][] = decisions
  .reduce<DecisionId[][]>((sets, { id }) => [...sets, ...sets.map((set) => [...set, id])], [[]])
  .filter((set) => set.length <= TOKENS);

/** Aonde se chega gastando ou devolvendo uma ficha. */
export const neighbours = (spent: readonly DecisionId[]): (readonly DecisionId[])[] =>
  decisions.map(({ id }) => toggle(spent, id)).filter((next) => next !== spent);

/* Desenho. As medidas são em px, relativas à área da linha. */

export const MARK = 5;
export const PITCH = 9;
/** Parte da etapa que o bloco ocupa na capacidade máxima; o resto é espaço para a fila. */
export const BLOCK_SHARE = 0.75;
/** Segundos para uma marca livre atravessar a linha inteira. Empilhada, a linha é bem mais comprida. */
const lapOf = ({ stacked }: Layout): number => (stacked ? 16 : 11);
/** Fração das marcas em trânsito quando a etapa que limita tem a capacidade inicial da regra de negócio. */
const IN_TRANSIT = 0.17;
/** Folga extra, só no desenho, das etapas que não limitam: a fila antiga se desfaz sem demora. */
const AWAY = 4;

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
 * por aqui. A fila espera antes da fatia que a etapa perdeu, para o tracejado dela ficar à vista. Com duas etapas empatadas, a de fila maior libera um pouco mais: a espera se divide entre elas.
 */
export function gatesFor(layout: Layout, capacities: readonly number[], flow?: Flow): Gate[] {
  const marks = marksPerLane(layout) * layout.lanes;
  const slowest = Math.min(...stations.map(({ capacity }) => capacity));
  const least = Math.min(...capacities);
  const jams = capacities.flatMap((capacity, index) => (capacity - least < 0.01 ? [index] : []));
  // Marcas à espera em cada passagem. A 0 é a chegada, e a última posição é de quem já saiu.
  const waiting = [0, ...capacities.map(() => 0), 0];
  for (const gate of flow?.next ?? []) waiting[gate] = (waiting[gate] ?? 0) + 1;
  const share = jams.reduce((sum, index) => sum + (waiting[index + 1] ?? 0), 0) / jams.length;
  const rateOf = (capacity: number) => ((capacity / slowest) ** 2 * marks * IN_TRANSIT) / lapOf(layout);
  return [
    { at: -20, rate: rateOf(DEMAND) },
    ...layout.rows.map(({ right }, index) => {
      const capacity = capacities[index] ?? 0;
      const widest = Math.max(capacity, stations[index]?.capacity ?? 0);
      const rowStart = layout.stacked ? index * layout.width : 0;
      const excess = !jams.includes(index) ? AWAY : share > 0 ? (waiting[index + 1] ?? 0) / share : 1;
      return {
        at: rowStart + right - blockWidth(layout, index, widest) - PITCH,
        rate: rateOf(capacity) * excess,
      };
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
  for (let time = 0; time < 3 * lapOf(layout); time += 0.1)
    flow.advance(gatesFor(layout, capacities, flow), 0.1);
  return flow;
}

export function locate({ width, stacked, rows }: Layout, position: number): { x: number; row: number } {
  const row = stacked ? Math.min(Math.max(Math.floor(position / width), 0), rows.length - 1) : 0;
  return { x: position - row * width, row };
}

/** Em até este tempo depois de uma escolha a fila já está onde a frase diz. */
export const TRANSITION = 6;

/**
 * Depois de uma escolha o tempo corre mais depressa e volta aos poucos ao normal. Empilhada, a volta é mais
 * comprida e a pressa cresce junto.
 */
export const paceAt = (layout: Layout, sinceChoice: number): number =>
  1 + (lapOf(layout) / 5.5) * Math.exp(-Math.max(0, sinceChoice - 4.7) / 0.35);
