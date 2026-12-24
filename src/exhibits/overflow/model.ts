/** Pedidos que não couberam na máquina local e vão para a nuvem, um a um. Números ilustrativos. */
export const REQUESTS = 6;
/** Segundos que um pedido espera a nuvem que não responde. */
export const TIMEOUT = 10;
/** Falhas seguidas que abrem o circuit breaker. */
export const THRESHOLD = 2;

/** `open`: ninguém chama. `half`: um pedido testa antes dos outros. */
export type Cloud = 'up' | 'down' | 'open' | 'half';
export type Request = 'idle' | 'trying' | 'failed' | 'skipped' | 'testing' | 'cloud';

export interface Frame {
  cloud: Cloud;
  requests: readonly Request[];
}

export const idle: Frame = { cloud: 'up', requests: Array.from({ length: REQUESTS }, () => 'idle') };

const set = (frame: Frame, index: number, request: Request): Frame => ({
  ...frame,
  requests: frame.requests.map((current, at) => (at === index ? request : current)),
});

/** A nuvem cai na hora do pico. Um quadro por mudança. */
export function outage(breaker: boolean): Frame[] {
  let frame: Frame = { ...idle, cloud: 'down' };
  const frames: Frame[] = [];
  const tries = breaker ? THRESHOLD : REQUESTS;
  for (let index = 0; index < tries; index++) {
    frames.push((frame = set(frame, index, 'trying')));
    frames.push((frame = set(frame, index, 'failed')));
  }
  if (breaker) {
    frames.push((frame = { ...frame, cloud: 'open' }));
    frames.push({ ...frame, requests: frame.requests.map((r) => (r === 'idle' ? 'skipped' : r)) });
  }
  return frames;
}

/** Passado o tempo de circuito aberto, a nuvem já voltou: um testa e, se der certo, o resto vai. */
export function recovery(): Frame[] {
  const half: Frame = set({ ...idle, cloud: 'half' }, 0, 'testing');
  const closed: Frame = set({ ...half, cloud: 'up' }, 0, 'cloud');
  return [half, closed, { cloud: 'up', requests: idle.requests.map(() => 'cloud') }];
}

/** Segundos gastos esperando a nuvem que não respondeu. */
export const wasted = ({ requests }: Frame): number =>
  requests.filter((request) => request === 'failed').length * TIMEOUT;
