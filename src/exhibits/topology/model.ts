import type { Topology, TopologyNode } from '../../content/types';

export interface Point {
  x: number;
  y: number;
}

export interface NodeBox extends Point {
  node: TopologyNode;
}

export interface Edge {
  event: string;
  from: string;
  to: string;
  points: Point[];
}

/** Medidas de uma versão do diagrama. Cada coluna empilha os nós dos grupos indicados. */
export interface Frame {
  width: number;
  height: number;
  node: { width: number; height: number; pitch: number };
  columns: { x: number; groups: TopologyNode['group'][] }[];
  /** Entre as colunas de quem publica e de quem consome, cada evento tem o seu canal vertical. */
  channels: { x: number; step: number };
  /** Distância entre as saídas de eventos diferentes num mesmo nó. */
  port: number;
}

export const WIDE: Frame = {
  width: 860,
  height: 424,
  node: { width: 150, height: 76, pitch: 116 },
  columns: [
    { x: 0, groups: ['borda'] },
    { x: 180, groups: ['dominio'] },
    { x: 510, groups: ['dados'] },
    { x: 710, groups: ['infra'] },
  ],
  channels: { x: 360, step: 30 },
  port: 12,
};

export const TALL: Frame = {
  width: 332,
  height: 372,
  node: { width: 126, height: 60, pitch: 78 },
  columns: [
    { x: 0, groups: ['borda', 'dominio'] },
    { x: 206, groups: ['dados', 'infra'] },
  ],
  channels: { x: 138, step: 14 },
  port: 10,
};

export function placeNodes({ nodes }: Topology, frame: Frame): NodeBox[] {
  return frame.columns.flatMap(({ x, groups }) => {
    const members = groups.flatMap((group) => nodes.filter((node) => node.group === group));
    const used = (members.length - 1) * frame.node.pitch + frame.node.height;
    const top = (frame.height - used) / 2;
    return members.map((node, row) => ({ node, x, y: top + row * frame.node.pitch }));
  });
}

export function routeEdges(topology: Topology, frame: Frame): Edge[] {
  const boxes = new Map(placeNodes(topology, frame).map((box) => [box.node.id, box]));
  const portOf = (id: string, lane: number): Point => {
    const box = boxes.get(id);
    if (!box) throw new Error(`O evento cita um serviço que não existe: ${id}`);
    const leftOfChannels = box.x < frame.channels.x;
    return {
      x: leftOfChannels ? box.x + frame.node.width : box.x,
      y: box.y + frame.node.height / 2 + (lane - (topology.events.length - 1) / 2) * frame.port,
    };
  };

  return topology.events.flatMap(({ id, from, to }, lane) => {
    const channel = frame.channels.x + lane * frame.channels.step;
    const start = portOf(from, lane);
    return to.map((target) => {
      const end = portOf(target, lane);
      const points = [start, { x: channel, y: start.y }, { x: channel, y: end.y }, end];
      return { event: id, from, to: target, points };
    });
  });
}

/** Ponto a uma fração do caminho, para mover a marca. */
export function pointAlong(points: readonly Point[], fraction: number): Point {
  const segments = points.slice(1).map((end, i) => {
    const start = points[i] as Point;
    return { start, end, length: Math.hypot(end.x - start.x, end.y - start.y) };
  });
  let left = Math.min(Math.max(fraction, 0), 1) * segments.reduce((sum, { length }) => sum + length, 0);
  for (const { start, end, length } of segments) {
    if (left <= length && length > 0) {
      const t = left / length;
      return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
    }
    left -= length;
  }
  return points.at(-1) as Point;
}

/**
 * Cadastro de um funcionário. `pattern` é o que o projeto faz: salva e publica um aviso, com uma fila
 * para cada consumidor. Sem ele é a alternativa que não foi usada, a chamada direta.
 */
export type Delivery = 'idle' | 'calling' | 'queued' | 'got' | 'silent';
export type Registration = 'none' | 'saving' | 'saved' | 'failed';
export type Action = 'drop' | 'register' | 'restore' | 'restart';

export interface Signup {
  pattern: boolean;
  analyticsUp: boolean;
  record: Registration;
  finance: Delivery;
  analytics: Delivery;
}

export const start = (pattern: boolean): Signup => ({
  pattern,
  analyticsUp: true,
  record: 'none',
  finance: 'idle',
  analytics: 'idle',
});

/** O que o botão faz agora. */
export function actionOf({ analyticsUp, record, analytics }: Signup): Action {
  if (record === 'saved') return analyticsUp ? (analytics === 'got' ? 'restart' : 'register') : 'restore';
  return analyticsUp ? 'drop' : 'register';
}

/** Um quadro por mudança, até o estado em que a tela para. */
export function press(state: Signup): Signup[] {
  const action = actionOf(state);
  if (action === 'restart') return [start(false)];
  const clean: Signup = { ...start(state.pattern), analyticsUp: state.analyticsUp };
  if (action === 'drop') return [{ ...clean, analyticsUp: false }];
  if (action === 'restore') {
    const back = { ...state, analyticsUp: true };
    return [back, { ...back, analytics: 'got' }];
  }
  if (state.pattern) {
    const saved: Signup = { ...clean, record: 'saved' };
    const published: Signup = { ...saved, finance: 'queued', analytics: 'queued' };
    return [saved, published, { ...published, finance: 'got' }];
  }
  const first: Signup = { ...clean, record: 'saving', finance: 'calling' };
  const second: Signup = { ...first, finance: 'got', analytics: 'calling' };
  return [first, second, { ...second, analytics: 'silent', record: 'failed' }];
}

export const toggle = ({ analyticsUp }: Signup, pattern: boolean): Signup => ({
  ...start(pattern),
  analyticsUp,
});
