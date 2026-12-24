import { TEAM_HOURS, hoursOf, piecesOf, type Choices, type PieceId } from './rules';

/** O sistema como capacidade e filas. Puro: as mesmas escolhas dão sempre os mesmos números. */

/* Medidas do sistema. */

/** Pedidos por segundo que a produtora previu para as 20h; vêm três vezes mais. */
export const FORECAST = 2000;
export const CROWD = 3;
export const SEATS = 40_000;
/** De cada pedido: metade é arquivo estático, 1,5% é compra e o resto é leitura do mapa de assentos. */
export const STATIC = 0.5;
export const BUYING = 0.018;

export const MACHINE = 1050;
export const BIGGER = 4000;
/** As réplicas são máquinas menores: cabem mais e custam menos cada uma. */
export const REPLICA = 380;
export const REPLICAS = 10;
export const POOL = 20;
export const CONNECTIONS = 150;
/** Pedidos que cada máquina segura ao mesmo tempo (threads). Quem espera algo de fora ocupa uma até o fim. */
const THREADS = { machine: 80, bigger: 300, replica: 50 };
/** Segundos com uma thread na mão: um arquivo estático e uma página, fora o que se espera do pagamento. */
const BRIEF = { still: 0.005, page: 0.02 };
/** Tempo que a compra espera uma conexão livre antes de virar erro (timeout do pool, em segundos). */
const STALL = 5;
const WIDE_POOL = 50;
const WIDE_CONNECTIONS = 500;
const POOLED = 100;

/** Banco de 16 núcleos: milissegundos de processador por segundo. */
const DB_CPU = 16_000;
/** Réplica de leitura dedicada: sem escrita nem lock de venda, atende mais leituras do mapa. */
const COPY_CPU = 28_000;
/** Por consulta: processador gasto (ms) e tempo com a conexão na mão, sem fila (s). */
const query = {
  map: { cpu: 14, held: 0.012 },
  buy: { cpu: 20, held: 0.04 },
  session: { cpu: 1, held: 0.002 },
};
export const CACHE_MISS = 0.05;
/** Na expiração simultânea do cache, várias requisições refazem a mesma consulta juntas. */
const STAMPEDE = 1.15;

export const PAY_FAST = 0.3;
export const PAY_SLOW = 8;
const PAY_TIMEOUT = 2;
/** Três tentativas em cada uma de três camadas. */
export const ATTEMPTS = 3;
export const STORM = ATTEMPTS ** 3;
/** Cobranças por segundo que o provedor aceita, e quantas o worker faz ao mesmo tempo. */
export const PROVIDER = 60;
const WORKERS = 40;

/** Quanto alguém espera, em média, antes de desistir (s). */
const PATIENCE = 4;

export interface Setup {
  has: (piece: PieceId) => boolean;
  /** Pedidos por segundo que as máquinas aguentam, e quantas são. */
  cpu: number;
  machines: number;
  /** Pedidos que a aplicação inteira segura ao mesmo tempo. */
  threads: number;
  /** Tamanho do pool efetivo da aplicação (ou do pooler, se houver) diante do banco. */
  pool: number;
  /** Conexões que o sistema tenta abrir no banco principal, e o limite que o banco aceita. */
  asked: number;
  limit: number;
}

/** `extra` são as máquinas que sobem às 19h58. */
export function setupOf(choices: Choices, extra = 0): Setup {
  const pieces = new Set(piecesOf(choices));
  const has = (piece: PieceId) => pieces.has(piece);
  const machines = has('replicas') ? REPLICAS + extra : 1;
  const wide = has('connections');
  const wanted = machines * (wide ? WIDE_POOL : POOL);
  const limit = wide ? WIDE_CONNECTIONS : CONNECTIONS;
  const pool = has('pooler') ? Math.min(wanted, POOLED) : wanted;
  return {
    has,
    machines,
    threads: has('bigger') ? THREADS.bigger : has('replicas') ? machines * THREADS.replica : THREADS.machine,
    cpu: has('bigger') ? BIGGER : has('replicas') ? machines * REPLICA : MACHINE,
    pool,
    asked: pool,
    limit,
  };
}

