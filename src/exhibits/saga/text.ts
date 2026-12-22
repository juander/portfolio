import type { Lang } from '../../lib/lang';
import type { StepState } from './model';

interface SagaText {
  /** Como cada etapa se chama, como fica quando dá certo e quando é compensada. */
  steps: { label: string; done: string; undone: string }[];
  waiting: string;
  failed: string;
  run: string;
  runFailing: string;
  undoing: string;
  undone: (count: number) => string;
  finished: string;
  idle: string;
  running: string;
}

export const text: Record<Lang, SagaText> = {
  pt: {
    steps: [
      { label: 'Reservar o uso', done: 'reservado', undone: 'reserva desfeita' },
      { label: 'Registrar o pedido', done: 'registrado', undone: 'registro desfeito' },
      { label: 'Chamar o provedor de IA', done: 'respondido', undone: 'resposta descartada' },
      { label: 'Guardar o resultado', done: 'guardado', undone: 'resultado apagado' },
    ],
    waiting: 'aguardando',
    failed: 'sem resposta',
    run: 'Executar',
    runFailing: 'Executar com o provedor fora do ar',
    undoing: 'O provedor não respondeu. Desfazendo o que já foi feito, da última etapa para a primeira.',
    undone: (count) =>
      `O provedor não respondeu. As ${count} etapas anteriores foram desfeitas e o sistema segue de pé.`,
    finished: 'As quatro etapas terminaram.',
    idle: 'Escolha como executar.',
    running: 'Executando, uma etapa por vez.',
  },
  en: {
    steps: [
      { label: 'Reserve the usage', done: 'reserved', undone: 'reservation undone' },
      { label: 'Record the request', done: 'recorded', undone: 'record undone' },
      { label: 'Call the AI provider', done: 'answered', undone: 'answer discarded' },
      { label: 'Store the result', done: 'stored', undone: 'result deleted' },
    ],
    waiting: 'waiting',
    failed: 'no response',
    run: 'Run',
    runFailing: 'Run with the provider down',
    undoing: 'The provider did not respond. Undoing what was already done, from the last step to the first.',
    undone: (count) =>
      `The provider did not respond. The ${count} previous steps were undone and the system is still up.`,
    finished: 'All four steps finished.',
    idle: 'Choose how to run it.',
    running: 'Running, one step at a time.',
  },
};

export function labelOf(index: number, state: StepState, lang: Lang): string {
  const { steps, waiting, failed } = text[lang];
  return { waiting, failed, done: steps[index]?.done ?? '', undone: steps[index]?.undone ?? '' }[state];
}

export function describe(states: readonly StepState[], lang: Lang): string {
  const words = text[lang];
  if (states.includes('failed')) {
    const undone = states.filter((state) => state === 'undone').length;
    return states.includes('done') ? words.undoing : words.undone(undone);
  }
  if (states.every((state) => state === 'done')) return words.finished;
  if (states.every((state) => state === 'waiting')) return words.idle;
  return words.running;
}
