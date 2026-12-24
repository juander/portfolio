import {
  BUYING,
  CONNECTIONS,
  CROWD,
  EXPIRY,
  FORECAST,
  NIGHT,
  PAY_FAST,
  PAY_SLOW,
  PROVIDER,
  REPLICAS,
  SEATS,
  STATIC,
  STORM,
  WARMUP,
  chargeTest,
  flowAt,
  isSlow,
  networkTest,
  passingOf,
  retryLoadOf,
  setupOf,
  simulate,
  vitalsOf,
  type Demand,
  type Loss,
  type Minute,
  type Moment,
  type Run,
  type Scenario,
  type Strain,
  type Vitals,
} from './engine';
import {
  BUDGET,
  TEAM_HOURS,
  costOf,
  encode,
  hoursOf,
  isComplete,
  isValid,
  optionsOf,
  piecesOf,
  place,
  prices,
  roomOf,
  rooms,
  waysOf,
  type Choices,
  type PieceId,
  type Refusal,
  type RoomId,
} from './rules';

/** Entrada única da experiência: a interface importa daqui. As regras estão em `rules` e as contas em `engine`. */
export * from './rules';
export {
  ABANDONED,
  ABANDONED_FOREVER,
  CONNECTIONS,
  CROWD,
  EXPIRY,
  FORECAST,
  MINUTES_PER_HOUR,
  NIGHT,
  PAY_FAST,
  PAY_SLOW,
  POOL,
  QUOTA,
  REGION,
  REPLICAS,
  SEATS,
  STORM,
  WARMUP,
  type Demand,
  type Loss,
  type Minute,
  type Strain,
  type Vitals,
} from './engine';

/* O painel de cada sala. */

export type Phase = 'before' | 'build' | 'after';

export interface Panel {
  rps: number;
  vitals: Vitals;
  /** O que limita agora; `null` quando dá conta ou ainda não foi medido. */
  strain: Strain | null;
  /** Parte das compras que o sistema aceita, de 0 a 1: o circuit breaker recusa sem aparecer como erro. */
  buying: number;
  /** Parte dos pedidos do mapa que recebe resposta, de 0 a 1. */
  map: number;
  demand: Demand;
  /** Só nas salas das 18h e das 19h: o que o teste de 20 minutos deixou. */
  ledger: Ledger | null;
  /** Quantas máquinas da aplicação existem neste painel. */
  machines: number;
  /** `false` durante a montagem (`'build'`): as peças novas ainda não passaram pelo teste de carga. */
  measured: boolean;
}

export interface Ledger {
  sold: number;
  refused: number;
  /** Das recusas, as que só existem por causa da linha partida ou da divisão dos assentos. */
  cut: number;
  /** Cobrados mais de uma vez. */
  twice: number;
  /** Pagaram e ficaram sem ingresso, sem ninguém para devolver. */
  late: number;
  /** Devolvidos sozinhos pela Saga. */
  refunded: number;
  duplicated: number;
  /** Assentos presos por quem reservou e não pagou. */
  locked: number;
  longestWait: number;
}

/** Pedidos por segundo agora, às 14h, e no teste dessa sala. */
export const NOW = 1000;
export const FIRST_TEST = 1100;

const ledgerOf = (choices: Choices, scenario: Scenario): Ledger => {
  const run = simulate(choices, scenario);
  // A mesma tarde com a linha inteira e os assentos num lugar só: o que já era recusado sem a partição.
  const whole =
    scenario === networkTest
      ? simulate({ ...choices, network: ['both'] }, { ...scenario, split: () => false }).refused
      : run.refused;
  const saga = piecesOf(choices).includes('saga');
  return {
    sold: run.sold,
    refused: run.refused,
    cut: Math.max(0, run.refused - whole),
    twice: run.twice,
    late: saga ? 0 : run.late,
    refunded: saga ? run.late + run.duplicated : 0,
    duplicated: run.duplicated,
    locked: run.locked,
    longestWait: run.longestWait,
  };
};

/** O que esta sala enxerga: as anteriores valem, as seguintes ainda não existem. */
const until = (choices: Choices, id: RoomId, inclusive: boolean): Choices => {
  const last = rooms.findIndex((room) => room.id === id);
  return Object.fromEntries(
    rooms.slice(0, last + (inclusive ? 1 : 0)).map((room) => [room.id, choices[room.id] ?? []]),
  );
};

