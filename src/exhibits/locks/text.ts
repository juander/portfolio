import type { Lang } from '../../lib/lang';
import { deadlocked, finished, type Cell, type State } from './model';

type Pair = readonly [string, string];

interface LocksText {
  intro: string;
  table: string;
  operation: string;
  operations: Pair;
  resources: Pair;
  cells: Record<Cell, string>;
  sameOrder: string;
  run: string;
  start: string;
  running: string;
  deadlock: string;
  finished: string;
  hook: string;
}

export const text: Record<Lang, LocksText> = {
  pt: {
    intro: 'Um consumo e um estorno seus chegam no mesmo instante.',
    table: 'Ordem e situação de cada lock',
    operation: 'Operação',
    operations: ['Consumo', 'Estorno'],
    resources: ['Conta', 'Lote'],
    cells: { first: '1º', second: '2º', held: 'pegou', waiting: 'espera', released: 'soltou' },
    sameOrder: 'O estorno também começa pela conta',
    run: 'Rodar os dois juntos',
    start: 'Rode os dois e veja se terminam.',
    running: 'Rodando, um passo por vez.',
    deadlock: 'Deadlock: cada um segura o que o outro espera.',
    finished: 'Os dois terminaram. Isso é lock ordering: todos pegam os locks na mesma sequência.',
    hook: 'E quando os dois locks estão em serviços diferentes?',
  },
  en: {
    intro: 'A charge and a refund of yours arrive at the same instant.',
    table: 'Order and status of each lock',
    operation: 'Operation',
    operations: ['Charge', 'Refund'],
    resources: ['Account', 'Batch'],
    cells: { first: '1st', second: '2nd', held: 'holds', waiting: 'waits', released: 'freed' },
    sameOrder: 'The refund starts with the account too',
    run: 'Run both at once',
    start: 'Run both and see whether they finish.',
    running: 'Running, one step at a time.',
    deadlock: 'Deadlock: each one holds what the other is waiting for.',
    finished: 'Both finished. This is lock ordering: everyone takes the locks in the same sequence.',
    hook: 'And when the two locks live in different services?',
  },
};

export function describe(state: State, lang: Lang): string {
  const words = text[lang];
  if (deadlocked(state)) return words.deadlock;
  if (finished(state)) return words.finished;
  return state.taken[0] + state.taken[1] === 0 ? words.start : words.running;
}