/**
 * Parte dos pedidos atendida por um conjunto finito de conexões. Cada pedido segura uma conexão pelo tempo da
 * consulta, que cresce com o uso do banco, mais o tempo fixo de quem espera algo de fora (Little: conexões
 * em uso = chegadas x tempo). É a menor raiz de f · (busy / (1 − f · use) + held) = connections.
 */
export function servedBy(connections: number, busy: number, use: number, held: number): number {
  if (use < 1 && busy / (1 - use) + held <= connections) return 1;
  const a = held * use;
  const b = busy + held + connections * use;
  return a === 0 ? connections / b : (b - Math.sqrt(b * b - 4 * a * connections)) / (2 * a);
}

/* Um instante do sistema. */

export type Strain =
  | 'cpu'
  | 'down'
  | 'refused-connections'
  | 'pool'
  | 'reads'
  | 'expired'
  | 'copy'
  | 'contention'
  | 'held'
  | 'storm'
  | 'threads';

export interface Moment {
  /** Pedidos por segundo na entrada. */
  rps: number;
  /** Segundos que o provedor de pagamento leva para responder. */
  latency: number;
  /** O cache acabou de expirar inteiro. */
  expired?: boolean;
  /** Uma máquina parou. */
  lost?: boolean;
}

export interface Vitals {
  /** Pedidos à espera. */
  queue: number;
  /** Uso de processador das máquinas e do banco, de 0 a 1. */
  cpu: number;
  database: number;
  /** `used`: em uso no banco; `asked`: pedidas pela aplicação; `pool`: tamanho do pool efetivo; `limit`: limite do banco. */
  connections: { used: number; asked: number; pool: number; limit: number };
  /** Pedidos em andamento na aplicação e quantos cabem ao mesmo tempo. */
  threads: { used: number; limit: number };
  /** Segundos. */
  mean: number;
  p99: number;
  /** Parte dos pedidos que falhou, de 0 a 1. */
  errors: number;
}

/** O que chegou a cada limite, para comparar com o que cabia. */
export interface Demand {
  /** Quantas vezes o processador do banco principal e o da réplica de leitura foram pedidos. */
  main: number;
  copy: number;
  /** Leituras do mapa por segundo que não saíram do cache, e pedidos por segundo que disputavam as conexões. */
  reads: number;
  asks: number;
  /** Pedidos que ficariam em andamento se houvesse thread para todos. */
  threads: number;
}

export interface Flow extends Vitals {
  /** Parte das leituras do mapa e das compras que o sistema atende. */
  map: number;
  buy: number;
  /** O que ainda responde, seja mapa ou compra: se isto some, as máquinas são dadas como mortas. */
  core: number;
  demand: Demand;
  strain: Strain | null;
}

export const isSlow = (latency: number) => latency > PAY_TIMEOUT;

/** Segundos que uma compra segura a conexão enquanto espera o provedor. */
export function holdOf({ has }: Setup, latency: number): number {
  if (has('queue')) return 0;
  if (!isSlow(latency)) return latency;
  if (has('breaker')) return 0.1;
  return has('retry') ? STORM * PAY_TIMEOUT : latency;
}

/** Carga extra na aplicação quando retry + circuit breaker retentam o erro rápido. */
export const retryLoadOf = ({ has }: Setup, rps: number, latency: number): number =>
  has('retry') && has('breaker') && isSlow(latency)
    ? rps * BUYING * (1 - PROBES) * (ATTEMPTS * ATTEMPTS - 1)
    : 0;