const moments: Record<RoomId, { before: Moment; after: Moment }> = {
  machine: { before: { rps: NOW, latency: PAY_FAST }, after: { rps: FIRST_TEST, latency: PAY_FAST } },
  database: { before: { rps: FORECAST, latency: PAY_FAST }, after: { rps: FORECAST, latency: PAY_FAST } },
  payment: { before: { rps: FORECAST, latency: PAY_SLOW }, after: { rps: FORECAST, latency: PAY_SLOW } },
  charge: { before: { rps: FORECAST, latency: PAY_FAST }, after: { rps: FORECAST, latency: PAY_FAST } },
  network: { before: { rps: FORECAST, latency: PAY_FAST }, after: { rps: FORECAST, latency: PAY_FAST } },
  door: { before: { rps: FORECAST, latency: PAY_FAST }, after: { rps: FORECAST * CROWD, latency: PAY_FAST } },
};

const makePanel = (
  rps: number,
  setup: { machines: number },
  flow: ReturnType<typeof flowAt>,
  buying = flow.buy,
  ledger: Ledger | null = null,
): Panel => ({
  rps,
  vitals: vitalsOf(flow),
  strain: flow.strain,
  buying,
  map: flow.map,
  demand: flow.demand,
  ledger,
  machines: setup.machines,
  measured: true,
});

/** Antes: como a sala é encontrada. Montagem: arquitetura nova ainda sem medição. Depois: teste de carga. */
export function panelOf(id: RoomId, choices: Choices, phase: Phase): Panel {
  const known = until(choices, id, phase !== 'before');
  const setup = setupOf(known, known.door?.includes('machines') ? REPLICAS : 0);
  if (phase === 'build') {
    return {
      rps: moments[id].before.rps,
      vitals: {
        queue: 0,
        cpu: 0,
        database: 0,
        connections: { used: 0, asked: 0, pool: setup.pool, limit: setup.limit },
        threads: { used: 0, limit: setup.threads },
        mean: 0,
        p99: 0,
        errors: 0,
      },
      strain: null,
      buying: 1,
      map: 1,
      demand: { main: 0, copy: 0, reads: 0, asks: 0, threads: 0 },
      ledger: null,
      machines: setup.machines,
      measured: false,
    };
  }
  const moment = moments[id][phase];
  const rps = known.door?.includes('waiting') ? FORECAST : moment.rps;
  const flow = flowAt(setup, { ...moment, rps });
  const scenario = id === 'charge' ? chargeTest : id === 'network' ? networkTest : null;
  // Antes de decidir a sala das 19h, o lado isolado simplesmente não vende.
  const tested = id === 'network' && phase === 'before' ? { ...known, network: ['refuse' as const] } : known;
  return makePanel(
    rps,
    setup,
    flow,
    flow.buy * passingOf(setup, isSlow(moment.latency)),
    scenario && ledgerOf(tested, scenario),
  );
}

/** O cache recém-expirado, para o teste das 15h mostrar o que volta de uma vez. */
export const expiryOf = (choices: Choices): (Panel & { reads: number }) | null => {
  const known = until(choices, 'database', true);
  if (!known.database?.includes('cache')) return null;
  const setup = setupOf(known);
  return {
    ...makePanel(FORECAST, setup, flowAt(setup, { rps: FORECAST, latency: PAY_FAST, expired: true })),
    reads: FORECAST * (1 - STATIC - BUYING),
  };
};

/** O teste das 14h derruba uma máquina de propósito. */
export const outageOf = (choices: Choices): Panel => {
  const setup = setupOf(until(choices, 'machine', true));
  return makePanel(FIRST_TEST, setup, flowAt(setup, { rps: FIRST_TEST, latency: PAY_FAST, lost: true }));
};

/* O que as escolhas anteriores mudam nesta sala. */

export type Variant =
  | 'start'
  | 'choked'
  | 'small'
  | 'single'
  | 'many'
  /** 16h30: o mapa cai junto, ou as conexões ainda dão conta e o mapa segue de pé. */
  | 'dragged'
  /** O mapa sai do cache ou da réplica de leitura e segue de pé; é a compra que falha. */
  | 'apart'
  | 'calm'
  /** O mapa já falhava antes de o provedor ficar lento. */
  | 'worse'
  | 'queue'
  | 'retry'
  | 'breaker'
  | 'direct'
  | 'plain'
  | 'saga';

