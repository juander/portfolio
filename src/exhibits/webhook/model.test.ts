import { expect, it } from 'vitest';
import { emptyReceiver, nextEvent, receive, resendLast } from './model';
import { describe } from './text';

it('nunca processa o mesmo evento duas vezes, em qualquer sequência de entregas', () => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 200; round++) {
    let receiver = emptyReceiver;
    for (let i = 0; i < 40; i++) receiver = receive(receiver, Math.ceil(random() * 8), random() > 0.3);
    const processed = receiver.deliveries.filter(({ outcome }) => outcome === 'processado');
    expect(new Set(processed.map(({ event }) => event)).size).toBe(processed.length);
    expect(receiver.applied).toEqual(processed.map(({ event }) => event));
  }
});

it('recusar uma assinatura inválida não impede a entrega legítima depois', () => {
  const receiver = receive(receive(emptyReceiver, 1, false), 1, true);
  expect(receiver.deliveries.map(({ outcome }) => outcome)).toEqual(['recusado', 'processado']);
});

it('numera os eventos e resume o que aconteceu', () => {
  let receiver = receive(emptyReceiver, 1, true);
  receiver = receive(receiver, 1, true);
  expect(nextEvent(receiver)).toBe(2);
  expect(describe(receiver, 'pt')).toBe('2 eventos recebidos, 1 efeito aplicado.');
});

it('reenviar repete o último envio como ele foi, inclusive a assinatura', () => {
  const repeated = resendLast(receive(emptyReceiver, 1, true));
  expect(repeated.deliveries.at(-1)).toEqual({ event: 1, signed: true, outcome: 'repetido' });
  const refused = resendLast(receive(repeated, 2, false));
  expect(refused.deliveries.at(-1)).toEqual({ event: 2, signed: false, outcome: 'recusado' });
});
