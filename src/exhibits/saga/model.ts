export const STEPS = 4;

/** Posição da chamada externa, a única etapa que não depende do nosso sistema. */
export const PROVIDER = 2;

export type StepState = 'waiting' | 'done' | 'failed' | 'undone';

/** Todos os estados pelos quais a saga passa, um por quadro. O primeiro é antes de começar. */
export function runSaga(count: number, failsAt: number | null): StepState[][] {
  let current: StepState[] = Array.from({ length: count }, () => 'waiting');
  const frames = [current];
  const change = (index: number, state: StepState) => {
    current = current.with(index, state);
    frames.push(current);
  };

  for (let index = 0; index < count; index++) {
    if (index === failsAt) {
      change(index, 'failed');
      for (let previous = index - 1; previous >= 0; previous--) change(previous, 'undone');
      return frames;
    }
    change(index, 'done');
  }
  return frames;
}