const paymentVariant = ({ strain, map }: ReturnType<typeof flowAt>): Variant =>
  !strain ? 'calm' : map < 0.95 ? 'dragged' : 'apart';

export function variantOf(id: RoomId, choices: Choices): Variant {
  const setup = setupOf(until(choices, id, false));
  const { has } = setup;
  switch (id) {
    case 'machine':
      return 'start';
    case 'database':
      return has('replicas') ? 'many' : has('bigger') ? 'single' : has('cdn') ? 'small' : 'choked';
    case 'door':
      return has('replicas') ? 'many' : 'single';
    case 'payment':
      if (flowAt(setup, moments.database.after).strain) return 'worse';
      return paymentVariant(flowAt(setup, moments.payment.before));
    case 'charge':
      return has('queue') ? 'queue' : has('breaker') ? 'breaker' : has('retry') ? 'retry' : 'direct';
    case 'network':
      return has('saga') ? 'saga' : 'plain';
  }
}

export interface Scene {
  variant: Variant;
  options: { piece: PieceId; refusal: Refusal | null }[];
  money: number;
  hours: number;
  /** Conexões que a compra pediria com o provedor lento, e as que existem. Só interessa às 16h30. */
  needed: number;
  available: number;
}

export function sceneOf(id: RoomId, choices: Choices): Scene {
  const known = until(choices, id, false);
  const setup = setupOf(known);
  return {
    variant: variantOf(id, choices),
    options: roomOf(id).pieces.map((piece) => {
      const placed = place(known, id, piece);
      return { piece, refusal: typeof placed === 'string' ? placed : null };
    }),
    money: BUDGET - costOf(known),
    hours: TEAM_HOURS - hoursOf(known),
    needed: Math.round(FORECAST * BUYING * PAY_SLOW),
    available: Math.min(setup.pool, setup.limit),
  };
}

/* O relatório da noite. */

export type Outcome = 'held' | 'degraded' | 'fell';

/** Aguentou: vendeu 80%, ficou no máximo 5 minutos fora e deixou menos de 1% das pessoas na mão. */
export const goals = { sold: SEATS * 0.8, down: 5, harmed: SEATS * 0.01 };
/** Caiu: menos de 60% vendido, ou metade da noite fora do ar sem chegar à meta. */
export const floor = { sold: SEATS * 0.6, down: 15 };
/** Devolver sozinho ainda aborrece: dez devolvidos pesam como uma pessoa na mão. */
const REFUND_WEIGHT = 0.1;

export type CauseId =
  | 'cpu'
  | 'alone'
  | 'connections'
  | 'scaled'
  | 'pool'
  | 'reads'
  | 'expired'
  | 'copy'
  | 'contention'
  | 'held'
  | 'storm'
  | 'threads'
  | 'gave-up'
  | 'breaker'
  | 'flicker'
  | 'provider'
  | 'isolated'
  | 'unrehearsed'
  | 'processing'
  | 'throttled'
  | 'twice'
  | 'late'
  | 'refunded'
  | 'abandoned'
  | 'overlap'
  | 'quota';

export type During = 'expired' | 'slow';

/** O provedor lento só mexe com as conexões de quem espera por ele com uma delas na mão. */
const duringOf = (minute: number, has: (piece: PieceId) => boolean): During | null =>
  has('cache') && minute === NIGHT.expired
    ? 'expired'
    : NIGHT.slow(minute) && !has('queue') && !has('breaker')
      ? 'slow'
      : null;

export interface Cause {
  id: CauseId;
  /** A sala e a escolha que levaram a isto; `null` é ter seguido sem mexer. */
  room: RoomId;
  piece: PieceId | null;
  /** Minutos depois das 20h em que apareceu. */
  minute: number;
  /** Compras, pessoas ou assentos afetados. */
  amount: number;
  /** O que acontecia naquele minuto e empurrou o sistema até aqui. */
  during: During | null;
  /** Parte dos pedidos do mapa respondida naquele minuto, de 0 a 1, e se ele era lido da réplica de leitura. */
  map: number;
  aside: boolean;
  /** Os dois números da frase, em geral quanto veio e quanto cabia. O texto de cada causa diz o que são. */
  values: readonly [number, number];
}