export function flowAt(setup: Setup, { rps, latency, expired = false, lost = false }: Moment): Flow {
  const { has } = setup;
  const capacity = lost ? (setup.machines === 1 ? 0 : setup.cpu * (1 - 1 / setup.machines)) : setup.cpu;
  // Com circuit breaker + retry, as camadas de cima ainda retentam o erro rápido na própria aplicação.
  const load = rps * (has('cdn') ? 1 - STATIC : 1) + retryLoadOf(setup, rps, latency);
  const cpu = capacity ? load / capacity : 1;
  // Acima do limite, a máquina ainda gasta tempo com quem já desistiu: por isso o quadrado.
  const app = capacity ? Math.min(1, 1 / cpu) ** 2 : 0;

  const reads = rps * (1 - STATIC - BUYING) * app;
  const buys = rps * BUYING * app;
  const cached = has('cache');
  const fromCache = cached && !expired ? 1 - CACHE_MISS : 0;
  const misses = reads * (cached && expired ? STAMPEDE : 1 - fromCache);
  // Várias máquinas não dividem a memória: sem cache, a sessão vai para o banco que atende aquela página.
  const shared = setup.machines > 1 && !cached;
  const connections = Math.min(setup.pool, setup.limit);
  const mapReads = has('copy') ? 0 : misses;
  const sessions = shared ? buys + mapReads : 0;
  const cost = (key: 'cpu' | 'held') =>
    mapReads * query.map[key] + buys * query.buy[key] + sessions * query.session[key];
  const cpuCost = cost('cpu') / DB_CPU;
  const heldCost = cost('held');
  const holdCost = buys * holdOf(setup, latency);

  /** O banco principal quando a aplicação deixa passar a parte `open` dos pedidos. */
  const mainAt = (open: number) => {
    const base = cpuCost * open;
    const busy = heldCost * open;
    const hold = holdCost * open;
    // Disputa nos 16 núcleos só aparece quando há muitas conexões ativas ao mesmo tempo.
    const active = Math.min(connections, base < 1 ? busy / (1 - base) : connections);
    const dbYield = 1 / (1 + Math.max(0, active - CONNECTIONS) / 150);
    const use = base / dbYield;
    const full = use < 1 ? busy / (1 - use) + hold : Infinity;
    const crowded = full > connections;
    const rejected = crowded && setup.asked > setup.limit;
    // As máquinas que não conseguiram abrir conexão erram tudo o que pedem ao banco.
    const served = servedBy(connections, busy, use, hold) * (rejected ? setup.limit / setup.asked : 1);
    return { busy, hold, dbYield, use, full, rejected, served };
  };

  /*
   * Threads (Little de novo): a compra que espera o provedor ocupa uma até o fim, e a que espera uma conexão
   * livre ocupa até desistir. Quando acabam, ninguém é atendido, nem quem só queria o mapa do cache.
   */
  const threads = setup.threads * (lost ? 1 - 1 / setup.machines : 1);
  const brief = rps * app * (has('cdn') ? 0 : STATIC) * BRIEF.still + (reads + buys) * BRIEF.page;
  const waitsOutside = isSlow(latency) && !has('queue') && !has('breaker');
  const stall = waitsOutside ? STALL * (has('retry') ? ATTEMPTS * ATTEMPTS : 1) : 0;
  const inFlight = (open: number, served: number) =>
    open * (brief + served * holdCost + (1 - served) * buys * stall);
  let open = 1;
  let main = mainAt(1);
  const wanted = inFlight(1, main.served);
  if (wanted > threads) {
    let [low, high] = [0, 1];
    for (let step = 0; step < 12; step += 1) {
      open = (low + high) / 2;
      main = mainAt(open);
      if (inFlight(open, main.served) > threads) high = open;
      else low = open;
    }
  }
  const { busy, hold, dbYield, use, full, rejected, served } = main;

  const copyUse = has('copy') ? (open * (misses * query.map.cpu + (shared ? reads : 0))) / COPY_CPU : 0;
  const copyBusy = open * (misses * query.map.held + (shared ? reads * query.session.held : 0));
  const copied = has('copy') ? servedBy(connections, copyBusy, copyUse, 0) : 1;
  // Só a leitura que não saiu do cache depende de um banco: o principal ou a réplica de leitura.
  const answered = fromCache + (1 - fromCache) * (has('copy') ? copied : served);
  const map = app * open * answered;
  // Quem não vê o mapa não escolhe assento; quem vê ainda precisa do banco principal.
  const buy = app * open * Math.min(served, answered);
  // Com o processador do banco pedido além do que ele tem, é ele que está cheio, e não as conexões.
  const drained = use >= 1 && 1 / use <= connections / (busy + hold);
  const database = drained ? 1 : Math.min(1, served * use);

  const tightest = Math.min(app, open, served, answered);
  let strain: Strain | null;
  if (lost && app === 0) strain = 'down';
  else if (tightest > 0.999) strain = null;
  else if (app === tightest) strain = 'cpu';
  else if (open === tightest) strain = 'threads';
  else if (has('copy') && answered < served)
    strain =
      copyUse >= 1 && 1 / copyUse <= connections / copyBusy
        ? cached && expired
          ? 'expired'
          : 'copy'
        : 'pool';
  else if (waitsOutside && hold * served > connections * 0.4) strain = has('retry') ? 'storm' : 'held';
  else if (rejected) strain = 'refused-connections';
  else if (cached && expired) strain = 'expired';
  else if (dbYield < 0.85) strain = 'contention';
  else strain = drained ? 'reads' : 'pool';

  // Fila com desistência: a espera cresce até sobrar só quem cabe.
  const waitFor = (share: number) => PATIENCE * -Math.log(Math.max(share, 0.05));
  const page = 0.03 / Math.max(0.05, 1 - Math.min(cpu, 0.95)) + (cpu > 1 ? PATIENCE * Math.log(cpu) : 0);
  const reading = fromCache
    ? 0.005
    : query.map.held / Math.max(0.05, 1 - (has('copy') ? Math.min(1, copyUse * copied) : database));
  const mapWait = waitFor(open * answered);
  const looking = page + mapWait + reading;
  const paying = has('queue') ? 0 : Math.min(latency, has('breaker') || has('retry') ? PAY_TIMEOUT : latency);
  const buyWait = page + waitFor(open * Math.min(served, answered)) + query.buy.held + paying;
  const still = has('cdn') ? 0.02 : page;
  const looks = 1 - STATIC - BUYING;
  return {
    queue: Math.round(
      PATIENCE *
        rps *
        (looks * (1 - map) + BUYING * (1 - buy) + (has('cdn') ? 0 : STATIC * (1 - app * open))),
    ),
    cpu: Math.min(1, cpu),
    database,
    connections: {
      used: Math.round(Math.min(connections, full)),
      asked: Math.round(Math.min(setup.asked, full)),
      pool: setup.pool,
      limit: setup.limit,
    },
    threads: {
      used: Math.round(Math.min(threads, inFlight(open, served))),
      limit: Math.round(threads),
    },
    mean: STATIC * still + looks * looking + BUYING * buyWait,
    // Compras são 1,8% dos pedidos: o 1% que mais espera sai delas.
    p99: Math.max(4.6 * (page + reading) + 2 * mapWait, buyWait),
    errors: looks * (1 - map) + BUYING * (1 - buy) + (has('cdn') ? 0 : STATIC * (1 - app * open)),
    map,
    buy,
    core: app * open * Math.max(served, answered),
    demand: {
      main: use,
      copy: copyUse,
      reads: open * misses,
      asks: open * (has('copy') && answered < served ? misses : buys + mapReads),
      threads: wanted,
    },
    strain,
  };
}

