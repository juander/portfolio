/** Duas operações da mesma pessoa que precisam das mesmas duas travas. */
export type Operation = 0 | 1;
export type Resource = 0 | 1;

/** Ordem em que cada operação pede as travas. Invertida, a segunda começa pelo fim. */
export const planOf = (operation: Operation, sameOrder: boolean): readonly [Resource, Resource] =>
  sameOrder || operation === 0 ? [0, 1] : [1, 0];

export interface State {
  sameOrder: boolean;
  /** Dono de cada trava. */
  owner: readonly [Operation | null, Operation | null];
  /** Travas que cada operação já conseguiu. */
  taken: readonly [number, number];
  waiting: readonly [boolean, boolean];
  done: readonly [boolean, boolean];
}

export const begin = (sameOrder: boolean): State => ({
  sameOrder,
  owner: [null, null],
  taken: [0, 0],
  waiting: [false, false],
  done: [false, false],
});

const set = <T>(pair: readonly [T, T], index: 0 | 1, value: T): readonly [T, T] =>
  index === 0 ? [value, pair[1]] : [pair[0], value];

function request(state: State, operation: Operation): State {
  const resource = planOf(operation, state.sameOrder)[state.taken[operation] as Resource];
  if (state.owner[resource] !== null) return { ...state, waiting: set(state.waiting, operation, true) };
  return {
    ...state,
    owner: set(state.owner, resource, operation),
    taken: set(state.taken, operation, state.taken[operation] + 1),
    waiting: set(state.waiting, operation, false),
  };
}

/** Um passo: pedir a próxima trava ou, com as duas na mão, terminar e devolver ambas. */
export function step(state: State, operation: Operation): State {
  if (state.done[operation] || state.waiting[operation]) return state;
  if (state.taken[operation] < 2) return request(state, operation);
  const other: Operation = operation === 0 ? 1 : 0;
  const released: State = { ...state, owner: [null, null], done: set(state.done, operation, true) };
  return state.waiting[other] ? request(released, other) : released;
}

export const deadlocked = ({ waiting }: State): boolean => waiting[0] && waiting[1];
export const finished = ({ done }: State): boolean => done[0] && done[1];

/** As duas rodando juntas, um passo de cada vez, até terminarem ou travarem. Um quadro por mudança. */
export function race(sameOrder: boolean): State[] {
  let state = begin(sameOrder);
  const frames = [state];
  for (let turn = 0; !finished(state) && !deadlocked(state); turn++) {
    const next = step(state, turn % 2 === 0 ? 0 : 1);
    if (next !== state) frames.push((state = next));
  }
  return frames;
}

export type Cell = 'first' | 'second' | 'held' | 'waiting' | 'released';

/** Situação de uma trava do ponto de vista de uma operação. */
export function cellOf(state: State, operation: Operation, resource: Resource): Cell {
  if (state.done[operation]) return 'released';
  if (state.owner[resource] === operation) return 'held';
  const plan = planOf(operation, state.sameOrder);
  if (state.waiting[operation] && plan[state.taken[operation] as Resource] === resource) return 'waiting';
  return plan[0] === resource ? 'first' : 'second';
}