export interface Report {
  outcome: Outcome;
  sold: number;
  /** Tentativas de compra que o sistema recusou com assento ainda livre. */
  refused: number;
  duplicated: number;
  /** Cobranças que não deviam existir: repetidas ou sem ingresso, e sem devolução automática. */
  undue: number;
  refunded: number;
  locked: number;
  cost: number;
  hours: number;
  downMinutes: number;
  /** Lugares que terminaram sem dono, fora os presos em reserva sem prazo. */
  left: number;
  /** Primeiro minuto sem lugar livre, e o primeiro em que também não havia reserva a vencer nem compra na fila. */
  fullAt: number | null;
  soldOutAt: number | null;
  longestWait: number;
  /** Pessoas com um problema para resolver, na conta que decide o desfecho. */
  harmed: number;
  /** Onde a noite cedeu; `null` quando aguentou. */
  gaveWay: Cause | null;
  /** Em ordem de sala. */
  causes: Cause[];
  minutes: Minute[];
}

/** Abaixo disto a consequência existe, mas não entra na história da noite. */
const NOTICEABLE = SEATS * 0.005;

const firstWhen = (happens: (minute: number) => boolean): number => {
  let minute = 0;
  while (minute < NIGHT.minutes && !happens(minute)) minute += 1;
  return minute;
};

