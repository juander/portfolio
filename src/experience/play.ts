import { expiryOf, outageOf, panelOf, type Panel } from './model';
import { decode, encode, rooms, type Choices, type RoomId } from './rules';

/** Onde a pessoa está na noite e o que o teste de carga mostra. Puro: sem DOM e sem relógio. */

export type StopId = 'entrance' | RoomId | 'opening' | 'report';

/** A ordem da noite, da entrada ao relatório. */
export const stops: readonly StopId[] = ['entrance', ...rooms.map(({ id }) => id), 'opening', 'report'];

export const isRoom = (stop: StopId): stop is RoomId => rooms.some(({ id }) => id === stop);

export const after = (stop: StopId): StopId => stops[stops.indexOf(stop) + 1] ?? stop;

/** O ciclo de uma sala: ver o problema, montar, rodar o teste e ler o que ele deixou. */
export type Step = 'look' | 'build' | 'test' | 'result';

export interface Progress {
  stop: StopId;
  step: Step;
  choices: Choices;
}

const steps: readonly Step[] = ['look', 'build', 'result'];

/** Um teste interrompido volta pronto: o resultado é sempre o mesmo. */
export const save = ({ stop, step, choices }: Progress): string =>
  [stop, step === 'test' ? 'result' : step, encode(choices)].join(' ');

/** Texto de fora: o que não for um ponto possível da noite vira `null`. */
export function restore(text: string | null): Progress | null {
  const [place, phase, code] = (text ?? '').split(' ');
  const stop = stops.find((id) => id === place);
  const step = steps.find((id) => id === phase);
  const choices = decode(code ?? '');
  if (!stop || !step || !choices) return null;
  // As salas anteriores têm de estar decididas, e nenhuma depois desta pode estar.
  const decided = rooms.filter(({ id }) => choices[id]).length;
  const here = Math.min(stops.indexOf(stop) - 1, rooms.length);
  const reached = decided === here || (isRoom(stop) && decided === here + 1);
  return reached ? { stop, step, choices } : null;
}

/** Fases da queda de máquina no teste de carga das 14h. */
export type OutagePhase = 'warn' | 'drop' | 'lost' | 'recover';

/** Eventos provocados ou destacados durante o teste de carga de cada sala. */
export type TestEvent =
  | OutagePhase
  | 'expire-warn'
  | 'expired'
  | 'db-strain'
  | 'pay-cascade'
  | 'pay-storm'
  | 'pay-breaker'
  | 'pay-queue'
  | 'charge-audit'
  | 'net-split';

/** Eventos que trazem uma explicação: o teste só segue quando a pessoa diz que leu. */
export const waits = (event: TestEvent | null): boolean =>
  event !== null && event !== 'warn' && event !== 'drop' && event !== 'recover' && event !== 'expire-warn';

/** Um trecho do teste de carga. */
export interface Stage {
  panel: Panel;
  /** Tempo no trecho. Nos que esperam a leitura (`waits`), só o próximo clique passa adiante. */
  seconds: number;
  /** O que o teste provoca de propósito neste trecho. */
  event: TestEvent | null;
}

/** A multidão chega, o teste provoca uma falha quando a sala pede, e o sistema volta ao que é. */
export function stagesOf(room: RoomId, choices: Choices): Stage[] {
  const panel = panelOf(room, choices, 'after');
  const steady: Stage = { panel, seconds: 2.4, event: null };
  if (room === 'machine') {
    const outage = outageOf(choices);
    return [
      { panel, seconds: 1.8, event: null },
      { panel, seconds: 0.85, event: 'warn' },
      { panel: outage, seconds: 0.5, event: 'drop' },
      { panel: outage, seconds: 2.2, event: 'lost' },
      { panel, seconds: 0.65, event: 'recover' },
    ];
  }
  if (room === 'database') {
    const expired = expiryOf(choices);
    if (expired) {
      return [
        { panel, seconds: 1.5, event: null },
        { panel, seconds: 0.8, event: 'expire-warn' },
        { panel: expired, seconds: 2.6, event: 'expired' },
        { panel, seconds: 0.9, event: null },
      ];
    }
    if (panel.strain) {
      return [
        { panel, seconds: 1.2, event: null },
        { panel, seconds: 2.3, event: 'db-strain' },
      ];
    }
    return [steady];
  }
  if (room === 'payment') {
    const picked = choices.payment ?? [];
    const hasQueue = picked.includes('queue');
    const hasBreaker = picked.includes('breaker');
    const hasRetry = picked.includes('retry');
    if (hasQueue && hasBreaker) {
      return [
        { panel, seconds: 1.0, event: null },
        { panel, seconds: 2.2, event: 'pay-queue' },
        { panel, seconds: 2.2, event: 'pay-breaker' },
      ];
    }
    if (hasBreaker) {
      return [
        { panel, seconds: 1.1, event: null },
        { panel, seconds: 2.4, event: 'pay-breaker' },
      ];
    }
    if (hasQueue) {
      return [
        { panel, seconds: 1.1, event: null },
        { panel, seconds: 2.4, event: 'pay-queue' },
      ];
    }
    if (hasRetry) {
      return [
        { panel, seconds: 1.1, event: null },
        { panel, seconds: 2.5, event: 'pay-storm' },
      ];
    }
    return [
      { panel, seconds: 1.1, event: null },
      { panel, seconds: 2.5, event: 'pay-cascade' },
    ];
  }
  if (room === 'charge') {
    return [
      { panel, seconds: 1.0, event: null },
      { panel, seconds: 2.5, event: 'charge-audit' },
    ];
  }
  if (room === 'network') {
    return [
      { panel, seconds: 1.0, event: null },
      { panel, seconds: 2.6, event: 'net-split' },
    ];
  }
  return [steady];
}

/** O painel no caminho de um estado a outro. O que é estado, e não medida, já é o do destino. */
export function between(from: Panel, to: Panel, t: number): Panel {
  const mix = (a: number, b: number) => a + (b - a) * t;
  const [a, b] = [from.vitals, to.vitals];
  const down = to.strain === 'down';
  const fromDown = from.strain === 'down';
  return {
    ...to,
    rps: mix(from.rps, to.rps),
    vitals: {
      queue: mix(a.queue, b.queue),
      cpu: down ? 0 : mix(fromDown ? 0 : a.cpu, b.cpu),
      database: mix(a.database, b.database),
      threads: { ...b.threads, used: mix(a.threads.used, b.threads.used) },
      connections: { ...b.connections, used: mix(a.connections.used, b.connections.used) },
      mean: down ? Math.max(a.mean, b.mean) : mix(a.mean, b.mean),
      p99: down ? Math.max(a.p99, b.p99) : mix(a.p99, b.p99),
      errors: mix(a.errors, b.errors),
    },
  };
}