export const vitalsOf = ({
  queue,
  cpu,
  database,
  connections,
  threads,
  mean,
  p99,
  errors,
}: Flow): Vitals => ({
  queue,
  cpu,
  database,
  connections,
  threads,
  mean,
  p99,
  errors,
});

/* O tempo passando, de minuto em minuto. Serve para os testes da tarde e para as 20h. */

/** Reserva: minutos até vencer, e a parte de quem reserva e não paga (normal e sem prazo). */
export const EXPIRY = 7;
export const ABANDONED = 0.1;
export const ABANDONED_FOREVER = 0.28;
const ABANDONED_FOREVER_WAITING = 0.18;
/** Minutos até alguém notar que o worker cobra reserva vencida e corrigir. */
const REACTION = 3;
/** Parte de quem fecha a página antes de o provedor lento responder, quando a compra espera por ele. */
const GAVE_UP = 0.3;
/** Destes, a parte cuja cobrança passou mesmo assim: pagou e ficou sem ingresso. */
const GAVE_UP_CHARGED = 0.2;
/** Parte de quem espera fora na sala de espera e desiste antes de entrar. */
const WAITING_DROP = 0.08;
/** Parte das compras que vem da segunda região, e a parte dos assentos que a cota dá a ela. */
export const REGION = 0.3;
export const QUOTA = 0.4;
/** Tentativa perdida porque o mapa mostrado estava atrasado: o assento já era de outra pessoa. */
const STALE = { none: 0.02, cache: 0.08, copy: 0.05 };
/** Cobrança que falha à toa num dia normal; tentar de novo recupera. */
const FLICKER = 0.03;
/** Com o circuit breaker aberto, só passam as chamadas que testam se o provedor voltou. */
const PROBES = 0.05;
/** Com tentativas em cascata e o provedor lento, a parte das compras que ainda recebe resposta. */
const RESCUED = 0.3;
/** Reserva paga depois de vencer, sem fila: quem deixou para o último minuto. */
const LAST_MINUTE = { fast: 0.005, slow: 0.012 };
/** Parte das cobranças que se repete, por caminho e com o provedor lento ou não. */
const REPEATED = {
  direct: { fast: 0.002, slow: 0.06 },
  breaker: { fast: 0.002, slow: 0.1 },
  retry: { fast: 0.015, slow: 1 },
  /** Entrega ao menos uma vez: a mensagem volta quando a confirmação demora. */
  queue: { fast: 0.015, slow: 0.3 },
};
/** Parte de quem recebeu erro que atualiza a página no minuto seguinte. */
const REFRESH = 0.4;
/** Abaixo disso por dois minutos, as máquinas são dadas como mortas e reiniciam juntas. */
const DYING = 0.25;
const RESTART = 3;
/** Com menos lugares do que isto por vender, o número arredondado já diz que acabou. */
const SOLD_OUT = 50;
/** Minutos parados por hora de montagem que não foi ensaiada. */
export const MINUTES_PER_HOUR = 2;