function causesOf(choices: Choices, run: Run): Cause[] {
  const { has } = setupOf(choices);
  const chosen = (id: RoomId, ...among: PieceId[]) =>
    (choices[id] ?? []).find((piece) => !among.length || among.includes(piece)) ?? null;
  const causes: Cause[] = [];
  const push = (
    id: CauseId,
    room: RoomId,
    piece: PieceId | null,
    amount: number,
    minute: number,
    values: readonly [number, number],
  ) =>
    causes.push({
      id,
      room,
      piece,
      amount,
      minute,
      during: duringOf(minute, has),
      map: run.minutes[minute]?.map ?? 1,
      aside: has('copy'),
      values,
    });
  const add = (
    id: CauseId,
    room: RoomId,
    piece: PieceId | null,
    amount: number,
    minute: number,
    values: readonly [number, number] = [0, 0],
  ) => {
    if (amount >= NOTICEABLE) push(id, room, piece, amount, minute, values);
  };
  /** Dinheiro e lugar de gente: a partir de uma pessoa, o relatório diz de onde veio. */
  const addPeople = (...[id, room, piece, amount, minute, values = [0, 0]]: Parameters<typeof add>) => {
    if (amount >= 0.25) push(id, room, piece, Math.max(1, amount), minute, values);
  };

  const firstSplit = firstWhen(NIGHT.split);
  const firstSlow = firstWhen(NIGHT.slow);
  for (const [loss, entry] of Object.entries(run.losses) as [Loss, { amount: number; minute: number }][]) {
    const { amount, minute } = entry;
    const now = run.minutes[minute];
    if (!now) continue;
    const { rps, vitals, demand } = now;
    const { asked, limit, pool } = vitals.connections;
    const effective = Math.min(pool, limit);
    const setup = setupOf(choices, has('machines') && minute >= WARMUP ? REPLICAS : 0);
    const compute = chosen('machine', 'bigger', 'replicas') ?? chosen('machine');
    switch (loss) {
      case 'cpu': {
        const storming = has('retry') && !has('breaker');
        const slow = (storming ? NIGHT.slowAfterStorm : NIGHT.slow)(minute);
        const load =
          rps * (has('cdn') ? 1 - STATIC : 1) + retryLoadOf(setup, rps, slow ? PAY_SLOW : PAY_FAST);
        const lost = NIGHT.lost(minute) ? 1 - 1 / setup.machines : 1;
        add('cpu', 'machine', compute, amount, minute, [load, setup.cpu * lost]);
        break;
      }
      case 'down':
        add('alone', 'machine', compute, amount, firstWhen(NIGHT.lost));
        break;
      case 'refused-connections':
        if (setup.machines > REPLICAS) add('scaled', 'door', 'machines', amount, minute, [asked, limit]);
        else add('connections', 'database', chosen('database'), amount, minute, [asked, limit]);
        break;
      case 'pool':
        add('pool', 'database', chosen('database'), amount, minute, [demand.asks, effective]);
        break;
      case 'reads':
        add('reads', 'database', chosen('database'), amount, minute, [demand.reads, demand.main]);
        break;
      case 'expired':
      case 'copy': {
        const capacity = has('copy') ? demand.copy : demand.main;
        const piece = loss === 'copy' ? 'copy' : 'cache';
        add(loss, 'database', piece, amount, minute, [demand.reads, demand.reads / Math.max(capacity, 0.01)]);
        break;
      }
      case 'contention':
        add('contention', 'database', 'connections', amount, minute, [
          Math.max(vitals.connections.used, CONNECTIONS + 1),
          CONNECTIONS,
        ]);
        break;
      case 'held':
        add('held', 'payment', null, amount, minute, [PAY_SLOW, effective]);
        break;
      case 'storm':
        add('storm', 'payment', 'retry', amount, minute, [STORM, effective]);
        break;
      case 'threads':
        add('threads', 'payment', chosen('payment'), amount, minute, [demand.threads, vitals.threads.limit]);
        break;
      case 'gave-up':
        add('gave-up', 'payment', null, amount, firstSlow, [PAY_SLOW, 0]);
        break;
      case 'breaker':
        add('breaker', 'payment', 'breaker', amount, firstSlow);
        break;
      case 'flicker':
        add('flicker', 'payment', chosen('payment'), amount, minute);
        break;
      case 'provider':
        add('provider', 'door', chosen('door'), amount, minute, [rps * BUYING * now.served, PROVIDER]);
        break;
      case 'isolated':
        add('isolated', 'network', 'refuse', amount, firstSplit);
        break;
      case 'quota':
      case 'throttled':
      case 'abandoned':
        break;
      case 'unrehearsed': {
        // A culpa é da peça que passou da conta de horas, não da última.
        let hours = 0;
        for (const room of rooms)
          for (const piece of choices[room.id] ?? []) {
            const over = hours > TEAM_HOURS;
            hours += prices[piece].hours;
            if (!over && hours > TEAM_HOURS)
              add('unrehearsed', room.id, piece, amount, minute, [hoursOf(choices), TEAM_HOURS]);
          }
        break;
      }
    }
  }

  addPeople('twice', 'charge', chosen('charge'), run.twice, firstSlow);
  if (has('saga')) addPeople('refunded', 'charge', 'saga', run.late + run.duplicated, firstSplit);
  else {
    const waited: [number, number] = [has('queue') ? run.longestWait : 0, choices.payment?.length ? 0 : 1];
    addPeople('late', 'charge', chosen('charge'), run.late, firstSlow, waited);
    addPeople('overlap', 'network', 'both', run.duplicated, firstSplit);
  }
  if (has('queue')) {
    const waiting = Math.max(...run.minutes.map(({ processing }) => processing));
    add('processing', 'payment', 'queue', waiting, firstSlow, [run.longestWait, EXPIRY]);
  }
  if (has('waiting')) {
    const half = NIGHT.minutes / 2;
    const dropped = run.losses.throttled?.amount ?? 0;
    const missing = SEATS - (run.minutes[half]?.sold ?? 0) - run.locked;
    add('throttled', 'door', 'waiting', Math.max(missing, dropped), half, [missing, dropped]);
  }
  if (has('forever'))
    add('abandoned', 'charge', 'forever', run.locked, 0, [run.losses.abandoned?.amount ?? 0, 0]);
  if (has('quota')) {
    const quotaLoss = run.losses.quota;
    const leftOther = Math.min(...run.left) < 1 ? Math.max(...run.left) : 0;
    if (quotaLoss) add('quota', 'network', 'quota', quotaLoss.amount, quotaLoss.minute, [leftOther, 0]);
    else if (leftOther >= NOTICEABLE) add('quota', 'network', 'quota', leftOther, firstSplit, [leftOther, 0]);
  }

  const order = (cause: Cause) => rooms.findIndex(({ id }) => id === cause.room);
  return causes.sort((a, b) => order(a) - order(b) || b.amount - a.amount);
}

/** O que a noite deixou, sem a história de como chegou lá. */
export interface Tally {
  outcome: Outcome;
  sold: number;
  undue: number;
  refunded: number;
  harmed: number;
  downMinutes: number;
}

function tallyOf(choices: Choices, run: Run): Tally {
  const saga = piecesOf(choices).includes('saga');
  const { sold, downMinutes } = run;
  const refunded = saga ? run.late + run.duplicated : 0;
  const undue = run.twice + (saga ? 0 : run.late);
  const harmed = undue + (saga ? 0 : run.duplicated) + refunded * REFUND_WEIGHT;
  const outcome: Outcome =
    sold < floor.sold || (downMinutes >= floor.down && sold < goals.sold)
      ? 'fell'
      : sold >= goals.sold && downMinutes <= goals.down && harmed <= goals.harmed
        ? 'held'
        : 'degraded';
  return { outcome, sold, undue, refunded, harmed, downMinutes };
}

