import { REPLICAS, piecesOf, type Choices, type PieceId, type RoomId } from './model';

/** O desenho da arquitetura como dados: o que existe, onde cada peça encaixa e que ligação se puxa. */

export type NodeId =
  | 'crowd'
  | 'gate'
  | 'cdn'
  | 'balancer'
  | 'app'
  | 'cache'
  | 'pooler'
  | 'database'
  | 'copy'
  | 'queue'
  | 'worker'
  | 'breaker'
  | 'payment'
  | 'keys'
  | 'saga'
  | 'far-app'
  | 'far-seats';

/** Lugar de cada um numa grade de 7 colunas por 4 linhas; no celular, troque coluna por linha. */
export const places: Readonly<Record<NodeId, { column: number; row: number }>> = {
  crowd: { column: 0, row: 1 },
  gate: { column: 1, row: 1 },
  cdn: { column: 1, row: 0 },
  balancer: { column: 2, row: 1 },
  app: { column: 3, row: 1 },
  cache: { column: 3.7, row: 0 },
  pooler: { column: 4.1, row: 1 },
  database: { column: 5.1, row: 1 },
  copy: { column: 5.5, row: 0 },
  queue: { column: 3, row: 2.1 },
  worker: { column: 4.1, row: 2.1 },
  breaker: { column: 5, row: 2.1 },
  payment: { column: 6, row: 2.1 },
  saga: { column: 6, row: 1 },
  keys: { column: 4.6, row: 3.1 },
  'far-app': { column: 0.9, row: 3.1 },
  'far-seats': { column: 2.4, row: 3.1 },
};

export type SlotId =
  | 'front'
  | 'app'
  | 'read'
  | 'door'
  | 'side'
  | 'call'
  | 'behind'
  | 'charge'
  | 'undo'
  | 'seat'
  | 'link'
  | 'gate';

export interface Slot {
  id: SlotId;
  /** Um nó, ou o meio de uma ligação. */
  at: NodeId | readonly [NodeId, NodeId];
  /** Encaixa e resolve. */
  fits: readonly PieceId[];
  /** Encaixaria, mas não ajuda aqui: a peça volta, e o texto diz por quê. */
  idle: readonly PieceId[];
}

const front = (idle: readonly PieceId[], fits: readonly PieceId[] = []): Slot => ({
  id: 'front',
  at: ['crowd', 'app'],
  fits,
  idle,
});

export const slots: Readonly<Record<RoomId, readonly Slot[]>> = {
  machine: [
    front(['replicas'], ['cdn']),
    { id: 'app', at: 'app', fits: ['bigger', 'replicas'], idle: ['cdn'] },
  ],
  database: [
    { id: 'read', at: ['app', 'cache'], fits: ['cache'], idle: ['copy'] },
    { id: 'door', at: ['app', 'database'], fits: ['connections', 'pooler'], idle: ['cache'] },
    { id: 'side', at: 'copy', fits: ['copy'], idle: ['pooler'] },
  ],
  payment: [
    front(['breaker', 'queue', 'retry']),
    { id: 'call', at: ['app', 'payment'], fits: ['retry', 'breaker'], idle: [] },
    { id: 'behind', at: 'queue', fits: ['queue'], idle: [] },
  ],
  charge: [
    front(['key']),
    { id: 'charge', at: 'keys', fits: ['key'], idle: ['saga'] },
    { id: 'seat', at: 'database', fits: ['forever'], idle: ['key'] },
    { id: 'undo', at: 'saga', fits: ['saga'], idle: [] },
  ],
  network: [{ id: 'link', at: ['far-app', 'database'], fits: ['refuse', 'both', 'quota'], idle: [] }],
  door: [
    { id: 'gate', at: 'gate', fits: ['open', 'waiting'], idle: ['machines'] },
    { id: 'app', at: 'app', fits: ['machines'], idle: ['waiting'] },
  ],
};

export type Fit = 'fits' | 'idle' | 'none';

export function fitOf(room: RoomId, piece: PieceId, slot: SlotId): Fit {
  const found = slots[room].find(({ id }) => id === slot);
  return found?.fits.includes(piece) ? 'fits' : found?.idle.includes(piece) ? 'idle' : 'none';
}

export type Wire = readonly [from: NodeId, to: NodeId];

export interface Wiring {
  /** As que o visitante puxa, em qualquer ordem. */
  pull: readonly Wire[];
  /** Liga, mas não ajuda: a ligação se desfaz, e o texto diz por quê. */
  idle: readonly Wire[];
}

