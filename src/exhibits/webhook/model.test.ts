import { expect, it } from 'vitest';
import { CREDITS, creditsOf, emptyReceiver, excessOf, receive, run } from './model';

const outcomes = (kind: 'repeat' | 'forged', checked: boolean) =>
  run(kind, checked).deliveries.map(({ outcome }) => outcome);

it('com a conferência, nunca processa o mesmo evento duas vezes', () => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 200; round++) {
    let receiver = emptyReceiver;
    for (let i = 0; i < 40; i++) receiver = receive(receiver, Math.ceil(random() * 8), random() > 0.3, true);
    expect(new Set(receiver.applied).size).toBe(receiver.applied.length);
  }
});

it('recusar uma assinatura inválida não impede a entrega legítima depois', () => {
  const receiver = receive(receive(emptyReceiver, 1, false, true), 1, true, true);
  expect(receiver.deliveries.map(({ outcome }) => outcome)).toEqual(['recusado', 'processado']);
});

it('sem a conferência, o aviso repetido credita duas vezes e o falso é aceito', () => {
  expect(outcomes('repeat', false)).toEqual(['processado', 'processado']);
  expect(creditsOf(run('repeat', false))).toBe(2 * CREDITS);
  expect(excessOf('repeat', run('repeat', false))).toBe(CREDITS);
  expect(outcomes('forged', false)).toEqual(['processado']);
  expect(excessOf('forged', run('forged', false))).toBe(CREDITS);
});

it('com a conferência, entra uma vez e o falso é recusado', () => {
  expect(outcomes('repeat', true)).toEqual(['processado', 'repetido']);
  expect(creditsOf(run('repeat', true))).toBe(CREDITS);
  expect(excessOf('repeat', run('repeat', true))).toBe(0);
  expect(outcomes('forged', true)).toEqual(['recusado']);
  expect(creditsOf(run('forged', true))).toBe(0);
});
