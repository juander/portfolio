import type { Lang } from '../../lib/lang';
import { CREDITS, balanceOf, outcomeOf, type Outcome, type StepState } from './model';

interface SagaText {
  intro: string;
  /** Cada etapa: o nome, o nome da ação que a compensa e o que acontece com ela em cada situação. */
  steps: { label: string; undo: string; done: string; stuck: string; undone: string }[];
  waiting: string;
  failed: string;
  never: string;
  compensate: string;
  run: string;
  runFailing: string;
  fields: { credits: string; order: string; summary: string };
  balance: (credits: number) => string;
  order: Record<'none' | 'open' | 'done' | 'stuck' | 'cancelled', string>;
  summary: Record<'none' | 'delivered' | 'retry', string>;
  verdicts: Record<Outcome, string>;
  /** A pergunta que fica: o que muda quando as etapas moram em serviços diferentes. */
  hook: string;
}

export const text: Record<Lang, SagaText> = {
  pt: {
    intro: 'Você pede um resumo à IA. Custa 1 crédito.',
    steps: [
      {
        label: 'Reservar 1 crédito',
        undo: 'Devolver o crédito',
        done: 'feito',
        stuck: 'ficou cobrado',
        undone: 'devolvido',
      },
      {
        label: 'Registrar o pedido',
        undo: 'Cancelar o pedido',
        done: 'feito',
        stuck: 'ficou aberto',
        undone: 'cancelado',
      },
      { label: 'Chamar a IA', undo: '', done: 'respondeu', stuck: 'respondeu', undone: '' },
      { label: 'Entregar o resumo', undo: '', done: 'feito', stuck: 'feito', undone: '' },
    ],
    waiting: 'aguardando',
    failed: 'sem resposta',
    never: 'não acontece',
    compensate: 'Compensar se a IA falhar',
    run: 'Pedir o resumo',
    runFailing: 'Pedir com a IA fora do ar',
    fields: { credits: 'Créditos', order: 'Pedido', summary: 'Resumo' },
    balance: (credits) => `${credits} de ${CREDITS}`,
    order: {
      none: 'nenhum',
      open: 'em andamento',
      done: 'concluído',
      stuck: '“em andamento” para sempre',
      cancelled: 'cancelado',
    },
    summary: { none: 'nenhum', delivered: 'entregue', retry: 'nenhum, pode tentar de novo' },
    verdicts: {
      idle: 'Derrube a IA e veja o que sobra.',
      running: 'Executando, um passo por vez.',
      finished: 'Pagou 1 crédito e recebeu o resumo. Agora derrube a IA.',
      stuck: 'Você pagou e não recebeu nada. Ligue a compensação e peça de novo.',
      compensating: 'A IA não respondeu. Compensando do último passo para o primeiro.',
      compensated:
        'Isso é uma Saga: cada passo é confirmado sozinho e, se um falha, uma ação contrária compensa os anteriores.',
    },
    hook: 'Aqui tudo mora num sistema só. E com cada passo num serviço, em pods diferentes, conversando por eventos: orquestração ou coreografia? Como publicar o evento sem perdê-lo? E se a própria compensação falhar?',
  },
  en: {
    intro: 'You ask an AI for a summary. It costs 1 credit.',
    steps: [
      {
        label: 'Reserve 1 credit',
        undo: 'Return the credit',
        done: 'done',
        stuck: 'stays charged',
        undone: 'returned',
      },
      {
        label: 'Record the request',
        undo: 'Cancel the request',
        done: 'done',
        stuck: 'stays open',
        undone: 'cancelled',
      },
      { label: 'Call the AI', undo: '', done: 'answered', stuck: 'answered', undone: '' },
      { label: 'Deliver the summary', undo: '', done: 'done', stuck: 'done', undone: '' },
    ],
    waiting: 'waiting',
    failed: 'no response',
    never: 'never happens',
    compensate: 'Compensate if the AI fails',
    run: 'Ask for the summary',
    runFailing: 'Ask with the AI down',
    fields: { credits: 'Credits', order: 'Request', summary: 'Summary' },
    balance: (credits) => `${credits} of ${CREDITS}`,
    order: {
      none: 'none',
      open: 'in progress',
      done: 'completed',
      stuck: '“in progress” forever',
      cancelled: 'cancelled',
    },
    summary: { none: 'none', delivered: 'delivered', retry: 'none, you can try again' },
    verdicts: {
      idle: 'Take the AI down and see what is left.',
      running: 'Running, one step at a time.',
      finished: 'You paid 1 credit and got the summary. Now take the AI down.',
      stuck: 'You paid and got nothing. Turn compensation on and ask again.',
      compensating: 'The AI did not answer. Compensating from the last step to the first.',
      compensated:
        'This is a Saga: each step commits on its own and, if one fails, an opposite action compensates the earlier ones.',
    },
    hook: 'Here everything lives in one system. What if each step is a service, in different pods, talking through events: orchestration or choreography? How do you publish the event without losing it? And what if the compensation itself fails?',
  },
};

export interface Row {
  state: StepState;
  label: string;
  status: string;
}

/** O que a tela diz em um quadro, igual no servidor e no navegador. */
export function view(states: readonly StepState[], compensate: boolean, lang: Lang) {
  const words = text[lang];
  const outcome = outcomeOf(states, compensate);
  const broken = states.includes('failed');
  const rows: Row[] = words.steps.map((step, index) => {
    const state = states[index] ?? 'waiting';
    return {
      state,
      label: state === 'undone' ? step.undo : step.label,
      status: {
        waiting: broken ? words.never : words.waiting,
        done: outcome === 'stuck' ? step.stuck : step.done,
        failed: words.failed,
        undone: step.undone,
      }[state],
    };
  });
  const order = {
    idle: 'none',
    running: states[1] === 'done' ? 'open' : 'none',
    finished: 'done',
    stuck: 'stuck',
    compensating: states[1] === 'done' ? 'open' : 'cancelled',
    compensated: 'cancelled',
  } as const;
  const summary = outcome === 'finished' ? 'delivered' : outcome === 'compensated' ? 'retry' : 'none';
  return {
    outcome,
    rows,
    credits: words.balance(balanceOf(states)),
    spent: CREDITS - balanceOf(states),
    order: words.order[order[outcome]],
    summary: words.summary[summary],
    verdict: words.verdicts[outcome],
  };
}