/** Quem chama o provedor: o worker, se houver fila, ou a própria aplicação. */
const callerOf = (choices: Choices): NodeId => (choices.payment?.includes('queue') ? 'worker' : 'app');

/** Só três peças pedem ligação; as outras entram num caminho que já existe. */
export function wiringOf(piece: PieceId, choices: Choices): Wiring | null {
  switch (piece) {
    case 'queue':
      return {
        pull: [
          ['app', 'queue'],
          ['worker', 'payment'],
        ],
        idle: [['app', 'worker']],
      };
    case 'key':
      return { pull: [[callerOf(choices), 'keys']], idle: [['payment', 'keys']] };
    case 'saga':
      return {
        pull: [
          ['database', 'saga'],
          ['saga', 'payment'],
        ],
        idle: [['saga', 'app']],
      };
    default:
      return null;
  }
}

export interface DrawnNode {
  id: NodeId;
  /** Quantas cópias desenhar. */
  count: number;
  /** Escolhas que mudam o nó sem criar outro: máquina maior, reserva sem prazo, mais conexões... */
  traits: PieceId[];
}

export type LinkKind = 'request' | 'read' | 'replicate' | 'undo' | 'region';

export interface DrawnLink {
  from: NodeId;
  to: NodeId;
  kind: LinkKind;
  traits: PieceId[];
}

export interface Drawing {
  nodes: DrawnNode[];
  links: DrawnLink[];
}

/** A arquitetura até aqui. A segunda região entra em cena às 19h. */
export function drawingOf(choices: Choices, room: RoomId | null = null): Drawing {
  const pieces = new Set(piecesOf(choices));
  const has = (piece: PieceId) => pieces.has(piece);
  const only = (...among: PieceId[]) => among.filter(has);
  const nodes: DrawnNode[] = [];
  const links: DrawnLink[] = [];
  const node = (id: NodeId, traits: PieceId[] = [], count = 1) => nodes.push({ id, count, traits });
  const link = (from: NodeId, to: NodeId, kind: LinkKind = 'request', traits: PieceId[] = []) =>
    links.push({ from, to, kind, traits });
  /** Liga em sequência os nós que existem. */
  const path = (steps: readonly (NodeId | false)[], kind: LinkKind = 'request', traits: PieceId[] = []) => {
    const present = steps.filter((step) => step !== false);
    present.slice(1).forEach((to, index) => {
      const from = present[index];
      if (from) link(from, to, kind, traits);
    });
  };

  node('crowd', only('open'));
  if (has('waiting')) node('gate', ['waiting']);
  if (has('replicas')) node('balancer');
  const count = (has('replicas') ? REPLICAS : 1) + (has('machines') ? REPLICAS : 0);
  node('app', only('bigger', 'replicas', 'machines'), count);
  path(['crowd', has('waiting') && 'gate', has('replicas') && 'balancer', 'app']);
  if (has('cdn')) {
    node('cdn', ['cdn']);
    link('crowd', 'cdn', 'read');
  }

  node('database', only('connections', 'forever'));
  if (has('pooler')) node('pooler', ['pooler']);
  path(['app', has('pooler') && 'pooler', 'database'], 'request', only('connections'));
  if (has('cache')) {
    node('cache', ['cache']);
    link('app', 'cache', 'read');
    link('cache', has('copy') ? 'copy' : 'database', 'read');
  }
  if (has('copy')) {
    node('copy', ['copy']);
    link('database', 'copy', 'replicate');
    if (!has('cache')) link('app', 'copy', 'read');
  }

  node('payment');
  if (has('breaker')) node('breaker', ['breaker']);
  if (has('queue')) {
    node('queue', ['queue']);
    node('worker');
  }
  path(
    ['app', has('queue') && 'queue', has('queue') && 'worker', has('breaker') && 'breaker', 'payment'],
    'request',
    only('retry'),
  );
  if (has('key')) {
    node('keys', ['key']);
    link(callerOf(choices), 'keys');
  }
  if (has('saga')) {
    node('saga', ['saga']);
    path(['database', 'saga', 'payment'], 'undo');
  }

  if (choices.network ?? room === 'network') {
    node('far-app');
    link('far-app', 'database', 'region', only('refuse', 'both', 'quota'));
    if (has('both') || has('quota')) {
      node('far-seats', only('both', 'quota'));
      link('far-app', 'far-seats');
    }
  }
  return { nodes, links };
}
