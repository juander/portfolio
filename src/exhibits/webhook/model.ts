export type Outcome = 'processado' | 'repetido' | 'recusado';

export interface Delivery {
  event: number;
  signed: boolean;
  outcome: Outcome;
}

export interface Receiver {
  /** Eventos cujo efeito já foi aplicado. */
  applied: readonly number[];
  deliveries: readonly Delivery[];
}

export const emptyReceiver: Receiver = { applied: [], deliveries: [] };

/** A assinatura é conferida antes de tudo: um evento recusado não conta como já visto. */
export function receive(receiver: Receiver, event: number, signed: boolean): Receiver {
  const outcome: Outcome = !signed
    ? 'recusado'
    : receiver.applied.includes(event)
      ? 'repetido'
      : 'processado';
  return {
    applied: outcome === 'processado' ? [...receiver.applied, event] : receiver.applied,
    deliveries: [...receiver.deliveries, { event, signed, outcome }],
  };
}

/** Repete o último envio como ele foi: mesmo evento, mesma assinatura. */
export function resendLast(receiver: Receiver): Receiver {
  const last = receiver.deliveries.at(-1);
  return last ? receive(receiver, last.event, last.signed) : receiver;
}

export const nextEvent = (receiver: Receiver): number =>
  Math.max(0, ...receiver.deliveries.map(({ event }) => event)) + 1;

/** Estado inicial da demonstração: um evento de cada desfecho e, depois da recusa, a entrega legítima. */
export const sample: Receiver = [
  { event: 1, signed: true },
  { event: 1, signed: true },
  { event: 2, signed: false },
  { event: 2, signed: true },
].reduce((receiver, { event, signed }) => receive(receiver, event, signed), emptyReceiver);
