export const STEPS = 4;

/** Posição da chamada externa, a única etapa que não depende do nosso sistema. */
export const PROVIDER = 2;

export const CREDITS = 10;

export type StepState = 'waiting' | 'done' | 'failed' | 'undone';

export type Outcome = 'idle' | 'running' | 'finished' | 'stuck' | 'compensating' | 'compensated';

/**
 * Todos os estados pelos quais o pedido passa, um por quadro. O primeiro é antes de começar. Sem
 * compensação, a falha para tudo onde está: o que já foi confirmado continua confirmado.
 */
export function runSaga(count: number, failsAt: number | null, compensate: boolean): StepState[][] {
  let current: StepState[] = Array.from({ length: count }, () => 'waiting');
  const frames = [current];
  const change = (index: number, state: StepState) => {
    current = current.with(index, state);
    frames.push(current);
  };

  for (let index = 0; index < count; index++) {
    if (index === failsAt) {
      change(index, 'failed');
      if (compensate) for (let previous = index - 1; previous >= 0; previous--) change(previous, 'undone');
      return frames;
    }
    change(index, 'done');
  }
  return frames;
}

/** A primeira etapa cobra o crédito: enquanto ela estiver de pé, falta um no saldo. */
export const balanceOf = (states: readonly StepState[]): number =>
  states[0] === 'done' ? CREDITS - 1 : CREDITS;

export function outcomeOf(states: readonly StepState[], compensate: boolean): Outcome {
  if (states.includes('failed')) {
    if (!compensate) return 'stuck';
    return states.includes('done') ? 'compensating' : 'compensated';
  }
  if (states.every((state) => state === 'done')) return 'finished';
  return states.every((state) => state === 'waiting') ? 'idle' : 'running';
}