export type Loss =
  | Strain
  | 'unrehearsed'
  | 'provider'
  | 'breaker'
  | 'isolated'
  | 'flicker'
  | 'quota'
  | 'throttled'
  | 'gave-up'
  | 'abandoned';

export interface Scenario {
  minutes: number;
  /** Quantas vezes a previsão chega a cada minuto. */
  crowd: (minute: number) => number;
  slow: (minute: number) => boolean;
  /** Com tentativas em cascata, o provedor demora mais para se recuperar. */
  slowAfterStorm: (minute: number) => boolean;
  split: (minute: number) => boolean;
  lost: (minute: number) => boolean;
  /** Minuto em que o cache expira inteiro. */
  expired: number;
  /** Se o que não foi ensaiado cobra o preço. */
  real: boolean;
}

const within = (from: number, to: number) => (minute: number) => minute >= from && minute < to;
const never = () => false;

/** Às 20h volta tudo o que foi visto à tarde, junto e com a multidão. */
export const NIGHT: Scenario = {
  minutes: 30,
  crowd: (minute) => (minute < 5 ? CROWD : minute < 12 ? 2 : minute < 18 ? 1.5 : 1),
  slow: within(3, 9),
  slowAfterStorm: within(3, 13),
  split: within(6, 11),
  lost: within(14, 17),
  expired: 5,
  real: true,
};
/** Minutos após as 20h até a máquina pedida às 19h58 começar a responder (4 min de boot). */
export const WARMUP = 2;

const rehearsal: Scenario = {
  minutes: 20,
  crowd: () => 1,
  slow: never,
  slowAfterStorm: never,
  split: never,
  lost: never,
  expired: -1,
  real: false,
};
/** O teste das 18h repete a tarde ruim do provedor; o das 19h corta a linha entre as regiões. */
export const chargeTest: Scenario = { ...rehearsal, slow: within(1, 11), slowAfterStorm: within(1, 15) };
export const networkTest: Scenario = { ...rehearsal, split: within(4, 10) };

export interface Minute {
  minute: number;
  rps: number;
  vitals: Vitals;
  /** Parte das compras atendida e parte dos pedidos do mapa respondida, de 0 a 1. */
  served: number;
  map: number;
  /** Parte das compras que passa, já contado o que o circuit breaker recusa e quem desiste de esperar. */
  buying: number;
  demand: Demand;
  strain: Loss | null;
  /** As máquinas estão reiniciando depois de cair. */
  restarting: boolean;
  /** Acumulado. */
  sold: number;
  refused: number;
  /** Compras reservadas que ainda esperam a cobrança na fila. */
  processing: number;
}

export interface Run {
  minutes: Minute[];
  sold: number;
  refused: number;
  duplicated: number;
  twice: number;
  late: number;
  locked: number;
  /** Assentos que sobraram em cada região; sem cota, tudo conta na primeira. */
  left: [number, number];
  /** Primeiro minuto sem lugar livre: ainda pode voltar reserva que ninguém pagou. */
  fullAt: number | null;
  /** Primeiro minuto em que não há lugar livre, na fila nem em reserva a vencer. */
  soldOutAt: number | null;
  /** Minutos em que o site respondeu menos da metade dos pedidos do mapa. */
  downMinutes: number;
  /** Maior espera, em minutos, entre reservar e ter a cobrança confirmada. */
  longestWait: number;
  losses: Partial<Record<Loss, { amount: number; minute: number }>>;
}

