import { expect, it } from 'vitest';
import { REQUESTS, THRESHOLD, TIMEOUT, idle, outage, recovery, wasted, type Frame } from './model';
import { view } from './text';

const last = (frames: Frame[]) => frames.at(-1)!;
const count = (frame: Frame, state: string) => frame.requests.filter((request) => request === state).length;

it('sem circuit breaker, todos vão à nuvem fora do ar e pagam o tempo limite', () => {
  const end = last(outage(false));
  expect(count(end, 'failed')).toBe(REQUESTS);
  expect(wasted(end)).toBe(REQUESTS * TIMEOUT);
  expect(end.cloud).toBe('down');
});

it('com circuit breaker, duas falhas seguidas abrem o circuito e ninguém mais tenta', () => {
  const frames = outage(true);
  expect(count(last(frames), 'failed')).toBe(THRESHOLD);
  expect(count(last(frames), 'skipped')).toBe(REQUESTS - THRESHOLD);
  expect(last(frames).cloud).toBe('open');
  for (const frame of frames) expect(count(frame, 'trying')).toBeLessThanOrEqual(1);
});

it('na volta, um pedido testa a nuvem sozinho e só depois o resto vai', () => {
  const frames = recovery();
  for (const frame of frames.filter(({ cloud }) => cloud === 'half')) {
    expect(count(frame, 'testing')).toBe(1);
    expect(count(frame, 'idle')).toBe(REQUESTS - 1);
  }
  expect(frames[0]!.cloud).toBe('half');
  expect(last(frames).cloud).toBe('up');
  expect(count(last(frames), 'cloud')).toBe(REQUESTS);
  expect(wasted(last(frames))).toBe(0);
});

it('o nome e a pergunta só aparecem depois do que os merece', () => {
  expect(view(null, false, idle, false, 'pt').verdict).not.toContain('circuit breaker');
  expect(view('outage', false, last(outage(false)), true, 'pt').verdict).not.toContain('circuit breaker');
  const running = view('outage', true, outage(true)[0]!, false, 'pt');
  expect(running.verdict).not.toContain('circuit breaker');
  expect(running.canReturn).toBe(false);
  const opened = view('outage', true, last(outage(true)), true, 'pt');
  expect(opened.verdict).toContain('circuit breaker');
  expect(opened.canReturn).toBe(true);
  expect(opened.hook).toBe(false);
  const back = view('recovery', true, last(recovery()), true, 'en');
  expect(back.verdict).toContain('half-open');
  expect(back.hook).toBe(true);
});

it('compara o tempo perdido só quando o circuito poupou alguma coisa', () => {
  expect(view('outage', false, last(outage(false)), true, 'pt').balance).toBe(
    'Esperando a nuvem fora do ar: 60 s.',
  );
  expect(view('outage', true, last(outage(true)), true, 'pt').balance).toBe(
    'Esperando a nuvem fora do ar: 20 s. Sem parar de tentar: 60 s.',
  );
});
