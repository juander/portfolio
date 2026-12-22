import type { Lang } from '../../lib/lang';
import { CREDITS, creditsOf, excessOf, type Kind, type Outcome, type Receiver } from './model';

interface WebhookText {
  intro: string;
  notices: readonly [string, string];
  waiting: string;
  outcomes: Record<Outcome, string>;
  again: string;
  check: string;
  buttons: Record<Kind, string>;
  balance: (credits: number, excess: number) => string;
  idle: string;
  running: string;
  verdicts: Record<Kind, { open: string; checked: string }>;
  hook: string;
}

export const text: Record<Lang, WebhookText> = {
  pt: {
    intro: `Um pagamento avisa o sistema: entram ${CREDITS} créditos.`,
    notices: ['1º aviso', '2º aviso'],
    waiting: 'aguardando',
    outcomes: {
      processado: `creditou ${CREDITS}`,
      repetido: 'repetido, ignorado',
      recusado: 'falso, recusado',
    },
    again: `creditou mais ${CREDITS}`,
    check: 'Conferir cada aviso antes de creditar',
    buttons: { repeat: 'Repetir o aviso', forged: 'Mandar um aviso falso' },
    balance: (credits, excess) =>
      excess ? `Créditos: ${credits}, sendo ${excess} sem pagamento` : `Créditos: ${credits}`,
    idle: 'Repita o aviso ou invente um, e conte os créditos.',
    running: 'Recebendo os avisos.',
    verdicts: {
      repeat: {
        open: 'Pagou uma vez e recebeu duas.',
        checked: 'Entrou uma vez só. Reconhecer o repetido é idempotência.',
      },
      forged: {
        open: 'Ninguém pagou e os créditos entraram.',
        checked: 'O falso ficou de fora. Conferir quem mandou é assinatura.',
      },
    },
    hook: 'E se o mesmo aviso chegar a dois pods ao mesmo tempo?',
  },
  en: {
    intro: `A payment notifies the system: ${CREDITS} credits come in.`,
    notices: ['1st notice', '2nd notice'],
    waiting: 'waiting',
    outcomes: {
      processado: `added ${CREDITS}`,
      repetido: 'repeated, ignored',
      recusado: 'fake, rejected',
    },
    again: `added ${CREDITS} more`,
    check: 'Check each notice before adding credits',
    buttons: { repeat: 'Repeat the notice', forged: 'Send a fake notice' },
    balance: (credits, excess) =>
      excess ? `Credits: ${credits}, ${excess} of them unpaid` : `Credits: ${credits}`,
    idle: 'Repeat the notice or make one up, and count the credits.',
    running: 'Receiving the notices.',
    verdicts: {
      repeat: {
        open: 'You paid once and got it twice.',
        checked: 'It came in once. Recognizing a repeat is idempotency.',
      },
      forged: {
        open: 'Nobody paid and the credits came in.',
        checked: 'The fake one stayed out. Checking who sent it is a signature.',
      },
    },
    hook: 'What if the same notice reaches two pods at the same time?',
  },
};

/** O que a tela diz depois de `arrived` avisos, igual no servidor e no navegador. */
export function view(kind: Kind | null, checked: boolean, receiver: Receiver, arrived: number, lang: Lang) {
  const words = text[lang];
  const seen: Receiver = {
    applied: receiver.applied.slice(
      0,
      receiver.deliveries.slice(0, arrived).filter(({ outcome }) => outcome === 'processado').length,
    ),
    deliveries: receiver.deliveries.slice(0, arrived),
  };
  const done = kind !== null && arrived === receiver.deliveries.length;
  const excess = kind ? excessOf(kind, seen) : 0;
  return {
    notices: words.notices.map((label, index) => {
      const delivery = seen.deliveries[index];
      return {
        label,
        outcome: delivery?.outcome ?? 'waiting',
        forged: delivery?.signed === false,
        status: !delivery
          ? words.waiting
          : index > 0 && delivery.outcome === 'processado'
            ? words.again
            : words.outcomes[delivery.outcome],
      };
    }),
    credits: creditsOf(seen),
    excess,
    balance: words.balance(creditsOf(seen), excess),
    damaged: done && !checked,
    safe: done && checked,
    verdict: !kind ? words.idle : !done ? words.running : words.verdicts[kind][checked ? 'checked' : 'open'],
  };
}