export function reportOf(choices: Choices): Report {
  if (!isComplete(choices)) throw new Error('A noite só abre com as seis salas decididas.');
  const run = simulate(choices);
  const { outcome, undue, refunded, harmed } = tallyOf(choices, run);
  const causes = causesOf(choices, run);
  const people: CauseId[] = ['twice', 'late', 'refunded', 'overlap'];
  /** Preço combinado, e não defeito: conta na história, mas não derruba ninguém. */
  const agreed: CauseId[] = ['abandoned', 'processing', 'throttled'];
  const human = causes.filter(({ id }) => people.includes(id));
  // Vendeu tudo o que havia e ainda faltou: o problema são os assentos presos ou vendidos em dobro.
  const seats = causes.filter(({ id }) => id === 'abandoned' || id === 'overlap' || id === 'refunded');
  const systemic = causes.filter(({ id }) => !people.includes(id) && !agreed.includes(id));
  const soldOut = run.left[0] + run.left[1] < NOTICEABLE;
  const suspects =
    run.downMinutes > goals.down ? systemic : run.sold >= goals.sold ? human : soldOut ? seats : systemic;
  const heaviest = (list: Cause[]) =>
    list.reduce<Cause | null>((a, b) => (a && a.amount >= b.amount ? a : b), null);
  return {
    outcome,
    sold: Math.round(run.sold),
    refused: Math.round(run.refused),
    duplicated: Math.round(run.duplicated),
    undue: Math.round(undue),
    refunded: Math.round(refunded),
    locked: Math.round(run.locked),
    left: Math.max(0, Math.round(SEATS - run.sold - run.locked)),
    fullAt: run.fullAt,
    harmed,
    cost: costOf(choices),
    hours: hoursOf(choices),
    downMinutes: run.downMinutes,
    soldOutAt: run.soldOutAt,
    longestWait: run.longestWait,
    gaveWay: outcome === 'held' ? null : (heaviest(suspects) ?? heaviest(causes)),
    causes,
    minutes: run.minutes,
  };
}

/* O que mudaria com outra escolha. */

export interface WhatIf {
  room: RoomId;
  /** O que ficaria na sala, e o que havia nela. */
  pieces: readonly PieceId[];
  before: readonly PieceId[];
  outcome: Outcome;
  sold: number;
}

/** Duas trocas juntas, para a noite que nenhuma troca sozinha muda. */
export interface Pair {
  swaps: readonly [WhatIf, WhatIf];
  outcome: Outcome;
  sold: number;
}

const rank: Record<Outcome, number> = { fell: 0, degraded: 1, held: 2 };

/** As noites vizinhas se repetem entre as trocas: cada uma é calculada uma vez por relatório. */
const tallies = (): ((choices: Choices) => Tally) => {
  const known = new Map<string, Tally>();
  return (choices) => {
    const code = encode(choices);
    const found = known.get(code) ?? tallyOf(choices, simulate(choices));
    known.set(code, found);
    return found;
  };
};

const optionOf = (choices: Choices, id: RoomId, other: Choices, { outcome, sold }: Tally): WhatIf => ({
  room: id,
  pieces: other[id] ?? [],
  before: choices[id] ?? [],
  outcome,
  sold: Math.round(sold),
});

/**
 * Uma troca só, em cada sala. Se a noite não aguentou, a troca que mais ajudaria; se aguentou, a que a teria
 * derrubado: é ela que mostra o que segurava o resto.
 */
export function whatIf(choices: Choices, tally = tallies()): WhatIf[] {
  const now = tally(choices);
  const seek = now.outcome === 'held' ? -1 : 1;
  return rooms.flatMap(({ id }) => {
    const best = waysOf(choices, id)
      .map((other) => optionOf(choices, id, other, tally(other)))
      .filter(({ outcome }) => (rank[outcome] - rank[now.outcome]) * seek > 0)
      .sort(
        (a, b) =>
          (rank[b.outcome] - rank[a.outcome]) * seek ||
          a.pieces.length - b.pieces.length ||
          (b.sold - a.sold) * seek,
      )[0];
    return best ? [best] : [];
  });
}