type Pair = [number, number];

/** Parte das compras que passa pelo pagamento na hora. A fila aceita todas e cobra depois. */
export function passingOf({ has }: Setup, slow: boolean): number {
  if (!slow || has('queue')) return 1;
  return has('breaker') ? PROBES : has('retry') ? RESCUED : 1 - GAVE_UP;
}

export function simulate(choices: Choices, scenario: Scenario = NIGHT): Run {
  const base = setupOf(choices);
  const scaled = setupOf(choices, REPLICAS);
  const { has } = base;
  const waiting = has('waiting');
  const storming = has('retry') && !has('breaker');
  const path = has('queue') ? 'queue' : has('breaker') ? 'breaker' : has('retry') ? 'retry' : 'direct';
  const silent = scenario.real ? Math.max(0, hoursOf(choices) - TEAM_HOURS) * MINUTES_PER_HOUR : 0;
  const stale = has('cache') ? STALE.cache : has('copy') ? STALE.copy : STALE.none;

  const free: Pair = has('quota') ? [SEATS * (1 - QUOTA), SEATS * QUOTA] : [SEATS, 0];
  const returning: Pair[] = Array.from({ length: scenario.minutes + EXPIRY + 60 }, () => [0, 0]);
  /** Lugares em reservas que ninguém vai pagar e ainda não venceram. */
  let returnable = 0;
  const giveBack = (minute: number, [near, far]: Pair) => {
    const due = returning[minute];
    if (!due) return;
    due[0] += near;
    due[1] += far;
    returnable += near + far;
  };
  /** `twin` é a parte dos assentos que o outro lado da rede partida também vendeu. */
  const unpaid: { minute: number; seats: Pair; expired: boolean; twin: number }[] = [];
  let split: { seats: number; left: Pair; sold: Pair; returned: number } | null = null;
  const abandonRate = has('forever') ? (waiting ? ABANDONED_FOREVER_WAITING : ABANDONED_FOREVER) : ABANDONED;
  const run: Run = {
    minutes: [],
    sold: 0,
    refused: 0,
    duplicated: 0,
    twice: 0,
    late: 0,
    locked: 0,
    left: [0, 0],
    fullAt: null,
    soldOutAt: null,
    downMinutes: 0,
    longestWait: 0,
    losses: {},
  };

  /** Dois lados podem vender o mesmo assento: conta um ingresso só, e o outro comprador fica sem lugar. */
  const settle = (paid: number, twin: number) => {
    run.sold += paid * (1 - twin);
    run.duplicated += paid * twin;
  };

  /** Reservas na fila que passaram do prazo devolvem o assento para o mapa (alguém pode comprá-lo). */
  const expireHolds = (minute: number) => {
    if (has('forever')) return;
    for (const item of unpaid) {
      if (item.expired || minute - item.minute <= EXPIRY) continue;
      item.expired = true;
      // O assento vendido pelos dois lados tem outro dono: só o que era de uma pessoa volta.
      const [near, far] = item.seats.map((seats) => seats * (1 - item.twin)) as Pair;
      if (split) split.returned += near + far;
      else {
        free[0] += near;
        free[1] += far;
      }
    }
  };

  /**
   * O worker cobra na ordem de chegada, com no máximo `WORKERS` cobranças ao mesmo tempo, e não confere se a
   * reserva ainda vale. Se ela já venceu, o assento voltou à venda e a pessoa paga sem levar ingresso. Minutos
   * depois alguém percebe, e daí em diante a compra vencida é descartada sem cobrança.
   */
  let noticed: number | null = null;
  const drain = (minute: number, budget: number) => {
    let left = budget;
    while (left > 0.5 && unpaid[0]) {
      const first = unpaid[0];
      const size = first.seats[0] + first.seats[1];
      const share = size > left ? left / size : 1;
      const take = size * share;
      run.longestWait = Math.max(run.longestWait, minute - first.minute);
      if (first.expired && noticed !== null && minute >= noticed + REACTION) {
        run.refused += size;
        unpaid.shift();
        continue;
      }
      if (first.expired) {
        noticed ??= minute;
        run.late += take;
      } else settle(take, first.twin);
      left -= take;
      if (share === 1) unpaid.shift();
      else first.seats = [first.seats[0] * (1 - share), first.seats[1] * (1 - share)];
    }
  };

  const closeSplit = (minute: number) => {
    if (!split) return;
    const { seats, sold, returned } = split;
    const overlap = seats > 0 ? (sold[0] * sold[1]) / seats : 0;
    const unique = sold[0] + sold[1] - overlap;
    free[0] = Math.max(0, seats - unique) + returned;
    if (!has('forever')) giveBack(minute + EXPIRY, [unique * abandonRate, 0]);
    split = null;
  };

  let failing = 0;
  let struggling = 0;
  let restarting = 0;
  let trigger: Strain | null = null;
  for (let minute = 0; minute < scenario.minutes; minute += 1) {
    const back = returning[minute] ?? [0, 0];
    returnable -= back[0] + back[1];
    if (split) split.returned += back[0] + back[1];
    else {
      free[0] += back[0];
      free[1] += back[1];
    }
    expireHolds(minute);

    const cut = scenario.split(minute);
    if (cut && has('both') && !split)
      split = { seats: free[0], left: [free[0], free[0]], sold: [0, 0], returned: 0 };
    else if (!cut && split) closeSplit(minute);

    const available = split ? Math.max(split.left[0], split.left[1]) : free[0] + free[1];
    const selling = available >= 1;
    const refusedBefore = run.refused;
    const lose = (loss: Loss, amount: number, cap = available) => {
      const real = Math.min(amount, cap);
      if (cap < 1 || real < 1) return;
      const entry = (run.losses[loss] ??= { amount: 0, minute });
      entry.amount += real;
      run.refused += real;
    };

    const slow = (storming ? scenario.slowAfterStorm : scenario.slow)(minute);
    // Quem recebe erro atualiza a página, mesmo depois de passar pela sala de espera.
    const rps = FORECAST * (waiting ? 1 : scenario.crowd(minute)) * (1 + REFRESH * failing);
    const flow = flowAt(has('machines') && minute >= WARMUP ? scaled : base, {
      rps,
      latency: slow ? PAY_SLOW : PAY_FAST,
      expired: minute === scenario.expired,
      lost: scenario.lost(minute),
    });

    let { buy: served, map } = flow;
    let strain: Loss | null = flow.strain;
    const down = restarting > 0;
    if (down) {
      restarting -= 1;
      served = map = 0;
      strain = trigger;
    } else if (minute >= 1 && minute < 1 + silent) {
      served = map = 0;
      strain = 'unrehearsed';
    } else if (flow.core < DYING && !scenario.lost(minute)) {
      struggling += 1;
      if (struggling === 2) {
        restarting = RESTART;
        struggling = 0;
        trigger = flow.strain;
      }
    } else struggling = 0;
    failing = 1 - map;
    if (map < 0.5) run.downMinutes += 1;

    if (waiting && selling && scenario.crowd(minute) > 1)
      lose('throttled', FORECAST * (scenario.crowd(minute) - 1) * BUYING * 60 * WAITING_DROP);

    const tries = rps * BUYING * 60;
    if (strain) lose(strain, tries * (1 - served));
    let buying = tries * served * (1 - stale);

    // A rede entre as regiões cai: três em cada dez compras vêm do lado que ficou sem o banco principal.
    if (cut && has('refuse')) {
      lose('isolated', buying * REGION);
      buying *= 1 - REGION;
    }
    if (path !== 'queue') {
      const passing = passingOf(base, slow);
      lose(has('breaker') ? 'breaker' : has('retry') ? 'storm' : 'gave-up', buying * (1 - passing));
      // Quem fechou a página pode ter sido cobrado do mesmo jeito; o assento volta quando a reserva vence.
      if (path === 'direct' && slow && !has('forever'))
        run.late += buying * (1 - passing) * GAVE_UP_CHARGED * (selling ? 1 : 0);
      buying *= passing;
      lose('provider', buying - PROVIDER * 60);
      buying = Math.min(buying, PROVIDER * 60);
    }

    const far = cut && has('refuse') ? 0 : REGION;
    let reserved: Pair;
    let twin = 0;
    if (split) {
      const twins = () => (split?.seats ? (split.sold[0] * split.sold[1]) / split.seats : 0);
      const before = twins();
      const near = Math.min(buying * (1 - REGION), split.left[0]);
      const side = Math.min(buying * REGION, split.left[1]);
      split.left[0] -= near;
      split.left[1] -= side;
      split.sold[0] += near;
      split.sold[1] += side;
      reserved = [near + side, 0];
      if (near + side > 0) twin = (twins() - before) / (near + side);
    } else if (has('quota')) {
      reserved = [Math.min(buying * (1 - far), free[0]), Math.min(buying * far, free[1])];
      if (free[0] < buying * (1 - far) && free[1] >= 1)
        lose('quota', buying * (1 - far) - reserved[0], free[1]);
      if (free[1] < buying * far && free[0] >= 1) lose('quota', buying * far - reserved[1], free[0]);
      free[0] -= reserved[0];
      free[1] -= reserved[1];
    } else {
      reserved = [Math.min(buying, free[0]), 0];
      free[0] -= reserved[0];
    }

    const total = reserved[0] + reserved[1];
    if (has('forever') && buying > total && run.locked >= 1) lose('abandoned', buying - total, run.locked);

    if (has('forever')) run.locked += total * (1 - twin) * abandonRate;
    else if (!split) giveBack(minute + EXPIRY, [reserved[0] * abandonRate, reserved[1] * abandonRate]);
    const paying: Pair = [reserved[0] * (1 - abandonRate), reserved[1] * (1 - abandonRate)];
    const pace = slow ? 'slow' : 'fast';

    if (path === 'queue') {
      unpaid.push({ minute, seats: paying, expired: false, twin });
      // Com o circuit breaker, o worker espera o provedor voltar em vez de insistir.
      const call = !slow
        ? PAY_FAST
        : has('breaker')
          ? Infinity
          : has('retry')
            ? STORM * PAY_TIMEOUT
            : PAY_SLOW;
      const paidSoFar = () => run.sold + run.duplicated + run.late;
      const before = paidSoFar();
      drain(minute, Math.min(PROVIDER, WORKERS / call) * 60);
      run.twice += (paidSoFar() - before) * (slow && has('retry') ? 1 : REPEATED.queue[pace]);
    } else {
      const made = paying[0] + paying[1];
      const lost = has('retry') ? 0 : made * FLICKER;
      const late = has('forever') ? 0 : (made - lost) * LAST_MINUTE[pace];
      lose('flicker', lost);
      const again = made ? ((lost + late) / made) * (1 - twin) : 0;
      giveBack(minute + 1, [paying[0] * again, paying[1] * again]);
      run.late += late;
      settle(made - lost - late, twin);
      run.twice +=
        made *
        (path === 'breaker' && has('retry') ? (slow ? 0.15 : REPEATED.retry.fast) : REPEATED[path][pace]);
    }

    const processing = unpaid.reduce((all, { seats }) => all + seats[0] + seats[1], 0);
    const leftNow = split ? Math.max(split.left[0], split.left[1]) : free[0] + free[1];
    if (leftNow < 1) {
      run.fullAt ??= minute;
      if (processing + returnable < SOLD_OUT) run.soldOutAt ??= minute;
    }
    run.minutes.push({
      minute,
      rps,
      // Minuto sem atender ninguém é erro para todo mundo, mesmo que a CDN ainda entregue imagem.
      vitals: { ...vitalsOf(flow), ...(served === 0 && { errors: 1 }) },
      served,
      map,
      buying: served * passingOf(base, slow),
      demand: flow.demand,
      strain: served < 0.999 && selling ? strain : null,
      restarting: down,
      sold: run.sold,
      refused: run.refused - refusedBefore,
      processing,
    });
  }
  closeSplit(scenario.minutes);
  // O que ficou na fila ainda é cobrado depois do último minuto. Nas 20h não sobra nada; nos testes da tarde, sim.
  for (let minute = scenario.minutes; unpaid.length; minute += 1) {
    expireHolds(minute);
    drain(minute, PROVIDER * 60);
  }

  if (has('key')) run.twice = 0;
  const unsold = Math.max(0, SEATS - run.sold - run.locked);
  run.left = has('quota') ? [Math.min(free[0], unsold), Math.min(free[1], unsold)] : [unsold, 0];
  return run;
}
