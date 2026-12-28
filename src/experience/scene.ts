import { Flow, type Gate } from '../lib/flow';
import {
  places,
  slots,
  drawingOf,
  type DrawnNode,
  type Drawing,
  type LinkKind,
  type NodeId,
  type SlotId,
} from './board';
import { BIGGER, MACHINE, REPLICA } from './engine';
import { waysOf, type Choices, type Panel, type PieceId, type RoomId, type Strain } from './model';

/**
 * A arquitetura vista em profundidade: quem pede está perto, e cada etapa fica mais longe. Só contas; o
 * desenho está em `room.ts`. Unidade: um pixel na distância em que a escala vale 1.
 */

export interface Size {
  width: number;
  height: number;
}

export interface Spot {
  x: number;
  y: number;
  scale: number;
}

export interface View {
  /** No celular o caminho sobe; no resto, vai da esquerda para a direita. */
  stacked: boolean;
  /** Para onde as arestas dos blocos correm. */
  vanish: { x: number; y: number };
  spot: (column: number, row: number) => Spot;
}

const LAST_COLUMN = 6;
const RECEDE = 0.08;
const scaleAt = (column: number) => 1 / (1 + RECEDE * column);
const FAR = scaleAt(LAST_COLUMN);

/** Onde uma reta que vai de `near` a `far` some no horizonte. */
const horizon = (near: number, far: number) => (far - near * FAR) / (1 - FAR);

/** Ponto de fuga do túnel dentro da sala, em fração do desenho. */
export const ROOM_VANISH = { x: 0.62, y: 0.2 };

export function viewOf({ width, height }: Size, rows: readonly [number, number]): View {
  const stacked = width < 640;
  const count = Math.max(1, rows[1] - rows[0]);
  const unit = stacked
    ? Math.min(width / 820, height / 780, 0.56)
    : Math.min(width / 980, height / 580, 1.18);
  const nearEdge = stacked ? 0.855 : 0.065;
  const along = stacked ? horizon(nearEdge, 0.115) : horizon(nearEdge, 0.855);
  const across = stacked ? 0.5 : 0.44;
  return {
    stacked,
    vanish: stacked
      ? { x: width / 2, y: -height * 0.2 }
      : { x: width * ROOM_VANISH.x, y: height * ROOM_VANISH.y },
    spot(column, row) {
      const scale = scaleAt(column);
      const near = (row - rows[0]) / count;
      const place = stacked ? 0.1 + 0.8 * near : 0.14 + 0.74 * near;
      const main = along + (nearEdge - along) * scale;
      const side = across + (place - across) * scale;
      return stacked
        ? { x: side * width, y: main * height, scale: scale * unit }
        : { x: main * width, y: side * height, scale: scale * unit };
    },
  };
}

/** As linhas da grade que a sala pode usar, para nada mudar de lugar quando uma peça entra. */
export function rowsOf(room: RoomId, choices: Choices): [number, number] {
  const used = waysOf(choices, room)
    .flatMap((way) => drawingOf(way, room).nodes)
    .map(({ id }) => places[id].row);
  return [Math.min(...used), Math.max(...used)];
}

export const spotOf = (view: View, id: NodeId): Spot => view.spot(places[id].column, places[id].row);

/** O lugar de um encaixe: um nó, ou o meio de uma ligação. Na entrada das 14h, alinha ao ponto da CDN. */
export function slotSpot(view: View, room: RoomId, slot: SlotId): Spot {
  if (room === 'machine' && slot === 'front') return spotOf(view, 'cdn');
  const at = slots[room].find(({ id }) => id === slot)?.at ?? 'app';
  if (typeof at === 'string') return spotOf(view, at);
  const [a, b] = at.map((id) => places[id]);
  return view.spot(((a?.column ?? 0) + (b?.column ?? 0)) / 2, ((a?.row ?? 0) + (b?.row ?? 0)) / 2);
}

/** O público fica ao lado de quem chega, e não no meio do caminho. */
const ASIDE = 1.15;

/** Os pedidos chegam de trás de quem olha: o caminho começa antes do público, fora da vista. */
export const arrivalOf = (view: View): Spot => view.spot(-1.2, places.crowd.row);

/** Onde o nó é desenhado. */
export function standOf(view: View, id: NodeId): Spot {
  const spot = spotOf(view, id);
  const aside = id === 'crowd' ? (ASIDE * LANES * PITCH * spot.scale) / 1.3 : 0;
  return view.stacked ? { ...spot, x: spot.x + aside * 1.1 } : { ...spot, y: spot.y + aside };
}

