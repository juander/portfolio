import type { Lang } from '../../lib/lang';
import { DURATION, QUEUE, YOURS, schedule, summarize } from './model';

interface LanesText {
  intro: string;
  queue: string;
  heavy: string;
  short: string;
  you: string;
  only: string;
  table: string;
  single: string;
  split: (reserved: number) => string;
  rows: readonly [string, string];
  check: string;
  run: string;
  slider: string;
  value: (reserved: number) => string;
  idle: string;
  running: string;
  alone: (wait: number) => string;
  named: (wait: number, later: number) => string;
  hook: string;
}

const count = (kind: string) => QUEUE.filter((entry, index) => entry === kind && index !== YOURS).length;

export const text: Record<Lang, LanesText> = {
  pt: {
    intro: `Você só quer uma coisa de ${DURATION.short} segundos. Na frente há tarefas de meio minuto.`,
    queue: 'A fila, por ordem de chegada',
    heavy: `${count('heavy')} longas, ${DURATION.heavy} s`,
    short: `${count('short')} curtas e a sua, ${DURATION.short} s`,
    you: 'você',
    only: 'só curtas',
    table: 'Fila única comparada com vaga guardada',
    single: 'Fila única',
    split: (reserved) => (reserved > 1 ? `${reserved} guardadas` : '1 guardada'),
    rows: ['Sua espera', 'Longas acabam'],
    check: 'Guardar vaga só para as curtas',
    run: 'Entrar na fila',
    slider: 'Vagas só para tarefas curtas',
    value: (reserved) => `${reserved} de 4`,
    idle: 'Entre na fila e veja quanto vai esperar.',
    running: 'Quatro vagas trabalhando.',
    alone: (wait) =>
      `Você esperou ${wait} s por uma tarefa de ${DURATION.short} s. As longas ocuparam as quatro vagas.`,
    named: (wait, later) =>
      `Você esperou ${wait} s, e as longas acabaram ${later} s mais tarde. Isso é um bulkhead: vagas separadas por tipo de tarefa.`,
    hook: 'E quando não chega tarefa curta, quem usa a vaga guardada?',
  },
  en: {
    intro: `You only want something that takes ${DURATION.short} seconds. Half-minute tasks are ahead of you.`,
    queue: 'The queue, in arrival order',
    heavy: `${count('heavy')} long, ${DURATION.heavy} s`,
    short: `${count('short')} short and yours, ${DURATION.short} s`,
    you: 'you',
    only: 'short only',
    table: 'A single queue compared with a reserved slot',
    single: 'Single queue',
    split: (reserved) => `${reserved} reserved`,
    rows: ['Your wait', 'Long ones end'],
    check: 'Reserve one slot for short tasks',
    run: 'Join the queue',
    slider: 'Slots for short tasks only',
    value: (reserved) => `${reserved} of 4`,
    idle: 'Join the queue and see how long you wait.',
    running: 'Four slots at work.',
    alone: (wait) =>
      `You waited ${wait} s for a ${DURATION.short} s task. The long ones took all four slots.`,
    named: (wait, later) =>
      `You waited ${wait} s, and the long ones finished ${later} s later. This is a bulkhead: separate slots for each kind of task.`,
    hook: 'And when no short task arrives, who uses the reserved slot?',
  },
};

/** Quais lados da comparação o visitante já viu até o fim. */
export interface Seen {
  single?: boolean;
  split?: number;
}

/** O que a tela diz no segundo `clock`; nulo é antes de entrar na fila. */
export function view(reserved: number, clock: number | null, seen: Seen, lang: Lang) {
  const words = text[lang];
  const runs = schedule(reserved);
  const end = Math.max(...runs.map((run) => run.end));
  const done = clock !== null && clock >= end;
  const { yourWait, heavyEnd } = summarize(runs);
  const single = summarize(schedule(0));
  const column = (slots: number, finished: boolean): [string, string] => {
    const current = slots === reserved && clock !== null;
    if (current && !done) {
      return [`${Math.floor(Math.min(clock, yourWait))} s`, clock >= heavyEnd ? `${heavyEnd} s` : '…'];
    }
    if (!finished && !(current && done)) return ['–', '–'];
    const result = summarize(schedule(slots));
    return [`${result.yourWait} s`, `${result.heavyEnd} s`];
  };
  // Quem começou pela vaga guardada também vê o outro lado: é o mesmo modelo.
  const compared = reserved > 0 && done;
  const split = reserved || seen.split || 1;
  return {
    tasks: runs.map((run) => ({
      slot: run.slot,
      start: run.start,
      length: clock === null ? 0 : Math.max(0, Math.min(clock, run.end) - run.start),
      started: clock !== null && clock >= run.start,
    })),
    end,
    done,
    single: column(0, Boolean(seen.single) || compared || seen.split !== undefined),
    split: column(split, seen.split !== undefined),
    splitTitle: words.split(split),
    verdict:
      clock === null
        ? words.idle
        : !done
          ? words.running
          : reserved === 0
            ? words.alone(yourWait)
            : words.named(yourWait, heavyEnd - single.heavyEnd),
    damaged: done && reserved === 0,
    named: compared,
  };
}
