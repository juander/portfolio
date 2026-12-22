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

/**
 * Sem conferência, todo aviso vale. Com ela, a assinatura vem antes de tudo: um evento recusado não conta
 * como já visto.
 */
export function receive(receiver: Receiver, event: number, signed: boolean, checked: boolean): Receiver {
  const outcome: Outcome = !checked
    ? 'processado'
    : !signed
      ? 'recusado'
      : receiver.applied.includes(event)
        ? 'repetido'
        : 'processado';
  return {
    applied: outcome === 'processado' ? [...receiver.applied, event] : receiver.applied,
    deliveries: [...receiver.deliveries, { event, signed, outcome }],
  };
}

/** Créditos de um pagamento. */
export const CREDITS = 5;

export type Kind = 'repeat' | 'forged';

/** As duas falhas: o aviso verdadeiro que chega duas vezes e o aviso de um pagamento que não existiu. */
export const run = (kind: Kind, checked: boolean): Receiver =>
  (kind === 'repeat' ? [true, true] : [false]).reduce(
    (receiver, signed) => receive(receiver, 1, signed, checked),
    emptyReceiver,
  );

export const creditsOf = ({ applied }: Receiver): number => applied.length * CREDITS;

/** Créditos sem pagamento: no aviso repetido, um deles foi pago; no falso, nenhum. */
export const excessOf = (kind: Kind, receiver: Receiver): number =>
  Math.max(0, creditsOf(receiver) - (kind === 'repeat' ? CREDITS : 0));