/** Nas duas linhas de cima o rótulo vai em cima, para não cobrir o que vem embaixo. */
export const isTagAbove = (id: NodeId): boolean => places[id].row < 2 && id !== 'app' && id !== 'crowd';

/* Blocos: a largura é a capacidade. */

const BOX = 80;
const BALANCER = 64;
const SERVER = { width: 44, height: 124 };
/** Quantas vezes a máquina de sempre cabe em cada uma, como no motor. */
const POWER = { bigger: BIGGER / MACHINE, replica: REPLICA / MACHINE };
export const GAP = 6;
/** Uma pessoa seria um cliente; três são o público. */
const PEOPLE = 3;

export interface Box extends Size {
  columns: number;
  count: number;
}

export function boxOf({ id, count, traits }: DrawnNode, { stacked }: View, scale: number): Box {
  const tall = stacked ? 0.62 : 1;
  if (id === 'crowd') return { width: 112 * scale, height: 62 * scale, columns: PEOPLE, count: PEOPLE };
  if (id === 'balancer') return { width: BALANCER * scale, height: BALANCER * scale, columns: 1, count };
  if (id !== 'app') return { width: BOX * scale, height: BOX * scale, columns: 1, count };
  const height = SERVER.height * tall * scale;
  if (count === 1) {
    const power = traits.includes('bigger') ? POWER.bigger : 1;
    return { width: SERVER.width * power * scale, height, columns: 1, count };
  }
  const columns = count / 2;
  const one = SERVER.width * POWER.replica * (count > 10 ? 0.6 : 1);
  return { width: (columns * one + (columns - 1) * GAP) * scale, height, columns, count };
}

/* O caminho das marcas. */

export type Traffic = 'page' | 'map' | 'buy' | 'region';

export interface Route {
  traffic: Traffic;
  path: NodeId[];
}

export interface RouteOptions {
  /** Durante a expiração simultânea do cache, as leituras atravessam o cache até o banco/réplica. */
  bypassCache?: boolean;
  /** Com retry sem breaker às 16h30, as marcas de compra se multiplicam. */
  retryStorm?: boolean;
  /** Com breaker aberto, as compras param e caem ali. */
  breakerOpen?: boolean;
  /** Com fila e worker sob provedor lento, a fila acumula e o worker tira devagar. */
  slowWorker?: boolean;
  /** Às 19h com a linha partida e sem assentos locais, a segunda região recusa na partição. */
  networkCut?: boolean;
}

/** Por onde passa cada tipo de pedido, nas ligações que existem. */
export function routesOf({ nodes }: Drawing, options: RouteOptions = {}): Route[] {
  const present = new Set(nodes.map(({ id }) => id));
  const path = (...ids: NodeId[]) => ids.filter((id) => present.has(id));
  const entry = path('crowd', 'gate', 'balancer', 'app');
  const reading = present.has('cache')
    ? options.bypassCache
      ? path('cache', present.has('copy') ? 'copy' : 'database')
      : path('cache')
    : present.has('copy')
      ? path('copy')
      : path('pooler', 'database');
  const routes: Route[] = [
    { traffic: 'page', path: present.has('cdn') ? ['crowd', 'cdn'] : entry },
    { traffic: 'map', path: [...entry, ...reading] },
    { traffic: 'buy', path: [...entry, ...path('queue', 'worker', 'breaker', 'payment')] },
  ];
  if (present.has('far-app')) {
    routes.push({
      traffic: 'region',
      path: present.has('far-seats') ? ['far-app', 'far-seats'] : ['far-app', 'database'],
    });
  }
  return routes;
}

/** Metade do que chega é página, quase todo o resto é mapa, e a compra é um fio. */
const lanes: Record<Traffic, { first: number; count: number; spacing: number }> = {
  page: { first: 0, count: 4, spacing: 50 },
  map: { first: 4, count: 3, spacing: 50 },
  buy: { first: 7, count: 1, spacing: 96 },
  region: { first: 3.5, count: 1, spacing: 74 },
};
export const LANES = 8;
export const MARK = 10;
export const PITCH = 13.5;
const SPEED = 190;

