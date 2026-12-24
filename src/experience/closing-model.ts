import { drawingOf, type NodeId } from './board';
import {
  NIGHT,
  TEAM_HOURS,
  WARMUP,
  decode,
  encode,
  hoursOf,
  isComplete,
  piecesOf,
  type Cause,
  type CauseId,
  type Choices,
  type Loss,
  type Minute,
  type Report,
} from './model';

/** Lógica pura do encerramento (19h58, 20h e relatório). Sem DOM e sem relógio. */

export type ShareHash =
  { status: 'none' } | { status: 'invalid' } | { status: 'valid'; code: string; choices: Choices };

/** Lê `#n=…` da URL. Qualquer valor malformado ou incompleto devolve `invalid` para começar do início. */
export function parseShareHash(hash: string): ShareHash {
  if (!hash || !hash.startsWith('#n=')) return { status: 'none' };
  const code = hash.slice(3).trim();
  if (!code) return { status: 'invalid' };
  const choices = decode(code);
  if (!choices || !isComplete(choices)) return { status: 'invalid' };
  return { status: 'valid', code, choices };
}

export const buildShareHash = (choices: Choices): string => `#n=${encode(choices)}`;

/** Casos reais do portfólio ligados aos problemas da noite. */
export const CASE_IDS = ['saga', 'webhook', 'locks'] as const;
export type CaseLinkId = (typeof CASE_IDS)[number];

/** Garante que o nó alvo existe no desenho atual. */
function existingNode(choices: Choices, preferred: NodeId, fallback: NodeId = 'app'): NodeId {
  const present = new Set(drawingOf(choices, 'network').nodes.map(({ id }) => id));
  if (present.has(preferred)) return preferred;
  return present.has(fallback) ? fallback : 'app';
}

/** Nó exato do desenho onde uma falha de minuto aparece. */
export function nodeOfLoss(loss: Loss | null, choices: Choices): NodeId {
  const has = (p: string) => piecesOf(choices).includes(p as never);
  switch (loss) {
    case 'cpu':
    case 'down':
    case 'unrehearsed':
    case 'threads':
      return existingNode(choices, 'app');
    case 'refused-connections':
    case 'reads':
    case 'contention':
    case 'abandoned':
      return existingNode(choices, 'database');
    case 'pool':
      return existingNode(choices, has('pooler') ? 'pooler' : 'database', 'database');
    case 'expired':
      return existingNode(choices, has('cache') ? 'cache' : 'database', 'database');
    case 'copy':
      return existingNode(choices, has('copy') ? 'copy' : 'database', 'database');
    case 'held':
    case 'storm':
    case 'provider':
    case 'gave-up':
    case 'flicker':
      return existingNode(choices, 'payment');
    case 'breaker':
      return existingNode(choices, has('breaker') ? 'breaker' : 'payment', 'payment');
    case 'isolated':
    case 'quota':
      return existingNode(choices, 'far-app', 'database');
    case 'throttled':
      return existingNode(choices, has('waiting') ? 'gate' : 'crowd', 'crowd');
    default:
      return existingNode(choices, 'app');
  }
}

/** Nó exato do desenho onde uma causa do relatório aconteceu. */
export function nodeOfCause(cause: Cause | null, choices: Choices): NodeId {
  if (!cause) return existingNode(choices, 'app');
  const has = (p: string) => piecesOf(choices).includes(p as never);
  const map: Record<CauseId, NodeId> = {
    cpu: 'app',
    alone: 'app',
    unrehearsed: 'app',
    threads: 'app',
    'gave-up': 'payment',
    connections: 'database',
    scaled: 'database',
    contention: 'database',
    reads: 'database',
    abandoned: 'database',
    pool: has('pooler') ? 'pooler' : 'database',
    expired: has('cache') ? 'cache' : 'database',
    copy: has('copy') ? 'copy' : 'database',
    held: 'payment',
    storm: 'payment',
    provider: 'payment',
    flicker: 'payment',
    twice: 'payment',
    late: 'payment',
    breaker: has('breaker') ? 'breaker' : 'payment',
    processing: has('queue') ? 'queue' : 'payment',
    refunded: has('saga') ? 'saga' : 'payment',
    isolated: 'far-app',
    overlap: 'far-app',
    quota: 'far-app',
    throttled: has('waiting') ? 'gate' : 'crowd',
  };
  return existingNode(choices, map[cause.id]);
}

export type OpeningEventKind = 'unrehearsed' | 'warmup' | 'slow' | 'expired' | 'split' | 'lost' | 'collapse';

export interface OpeningEvent {
  kind: OpeningEventKind;
  target: NodeId;
  related: readonly NodeId[];
  severity: 'info' | 'warn' | 'fail';
}

export interface TimelineStep {
  minute: Minute;
  event: OpeningEvent | null;
  seconds: number;
  /** Verdadeiro se a rede entre regiões está partida neste minuto. */
  split: boolean;
  /** Verdadeiro se o provedor está lento neste minuto. */
  slow: boolean;
  /** Verdadeiro se uma máquina está fora do ar neste minuto. */
  lost: boolean;
  /** Verdadeiro se o cache expirou neste minuto. */
  expired: boolean;
  /** Verdadeiro se as máquinas extras das 19h58 já entraram. */
  warmed: boolean;
}

