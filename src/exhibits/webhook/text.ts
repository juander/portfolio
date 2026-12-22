import type { Lang } from '../../lib/lang';
import type { Outcome, Receiver } from './model';

interface WebhookText {
  event: string;
  outcomes: Record<Outcome, string>;
  sendNew: string;
  sendAgain: string;
  sendForged: string;
  received: (count: number) => string;
  applied: (count: number) => string;
}

export const text: Record<Lang, WebhookText> = {
  pt: {
    event: 'Evento',
    outcomes: {
      processado: 'processado',
      repetido: 'ignorado, já tinha sido processado',
      recusado: 'recusado, assinatura inválida',
    },
    sendNew: 'Enviar evento novo',
    sendAgain: 'Reenviar o último',
    sendForged: 'Enviar com assinatura inválida',
    received: (count) => (count === 1 ? '1 evento recebido' : `${count} eventos recebidos`),
    applied: (count) => (count === 1 ? '1 efeito aplicado' : `${count} efeitos aplicados`),
  },
  en: {
    event: 'Event',
    outcomes: {
      processado: 'processed',
      repetido: 'ignored, already processed',
      recusado: 'rejected, invalid signature',
    },
    sendNew: 'Send a new event',
    sendAgain: 'Resend the last one',
    sendForged: 'Send with an invalid signature',
    received: (count) => (count === 1 ? '1 event received' : `${count} events received`),
    applied: (count) => (count === 1 ? '1 effect applied' : `${count} effects applied`),
  },
};

export const describe = ({ applied, deliveries }: Receiver, lang: Lang): string =>
  `${text[lang].received(deliveries.length)}, ${text[lang].applied(applied.length)}.`;