/** Um caminho reto entre pontos, medido no tamanho das marcas: longe, o mesmo passo parece menor. */
export class Trace {
  readonly length: number;
  /** Distância de cada ponto desde o início. */
  readonly stops: number[] = [0];

  constructor(private readonly spots: readonly Spot[]) {
    spots.slice(1).forEach((to, i) => {
      const from = spots[i] ?? to;
      const pixels = Math.hypot(to.x - from.x, to.y - from.y);
      const growth = to.scale - from.scale;
      const units =
        Math.abs(growth) < 1e-6 ? pixels / from.scale : (pixels * Math.log(to.scale / from.scale)) / growth;
      this.stops.push((this.stops[i] ?? 0) + units);
    });
    this.length = this.stops.at(-1) ?? 0;
  }

  /** O ponto do caminho e a direção transversal, por onde as faixas se espalham. */
  at(distance: number): Spot & { across: { x: number; y: number } } {
    let leg = 1;
    while (leg < this.stops.length - 1 && distance > (this.stops[leg] ?? 0)) leg += 1;
    const from = this.spots[leg - 1] ?? { x: 0, y: 0, scale: 1 };
    const to = this.spots[leg] ?? from;
    const start = this.stops[leg - 1] ?? 0;
    const units = (this.stops[leg] ?? 0) - start || 1;
    const t = (distance - start) / units;
    const scale = from.scale * (to.scale / from.scale) ** t;
    const growth = to.scale - from.scale;
    const part = Math.abs(growth) < 1e-6 ? t : (scale - from.scale) / growth;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const pixels = Math.hypot(dx, dy) || 1;
    return {
      x: from.x + dx * part,
      y: from.y + dy * part,
      scale,
      across: { x: -dy / pixels, y: dx / pixels },
    };
  }
}

/** Os nós que cedem em cada caso; a fila se forma antes deles. */
export const yielding: Record<Strain, readonly NodeId[]> = {
  cpu: ['app'],
  down: ['app'],
  'refused-connections': ['database', 'pooler'],
  pool: ['database', 'pooler'],
  reads: ['database', 'pooler'],
  contention: ['database'],
  expired: ['database', 'cache'],
  copy: ['copy'],
  held: ['database', 'pooler', 'payment'],
  storm: ['database', 'pooler', 'payment'],
  threads: ['app', 'payment'],
};

/** Folga entre a primeira marca da fila e o bloco. */
const CLEAR = 12;
/** Porta de entrada, fora da vista: quem saiu junto de uma fila volta a chegar espalhado. */
const ENTRY = 30;
/** Quanto passa quando trava, e quanto passa quando está por um fio. */
const JAMMED = 0.3;
const TIGHT = 0.86;

/** As marcas de um tipo de pedido, do público ao fim do caminho. */
export class Stream {
  readonly trace: Trace;
  private readonly flow: Flow;
  private gates: [Gate, Gate] = [
    { at: ENTRY, rate: 1 },
    { at: Infinity, rate: 1 },
  ];
  private down = false;
  private cutAtBreaker = false;
  private cutAtRegion = false;
  private readonly buyStorm: boolean;
  /** De 0 a 1: um caminho novo aparece aos poucos. */
  presence = 1;

  constructor(
    readonly route: Route,
    view: View,
    private readonly half: (id: NodeId) => number,
    options: RouteOptions = {},
  ) {
    const spots =
      route.path[0] === 'crowd'
        ? [arrivalOf(view), ...route.path.map((id) => spotOf(view, id))]
        : route.path.map((id) => spotOf(view, id));
    this.trace = new Trace(spots);
    this.buyStorm = route.traffic === 'buy' && Boolean(options.retryStorm);
    const base = lanes[route.traffic];
    const count = this.buyStorm ? 3 : base.count;
    const spacing = this.buyStorm ? 26 : base.spacing;
    this.flow = new Flow(
      {
        lanes: count,
        marksPerLane: Math.max(4, Math.round(this.trace.length / spacing)),
        speed: SPEED,
        pitch: PITCH,
        start: 0,
        end: this.trace.length,
      },
      [],
    );
  }

  /** O mesmo trajeto com outros blocos: cada marca continua de onde estava. */
  follow(other: Stream): void {
    const count = Math.min(this.flow.position.length, other.flow.position.length);
    const scale = other.trace.length > 0 ? this.trace.length / other.trace.length : 1;
    for (let i = 0; i < count; i += 1) {
      const pos = other.flow.position[i] ?? 0;
      this.flow.position[i] = Math.max(0, Math.min(this.trace.length, pos * scale));
    }
    this.flow.position.forEach((position, mark) => {
      this.flow.next[mark] = this.gates.filter(({ at }) => position > at).length;
    });
  }