/** Quantas peças entram ou saem de uma sala. */
const movesOf = (before: readonly PieceId[], after: readonly PieceId[]): number =>
  after.filter((piece) => !before.includes(piece)).length +
  before.filter((piece) => !after.includes(piece)).length;

/** Todas as formas válidas de decidir duas salas, mantidas as outras: as que não mexem nas duas já foram vistas. */
const bothWays = (choices: Choices, first: RoomId, second: RoomId): Choices[] =>
  optionsOf(first).flatMap((one) =>
    optionsOf(second)
      .map((two) => ({ ...choices, [first]: one, [second]: two }))
      .filter(isValid),
  );

/**
 * O melhor par de trocas: o que chega mais longe e, entre iguais, o que mexe em menos peças e vende mais. As
 * trocas menores vêm primeiro, e a busca para quando uma já aguenta: maior do que ela, nenhuma ganharia.
 * Cada `yield` é uma tentativa: quem mostra o relatório pode soltar a tela entre elas.
 */
export function* seekPair(choices: Choices, tally = tallies()): Generator<void, Pair | null> {
  const now = tally(choices);
  const moved = (id: RoomId, other: Choices) => movesOf(choices[id] ?? [], other[id] ?? []);
  const tries = rooms.flatMap(({ id: first }, index) =>
    rooms.slice(index + 1).flatMap(({ id: second }) =>
      bothWays(choices, first, second).map((other) => ({
        first,
        second,
        other,
        moves: moved(first, other) + moved(second, other),
      })),
    ),
  );
  tries.sort((a, b) => a.moves - b.moves);
  let best: { try: (typeof tries)[number]; result: Tally } | null = null;
  for (const one of tries) {
    yield;
    if (best?.result.outcome === 'held' && one.moves > best.try.moves) break;
    const result = tally(one.other);
    if (rank[result.outcome] <= rank[(best?.result ?? now).outcome]) {
      const tied = best && result.outcome === best.result.outcome && one.moves === best.try.moves;
      if (!tied || !best || result.sold <= best.result.sold) continue;
    }
    best = { try: one, result };
  }
  if (!best) return null;
  const { first, second, other } = best.try;
  const { result } = best;
  return {
    swaps: [optionOf(choices, first, other, result), optionOf(choices, second, other, result)],
    outcome: result.outcome,
    sold: Math.round(result.sold),
  };
}

/** O mesmo par, de uma vez só. */
export function bestPair(choices: Choices, tally = tallies()): Pair | null {
  const search = seekPair(choices, tally);
  for (;;) {
    const step = search.next();
    if (step.done) return step.value;
  }
}

/**
 * O relatório só cobra uma escolha quando outra, na mesma sala, teria feito uma noite melhor: desfecho melhor ou,
 * com o mesmo desfecho, algum ganho visível sem perda em outra conta.
 */
/** Causas em que a sala errou pelo que faltou: vale também a troca que mantém a peça e acrescenta outra. */
const lacking: ReadonlySet<CauseId> = new Set([
  'cpu',
  'alone',
  'reads',
  'connections',
  'pool',
  'twice',
  'late',
]);

export function regretOf(choices: Choices, tally = tallies()): (cause: Cause) => boolean {
  const now = tally(choices);
  const better = (other: Tally) => {
    const step = rank[other.outcome] - rank[now.outcome];
    if (step) return step > 0;
    const gains = [
      (other.sold - now.sold) / NOTICEABLE,
      (now.harmed - other.harmed) / (goals.harmed / 8),
      now.downMinutes - other.downMinutes,
    ];
    return gains.some((gain) => gain >= 1) && gains.every((gain) => gain > -1);
  };
  return ({ id, room, piece }) =>
    waysOf(choices, room).some((other) => {
      const pieces = other[room] ?? [];
      const same = !lacking.has(id) && (piece ? pieces.includes(piece) : pieces.length === 0);
      return !same && better(tally(other));
    });
}

export interface Verdict {
  report: Report;
  regretted: (cause: Cause) => boolean;
  swaps: WhatIf[];
  /** A busca do par, só quando nenhuma troca sozinha muda a noite. */
  pair: Generator<void, Pair | null> | null;
}

export function verdictOf(choices: Choices): Verdict {
  const report = reportOf(choices);
  const tally = tallies();
  const swaps = whatIf(choices, tally);
  return {
    report,
    regretted: regretOf(choices, tally),
    swaps,
    pair: swaps.length || report.outcome === 'held' ? null : seekPair(choices, tally),
  };
}
