export interface Step {
  label: string;
  /** Como a etapa se descreve quando dá certo e quando é compensada. */
  done: string;
  undone: string;
}

export const steps: Step[] = [
  { label: 'Reservar o uso', done: 'reservado', undone: 'reserva desfeita' },
  { label: 'Registrar o pedido', done: 'registrado', undone: 'registro desfeito' },
  { label: 'Chamar o provedor de IA', done: 'respondido', undone: 'resposta descartada' },
  { label: 'Guardar o resultado', done: 'guardado', undone: 'resultado apagado' },
];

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

export function labelOf(index: number, state: StepState): string {
  const step = steps[index] as Step;
  return { waiting: 'aguardando', done: step.done, failed: 'sem resposta', undone: step.undone }[state];
}

export function describe(states: readonly StepState[]): string {
  if (states.includes('failed')) {
    const undone = states.filter((state) => state === 'undone').length;
    return states.includes('done')
      ? 'O provedor não respondeu. Desfazendo o que já foi feito, da última etapa para a primeira.'
      : `O provedor não respondeu. As ${undone} etapas anteriores foram desfeitas e o sistema segue de pé.`;
  }
  if (states.every((state) => state === 'done')) return 'As quatro etapas terminaram.';
  if (states.every((state) => state === 'waiting')) return 'Escolha como executar.';
  return 'Executando, uma etapa por vez.';
}