  /** Vazão quando nada segura. */
  private get free(): number {
    return (this.flow.count * SPEED) / this.trace.length;
  }

  /** Onde a fila deste caminho para, e quanto passa por ali. */
  aim({ strain, vitals }: Panel, unmeasured = false, options: RouteOptions = {}): void {
    const { path } = this.route;
    this.down = !unmeasured && strain === 'down' && path.includes('app');
    this.cutAtBreaker =
      !unmeasured && this.route.traffic === 'buy' && Boolean(options.breakerOpen) && path.includes('breaker');
    this.cutAtRegion =
      !unmeasured &&
      this.route.traffic === 'region' &&
      Boolean(options.networkCut) &&
      !path.includes('far-seats');
    if (unmeasured) {
      this.gates = [
        { at: ENTRY, rate: this.free * 1.1 },
        { at: Infinity, rate: 1 },
      ];
      this.flow.position.forEach((position, mark) => {
        this.flow.next[mark] = this.gates.filter(({ at }) => position > at).length;
      });
      return;
    }
    if (this.cutAtRegion) {
      this.gates = [
        { at: ENTRY, rate: this.free * 1.1 },
        { at: this.trace.length * 0.48, rate: this.free * 0.18 },
      ];
      this.flow.position.forEach((position, mark) => {
        this.flow.next[mark] = this.gates.filter(({ at }) => position > at).length;
      });
      return;
    }
    const queueHold =
      this.route.traffic === 'buy' && Boolean(options.slowWorker) && path.includes('queue') ? 'queue' : null;
    const stuck = this.cutAtBreaker
      ? 'breaker'
      : (queueHold ?? path.find((id) => strain && yielding[strain].includes(id)));
    const node = stuck ?? (vitals.cpu >= 0.9 && path.includes('app') ? 'app' : null);
    // Na queda total, parte das marcas alcança a borda da máquina e cai vazada como erro visível.
    const share = this.down ? 0.22 : this.cutAtBreaker ? 0.16 : queueHold ? 0.24 : stuck ? JAMMED : TIGHT;
    const gate = node
      ? {
          at: (this.trace.stops[path.indexOf(node) + 1] ?? 0) - this.half(node) - CLEAR,
          rate: this.free * share,
        }
      : { at: Infinity, rate: 1 };
    this.gates = [{ at: ENTRY, rate: this.free * 1.1 }, gate];
    // A passagem mudou de lugar: quem já está adiante dela segue.
    this.flow.position.forEach((position, mark) => {
      this.flow.next[mark] = this.gates.filter(({ at }) => position > at).length;
    });
  }

  advance(seconds: number): void {
    this.flow.advance(this.gates, seconds);
  }

  /** Chama `draw` para cada marca. `failing` é a parte recusada, que cai depois da passagem. */
  each(failing: number, draw: (x: number, y: number, size: number, fallen: number) => void): void {
    const first = this.buyStorm ? 5 : lanes[this.route.traffic].first;
    const span = this.down || this.cutAtBreaker || this.cutAtRegion ? 48 : 60;
    for (let mark = 0; mark < this.flow.count; mark += 1) {
      const distance = this.flow.position[mark] ?? 0;
      const { x, y, scale, across } = this.trace.at(distance);
      const offset = (first + this.flow.laneOf(mark) - (LANES - 1) / 2) * PITCH * scale;
      const refused = this.down || this.cutAtBreaker || this.cutAtRegion || (mark * 0.618034) % 1 < failing;
      const fallen = refused ? Math.max(0, distance - this.gates[1].at) / span : 0;
      if (fallen < 1) draw(x + across.x * offset, y + across.y * offset, MARK * scale, fallen);
    }
  }
}

/** Tempo que leva para a fila se acomodar e o desenho deixar de mudar. */
export const SETTLED = 24;

/* Figuras de cada peça e de cada nó, na folha de pictogramas da página. */