export interface OpeningTimeline {
  steps: readonly TimelineStep[];
  totalSeconds: number;
  /** Noite que caiu: minuto e nó em que a câmera para até a pessoa ler. Depois o relógio segue até o fim. */
  collapseMinute: number | null;
  collapseNode: NodeId | null;
}

/** Cada evento fica tempo de ler e achar o nó; os minutos sem evento dividem o resto da noite. */
const EVENT_SECONDS = 3.75;
/** A frase do ponto que cedeu é a mais longa da noite. */
const COLLAPSE_SECONDS = 6;
/** Parte dos pedidos com erro a partir da qual o evento é mostrado como falha. */
const FAILING = 0.1;
const NIGHT_SECONDS = 39;

/** Monta a linha do tempo minuto a minuto das 20h, com eventos presos ao nó exato e duração entre 30 e 45 s. */
export function timelineOf(choices: Choices, report: Report): OpeningTimeline {
  const pieces = new Set(piecesOf(choices));
  const has = (p: string) => pieces.has(p as never);
  const storming = has('retry') && !has('breaker');
  const overHours = hoursOf(choices) > TEAM_HOURS;

  const collapseNode = report.outcome === 'fell' ? nodeOfCause(report.gaveWay, choices) : null;
  const collapseMinute =
    report.outcome === 'fell'
      ? Math.max(
          1,
          Math.min(
            report.minutes.length - 1,
            report.gaveWay?.minute ??
              report.minutes.find((m) => m.restarting || m.served < 0.25)?.minute ??
              5,
          ),
        )
      : null;

  const raw: TimelineStep[] = report.minutes.map((m) => {
    const slow = (storming ? NIGHT.slowAfterStorm : NIGHT.slow)(m.minute);
    const split = NIGHT.split(m.minute);
    const lost = NIGHT.lost(m.minute);
    const expired = has('cache') && m.minute === NIGHT.expired;
    const warmed = has('machines') && m.minute >= WARMUP;

    let event: OpeningEvent | null = null;
    if (collapseMinute !== null && m.minute === collapseMinute) {
      event = {
        kind: 'collapse',
        target: collapseNode ?? nodeOfLoss(m.strain, choices),
        related: [],
        severity: 'fail',
      };
    } else if (overHours && m.minute === 1) {
      event = {
        kind: 'unrehearsed',
        target: existingNode(choices, 'app'),
        related: [],
        severity: 'fail',
      };
    } else if (has('machines') && m.minute === WARMUP) {
      const dbRefused = m.strain === 'refused-connections';
      event = {
        kind: 'warmup',
        target: existingNode(choices, dbRefused ? 'database' : 'app'),
        related: dbRefused ? [existingNode(choices, 'app')] : [],
        severity: dbRefused ? 'fail' : 'info',
      };
    } else if (m.minute === 3) {
      const starved = m.strain === 'threads';
      const heldOrStorm = starved || m.strain === 'held' || m.strain === 'storm';
      event = {
        kind: 'slow',
        target: existingNode(choices, 'payment'),
        related: heldOrStorm ? [existingNode(choices, starved ? 'app' : 'database')] : [],
        severity: heldOrStorm ? 'fail' : 'warn',
      };
    } else if (expired) {
      event = {
        kind: 'expired',
        target: existingNode(choices, 'cache', 'database'),
        related: [existingNode(choices, has('copy') ? 'copy' : 'database', 'database')],
        severity: m.vitals.errors >= FAILING ? 'fail' : 'warn',
      };
    } else if (m.minute === 6) {
      event = {
        kind: 'split',
        target: existingNode(choices, 'far-app', 'database'),
        related: [existingNode(choices, 'database')],
        severity: 'warn',
      };
    } else if (m.minute === 14) {
      const alone = !has('replicas');
      event = {
        kind: 'lost',
        target: existingNode(choices, 'app'),
        related: [],
        severity: alone || m.vitals.errors >= FAILING ? 'fail' : 'info',
      };
    }

    return {
      minute: m,
      event,
      seconds: event ? (event.kind === 'collapse' ? COLLAPSE_SECONDS : EVENT_SECONDS) : 0,
      split,
      slow,
      lost,
      expired,
      warmed,
    };
  });

  const events = raw.filter((step) => step.event).length;
  const told = raw.reduce((sum, step) => sum + step.seconds, 0);
  const quiet = Number(((NIGHT_SECONDS - told) / (raw.length - events)).toFixed(2));
  const steps = raw.map((step) => (step.event ? step : { ...step, seconds: quiet }));
  const totalSeconds = Number(steps.reduce((acc, s) => acc + s.seconds, 0).toFixed(2));

  return { steps, totalSeconds, collapseMinute, collapseNode };
}

/** Momentos-chave para a linha do tempo parada (movimento reduzido ou pausado). */
export function keyMomentsOf(timeline: OpeningTimeline, report: Report): TimelineStep[] {
  const picked = new Set<number>([0, timeline.steps.length - 1]);
  for (const step of timeline.steps) {
    if (step.event) picked.add(step.minute.minute);
  }
  if (report.soldOutAt !== null) {
    picked.add(report.soldOutAt);
  }
  if (timeline.collapseMinute !== null) {
    picked.add(timeline.collapseMinute);
  }
  return [...picked]
    .sort((a, b) => a - b)
    .map((index) => timeline.steps[index])
    .filter((step): step is TimelineStep => Boolean(step));
}
