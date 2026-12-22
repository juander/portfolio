import { expect, it } from 'vitest';
import { ARRIVALS, CLOUD, LOCAL, OPEN_ROUNDS, THRESHOLD, advance, idle, sample, type State } from './model';
import { describe } from './text';

const { peak, calm } = ARRIVALS;

it('em qualquer sequência, nenhum pedido se perde e nenhum teto é passado', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let state: State = idle;
  let arrived = 0;
  let served = 0;
  for (let round = 0; round < 2000; round++) {
    const arriving = Math.floor(random() * 10);
    state = advance(state, arriving, random() > 0.4);
    arrived += arriving;
    served += state.local + state.cloud;
    expect(served + state.waiting).toBe(arrived);
    expect(state.local).toBeLessThanOrEqual(LOCAL);
    expect(state.cloud).toBeLessThanOrEqual(CLOUD);
    expect(state.failed).toBeLessThanOrEqual(THRESHOLD);
  }
});

it('a nuvem só recebe o que passa do teto local', () => {
  expect(advance(idle, LOCAL, true).cloud).toBe(0);
  expect(advance(idle, LOCAL + 1, true).cloud).toBe(1);
});

it('abre depois de duas falhas, não tenta enquanto está aberto e volta a tentar sozinho', () => {
  let state = advance(idle, peak, false);
  expect(state).toMatchObject({ failed: THRESHOLD, openFor: OPEN_ROUNDS });
  for (let round = 0; round < OPEN_ROUNDS; round++) {
    state = advance(state, peak, true);
    expect(state).toMatchObject({ cloud: 0, failed: 0, skipped: true });
  }
  expect(advance(state, calm, true).cloud).toBeGreaterThan(0);
});

it('falhas separadas por um sucesso não somam', () => {
  let state = advance(idle, LOCAL + 1, false);
  expect(state).toMatchObject({ strikes: 1, openFor: 0 });
  state = advance(state, LOCAL, true);
  expect(state.strikes).toBe(0);
});

it('descreve cada situação nos dois idiomas', () => {
  expect(describe(sample, 'pt')).toBe('4 na máquina local e 4 na nuvem. Ninguém espera.');
  expect(describe(advance(idle, calm, true), 'en')).toBe('The local machine handled everything.');
  expect(describe(advance(idle, peak, false), 'pt')).toBe(
    'A nuvem falhou duas vezes e o circuito abriu. 4 pedidos esperam vaga na máquina local.',
  );
});