export const figureOf: Record<NodeId | PieceId, string> = {
  crowd: 'person',
  gate: 'queue',
  cdn: 'edge',
  balancer: 'balancer',
  app: 'server',
  cache: 'cache',
  pooler: 'balancer',
  database: 'store',
  copy: 'store',
  queue: 'queue',
  worker: 'server',
  breaker: 'balancer',
  payment: 'third',
  keys: 'store',
  saga: 'credit',
  'far-app': 'region',
  'far-seats': 'ticket',
  bigger: 'server',
  replicas: 'balancer',
  connections: 'store',
  retry: 'third',
  key: 'ticket',
  forever: 'ticket',
  refuse: 'region',
  both: 'region',
  quota: 'ticket',
  open: 'person',
  waiting: 'queue',
  machines: 'server',
};

/* Posicionamento de rótulos sem colisão entre si nem com blocos alheios. */

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type TagSide = 'above' | 'below' | 'left' | 'right';

export interface TagSpec {
  id: NodeId;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  tagW: number;
  tagH: number;
  prefer: TagSide;
}

export interface TagLeader {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const SHORT_NODES: Record<'pt' | 'en', Record<NodeId, string>> = {
  pt: {
    crowd: 'Público',
    gate: 'Espera',
    cdn: 'CDN',
    balancer: 'Load balancer',
    app: 'App',
    cache: 'Cache',
    pooler: 'Pool',
    database: 'Banco',
    copy: 'Réplica',
    queue: 'Fila',
    worker: 'Worker',
    breaker: 'Breaker',
    payment: 'Provedor',
    keys: 'Chaves',
    saga: 'Estorno',
    'far-app': '2ª região',
    'far-seats': 'Assentos 2ª',
  },
  en: {
    crowd: 'Audience',
    gate: 'Waiting',
    cdn: 'CDN',
    balancer: 'Balancer',
    app: 'App',
    cache: 'Cache',
    pooler: 'Pool',
    database: 'Database',
    copy: 'Replica',
    queue: 'Queue',
    worker: 'Worker',
    breaker: 'Breaker',
    payment: 'Provider',
    keys: 'Keys',
    saga: 'Refund',
    'far-app': '2nd region',
    'far-seats': '2nd seats',
  },
};

/** Nome curto de um nó no celular, sem quebrar palavras longas no meio. */
export function shortNodeName(id: NodeId, lang: 'pt' | 'en', count = 1): string {
  const base = SHORT_NODES[lang][id];
  return count > 1 ? `${count}× ${base}` : base;
}

/**
 * Afasta portas simultâneas de ligação quando ficariam próximas demais no celular, garantindo distância
 * mínima entre centros (padrão 56 px) dentro dos limites do palco.
 */
export function placePortCenters(
  ports: readonly { id: NodeId; x: number; y: number }[],
  bounds: Size,
  minDistance = 56,
): Map<NodeId, { x: number; y: number }> {
  const pad = 26;
  const maxX = Math.max(pad, bounds.width - pad);
  const maxY = Math.max(pad, bounds.height - pad);
  const clampX = (v: number) => Math.max(pad, Math.min(maxX, v));
  const clampY = (v: number) => Math.max(pad, Math.min(maxY, v));
  const pts = ports.map((p) => ({ id: p.id, x: clampX(p.x), y: clampY(p.y) }));
  for (let iter = 0; iter < 36; iter += 1) {
    let moved = false;
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        const a = pts[i] as (typeof pts)[number];
        const b = pts[j] as (typeof pts)[number];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < minDistance) {
          const ux = d > 1e-3 ? dx / d : 1;
          const uy = d > 1e-3 ? dy / d : 0;
          const push = (minDistance - d) / 2 + 0.5;
          a.x = clampX(a.x - ux * push);
          a.y = clampY(a.y - uy * push);
          b.x = clampX(b.x + ux * push);
          b.y = clampY(b.y + uy * push);
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return new Map(pts.map((p) => [p.id, { x: p.x, y: p.y }]));
}

export const intersectArea = (a: Rect, b: Rect): number => {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
};

export const rectDistance = (a: Rect, b: Rect): number => {
  const dx = Math.max(0, a.left - b.right, b.left - a.right);
  const dy = Math.max(0, a.top - b.bottom, b.top - a.bottom);
  return Math.hypot(dx, dy);
};

const centerToBox = (rect: Rect, box: Rect): number => {
  const cx = (rect.left + rect.right) / 2;
  const cy = (rect.top + rect.bottom) / 2;
  const dx = Math.max(0, box.left - cx, cx - box.right);
  const dy = Math.max(0, box.top - cy, cy - box.bottom);
  return Math.hypot(dx, dy);
};

const closestPoint = (r: Rect, px: number, py: number) => ({
  x: Math.max(r.left, Math.min(r.right, px)),
  y: Math.max(r.top, Math.min(r.bottom, py)),
});

const padRect = (r: Rect, p: number): Rect => ({
  left: r.left - p,
  top: r.top - p,
  right: r.right + p,
  bottom: r.bottom + p,
});

/**
 * Escolhe o deslocamento `(left, top)` relativo ao centro do nó para cada `.tag`, evitando sobrepor
 * qualquer bloco `.faces`, qualquer obstáculo extra (como os chamados das 18h) ou outro `.tag`, e
 * mantendo cada rótulo mais perto do próprio bloco do que de qualquer outro.
 */
export function placeTagRects(
  specs: readonly TagSpec[],
  bounds: Size,
  obstacles: readonly Rect[] = [],
): Map<NodeId, { left: number; top: number; side: TagSide; leader: TagLeader | null }> {
  const result = new Map<NodeId, { left: number; top: number; side: TagSide; leader: TagLeader | null }>();
  if (!bounds.width || !bounds.height) return result;
  const edge = 4;
  const gap = 3;
  const ownBoxes = new Map<NodeId, Rect>(
    specs.map((s) => [
      s.id,
      { left: s.x - s.halfW, top: s.y - s.halfH, right: s.x + s.halfW, bottom: s.y + s.halfH },
    ]),
  );
  const boxOfTag = (id: NodeId) => ownBoxes.get(id) as Rect;
  const boxes: Rect[] = [
    ...specs.map((s) => padRect(boxOfTag(s.id), 1)),
    ...obstacles.map((r) => padRect(r, 4)),
  ];
  const placed: Rect[] = [];

  const sidesFor = (prefer: TagSide): TagSide[] => {
    const all: TagSide[] = ['above', 'below', 'right', 'left'];
    return [prefer, ...all.filter((d) => d !== prefer)];
  };

  const candidatesFor = (s: TagSpec, extraShift = 0): { rect: Rect; side: TagSide; rank: number }[] => {
    const list: { rect: Rect; side: TagSide; rank: number }[] = [];
    const order = sidesFor(s.prefer);
    const shifts = extraShift === 0 ? [0] : [0, extraShift, -extraShift];
    const g = extraShift === 0 ? gap : 1;
    order.forEach((side, dirIndex) => {
      const xs =
        side === 'above' || side === 'below'
          ? [s.x - s.halfW, s.x - s.tagW / 2, s.x + s.halfW - s.tagW]
          : side === 'right'
            ? [s.x + s.halfW + g]
            : [s.x - s.halfW - g - s.tagW];
      const ys =
        side === 'left' || side === 'right'
          ? [s.y - s.tagH / 2, s.y - s.halfH, s.y + s.halfH - s.tagH]
          : side === 'above'
            ? [s.y - s.halfH - g - s.tagH]
            : [s.y + s.halfH + g];
      for (const rawX of xs) {
        for (const rawY of ys) {
          for (const d of shifts) {
            const x = side === 'above' || side === 'below' ? rawX + d : rawX;
            const y = side === 'left' || side === 'right' ? rawY + d : rawY;
            const left = Math.max(edge, Math.min(bounds.width - edge - s.tagW, x));
            const top = Math.max(edge, Math.min(bounds.height - edge - s.tagH, y));
            list.push({
              rect: { left, top, right: left + s.tagW, bottom: top + s.tagH },
              side,
              rank: dirIndex * 10 + Math.abs(d) * 0.25,
            });
          }
        }
      }
    });
    return list;
  };

  type Candidate = { rect: Rect; side: TagSide; score: number };
  // Posiciona primeiro os nós mais cercados por vizinhos; os da borda têm espaço livre para fora.
  const crowding = (s: TagSpec): number => {
    let sum = 0;
    for (const o of specs) {
      if (o.id === s.id) continue;
      const d = Math.max(20, Math.hypot(o.x - s.x, o.y - s.y));
      sum += 1000 / (d * d);
    }
    return sum;
  };
  const ordered = [...specs].sort((a, b) => crowding(b) - crowding(a) || b.tagW * b.tagH - a.tagW * a.tagH);
  for (const s of ordered) {
    let best: Candidate | null = null;
    const myBox = boxOfTag(s.id);
    const others = specs.filter((o) => o.id !== s.id);
    // Direção média para longe dos vizinhos mais próximos, para evitar invadir a vaga de outro nó.
    let awayX = 0;
    let awayY = 0;
    for (const o of others) {
      const dx = s.x - o.x;
      const dy = s.y - o.y;
      const d2 = Math.max(400, dx * dx + dy * dy);
      awayX += dx / d2;
      awayY += dy / d2;
    }
    const awayLen = Math.hypot(awayX, awayY) || 1;
    awayX /= awayLen;
    awayY /= awayLen;
    // Todas as parcelas são positivas: assim que a soma passa do melhor, o candidato já perdeu. Sem esse
    // corte, a busca no diagrama cheio custa caro a cada redimensionamento.
    const consider = (rect: Rect, side: TagSide, rank: number): void => {
      const limit = best === null ? Infinity : best.score;
      const cx = (rect.left + rect.right) / 2;
      const cy = (rect.top + rect.bottom) / 2;
      const ownC2B = centerToBox(rect, myBox);
      const dirLen = Math.hypot(cx - s.x, cy - s.y) || 1;
      const awayBias = (1 - ((cx - s.x) * awayX + (cy - s.y) * awayY) / dirLen) * 18;
      let score = rank + awayBias + rectDistance(rect, myBox) * 2 + ownC2B * 0.6;
      if (score >= limit) return;
      for (const box of boxes) score += intersectArea(rect, box) * 10000;
      for (const tag of placed) score += intersectArea(rect, tag) * 10000;
      if (score >= limit) return;
      const ownCenter = Math.hypot(cx - s.x, cy - s.y);
      for (const o of others) {
        const oC2B = centerToBox(rect, boxOfTag(o.id));
        if (ownC2B + 0.5 >= oC2B) score += 50000 + (ownC2B - oC2B + 1.5) * 200;
        else if (oC2B < 56) score += (56 - oC2B) * 14;
        const oCenter = Math.hypot(cx - o.x, cy - o.y);
        if (ownCenter >= oCenter) score += 4000 + (ownCenter - oCenter + 1) * 40;
        if (score >= limit) return;
      }
      best = { rect, side, score };
    };

    for (const shift of [0, 12, 24, 36]) {
      for (const cand of candidatesFor(s, shift)) consider(cand.rect, cand.side, cand.rank);
      if (best !== null && (best as Candidate).score < 2000) break;
    }

    // Se a vizinhança imediata estiver ocupada (diagrama cheio), procura em anéis 2D próximos.
    if (best === null || (best as Candidate).score >= 2000) {
      for (const radius of [18, 30, 42, 56, 72, 92, 116]) {
        for (let a = 0; a < 24; a += 1) {
          const angle = (a * Math.PI * 2) / 24;
          const rawL = s.x + Math.cos(angle) * radius - s.tagW / 2;
          const rawT = s.y + Math.sin(angle) * radius - s.tagH / 2;
          const left = Math.max(edge, Math.min(bounds.width - edge - s.tagW, rawL));
          const top = Math.max(edge, Math.min(bounds.height - edge - s.tagH, rawT));
          const side: TagSide =
            Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle))
              ? Math.cos(angle) >= 0
                ? 'right'
                : 'left'
              : Math.sin(angle) >= 0
                ? 'below'
                : 'above';
          consider({ left, top, right: left + s.tagW, bottom: top + s.tagH }, side, 40 + radius * 0.4);
        }
        if (best !== null && (best as Candidate).score < 2000) break;
      }
    }

    if (best === null || (best as Candidate).score >= 2000) {
      const minX = Math.max(edge, Math.floor(s.x - 150));
      const maxX = Math.min(bounds.width - edge - s.tagW, Math.ceil(s.x + 150));
      const minY = Math.max(edge, Math.floor(s.y - 110));
      const maxY = Math.min(bounds.height - edge - s.tagH, Math.ceil(s.y + 110));
      for (let y = minY; y <= maxY; y += 4) {
        for (let x = minX; x <= maxX; x += 4) {
          const side: TagSide = x + s.tagW / 2 < s.x ? 'left' : 'right';
          consider({ left: x, top: y, right: x + s.tagW, bottom: y + s.tagH }, side, 120);
        }
      }
    }

    const chosen = best as Candidate | null;
    if (chosen) {
      placed.push(padRect(chosen.rect, 1));
      const gapDist = rectDistance(chosen.rect, myBox);
      let leader: TagLeader | null = null;
      if (gapDist > 18) {
        const tagCx = (chosen.rect.left + chosen.rect.right) / 2;
        const tagCy = (chosen.rect.top + chosen.rect.bottom) / 2;
        const p1 = closestPoint(myBox, tagCx, tagCy);
        const p2 = closestPoint(chosen.rect, p1.x, p1.y);
        leader = { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
      }
      result.set(s.id, {
        left: chosen.rect.left - s.x,
        top: chosen.rect.top - s.y,
        side: chosen.side,
        leader,
      });
    }
  }
  return result;
}

export interface TagNode {
  id: NodeId;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  tag: HTMLElement;
}

/** Aplica o posicionamento sem colisão aos elementos `.tag` e devolve os fios-guia dos deslocados. */
export function applyTagLayout(
  bounds: Size,
  nodes: readonly TagNode[],
  stacked: boolean,
  obstacles: readonly Rect[] = [],
): TagLeader[] {
  if (!bounds.width || !bounds.height || !nodes.length) return [];
  const preferFor = (id: NodeId): TagSide => {
    if (stacked) {
      if (id === 'payment' || id === 'saga' || id === 'copy' || id === 'cache' || id === 'keys')
        return 'above';
      return 'below';
    }
    if (id === 'payment' || id === 'saga') return 'right';
    return isTagAbove(id) ? 'above' : 'below';
  };
  const specs: TagSpec[] = nodes.map((n) => ({
    id: n.id,
    x: n.x,
    y: n.y,
    halfW: n.halfW,
    halfH: n.halfH,
    tagW: Math.max(n.tag.offsetWidth, 24),
    tagH: Math.max(n.tag.offsetHeight, 16),
    prefer: preferFor(n.id),
  }));
  const map = placeTagRects(specs, bounds, obstacles);
  const leaders: TagLeader[] = [];
  for (const n of nodes) {
    const pos = map.get(n.id);
    if (!pos) continue;
    n.tag.style.left = `${pos.left.toFixed(1)}px`;
    n.tag.style.top = `${pos.top.toFixed(1)}px`;
    n.tag.style.right = 'auto';
    n.tag.style.bottom = 'auto';
    n.tag.style.transform = 'none';
    n.tag.style.textAlign = pos.side === 'left' ? 'right' : 'left';
    if (pos.leader) leaders.push(pos.leader);
  }
  return leaders;
}

/** Desenha fios-guia de 1 px ligando nós aos rótulos que precisaram se afastar. */
export function drawTagLeaders(
  context: CanvasRenderingContext2D,
  leaders: readonly TagLeader[],
  color = 'rgba(255, 255, 255, 0.45)',
): void {
  if (!leaders.length) return;
  context.save();
  context.strokeStyle = color;
  context.lineWidth = 1;
  context.setLineDash([2, 3]);
  for (const { x1, y1, x2, y2 } of leaders) {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }
  context.restore();
}

/** Padrões de tracejado por tipo de ligação, compartilhados entre as salas e as 20h. */
export const LINK_DASHES: Partial<Record<LinkKind, number[]>> = {
  read: [5, 5],
  replicate: [2, 6],
  undo: [6, 6],
  region: [8, 5],
};

/** Desenha uma ligação partida/cortada com vão no meio e duas barras perpendiculares. */
export function drawBrokenLink(
  context: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  lineColor = '#5c5c5c',
  markColor = '#fff',
): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy * 7;
  const py = ux * 7;
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const gap = Math.min(12, len * 0.16);
  const a = { x: mx - ux * gap, y: my - uy * gap };
  const b = { x: mx + ux * gap, y: my + uy * gap };
  const line = (p: { x: number; y: number }, q: { x: number; y: number }) => {
    context.beginPath();
    context.moveTo(p.x, p.y);
    context.lineTo(q.x, q.y);
    context.stroke();
  };
  context.save();
  context.setLineDash([4, 4]);
  context.strokeStyle = lineColor;
  line(from, a);
  line(b, to);
  context.setLineDash([]);
  context.strokeStyle = markColor;
  context.lineWidth = 2;
  line({ x: a.x - px, y: a.y - py }, { x: a.x + px, y: a.y + py });
  line({ x: b.x - px, y: b.y - py }, { x: b.x + px, y: b.y + py });
  context.restore();
}
