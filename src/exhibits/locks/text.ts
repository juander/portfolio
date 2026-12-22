import type { Lang } from '../../lib/lang';
import { deadlocked, finished, type Cell, type State } from './model';

type Pair = readonly [string, string];

interface LocksText {
  table: string;
  operation: string;
  operations: Pair;
  resources: Pair;
  cells: Record<Cell, string>;
  sameOrder: string;
  steps: Pair;
  reset: string;
  start: string;
  running: string;
  waits: Pair;
  deadlock: string;
  finished: string;
}

export const text: Record<Lang, LocksText> = {
  pt: {
    table: 'Situação de cada trava',
    operation: 'Operação',
    operations: ['Consumo', 'Estorno'],
    resources: ['Conta', 'Lote'],
    cells: {
      first: 'pede primeiro',
      second: 'pede depois',
      held: 'com a trava',
      waiting: 'esperando',
      released: 'devolvida',
    },
    sameOrder: 'Travar sempre na mesma ordem',
    steps: ['Avançar o consumo', 'Avançar o estorno'],
    reset: 'Recomeçar',
    start: 'Avance as duas, na ordem que quiser, e tente travar o sistema.',
    running: 'Em andamento. Avance qualquer uma.',
    waits: ['O consumo espera o estorno devolver a trava.', 'O estorno espera o consumo devolver a trava.'],
    deadlock: 'Impasse: cada uma segura o que a outra espera. O banco precisa cancelar uma delas.',
    finished: 'As duas terminaram.',
  },
  en: {
    table: 'Status of each lock',
    operation: 'Operation',
    operations: ['Charge', 'Refund'],
    resources: ['Account', 'Batch'],
    cells: {
      first: 'asks first',
      second: 'asks second',
      held: 'has the lock',
      waiting: 'waiting',
      released: 'released',
    },
    sameOrder: 'Always lock in the same order',
    steps: ['Advance the charge', 'Advance the refund'],
    reset: 'Start over',
    start: 'Advance both, in any order you like, and try to jam the system.',
    running: 'In progress. Advance either one.',
    waits: [
      'The charge waits for the refund to release the lock.',
      'The refund waits for the charge to release the lock.',
    ],
    deadlock:
      'Deadlock: each one holds what the other is waiting for. The database has to cancel one of them.',
    finished: 'Both finished.',
  },
};

export function describe(state: State, lang: Lang): string {
  const words = text[lang];
  if (deadlocked(state)) return words.deadlock;
  if (finished(state)) return words.finished;
  if (state.waiting[0]) return words.waits[0];
  if (state.waiting[1]) return words.waits[1];
  const untouched = state.taken[0] + state.taken[1] === 0;
  return untouched ? words.start : words.running;
}
