import type { Lang } from '../../lib/lang';
import { REQUESTS, TIMEOUT, outage, wasted, type Cloud, type Frame, type Request } from './model';

export type Story = 'outage' | 'recovery';

interface OverflowText {
  intro: string;
  local: string;
  cloud: string;
  clouds: Record<Cloud, string>;
  list: string;
  request: (n: number) => string;
  requests: Record<Request, string>;
  balance: (seconds: number) => string;
  without: (seconds: number) => string;
  check: string;
  run: string;
  back: string;
  idle: string;
  running: string;
  open: string;
  opened: string;
  recovered: string;
  hook: string;
}

export const text: Record<Lang, OverflowText> = {
  pt: {
    intro: 'Hora de pico. A sua máquina lotou e o que sobra vai para a nuvem.',
    local: 'Máquina: lotada',
    cloud: 'Nuvem',
    clouds: { up: 'no ar', down: 'fora do ar', open: 'sem chamadas', half: 'um teste' },
    list: `${REQUESTS} pedidos que não couberam`,
    request: (n) => `Pedido ${n}`,
    requests: {
      idle: '–',
      trying: 'tenta',
      failed: `+${TIMEOUT} s`,
      skipped: '0 s',
      testing: 'testa',
      cloud: 'nuvem',
    },
    balance: (seconds) => `Esperando a nuvem fora do ar: ${seconds} s.`,
    without: (seconds) => `Sem parar de tentar: ${seconds} s.`,
    check: 'Parar de tentar depois de duas falhas',
    run: 'Derrubar a nuvem no pico',
    back: 'Dois minutos depois, a nuvem volta',
    idle: 'Derrube a nuvem e veja quanto cada pedido espera.',
    running: 'Os pedidos estão saindo, um por vez.',
    open: 'Todos foram até a nuvem caída, esperaram à toa e só então voltaram para a sua máquina.',
    opened: 'Duas falhas, e os outros nem tentaram. Isso é circuit breaker.',
    recovered: 'Um pedido testou a nuvem antes dos outros. Isso é half-open, o circuito meio aberto.',
    hook: 'E com dez máquinas, cada uma com o seu circuito: quantas vão testar a nuvem de uma vez?',
  },
  en: {
    intro: 'Rush hour. Your machine is full and the rest goes to the cloud.',
    local: 'Machine: full',
    cloud: 'Cloud',
    clouds: { up: 'up', down: 'down', open: 'no calls', half: 'one test' },
    list: `${REQUESTS} requests that did not fit`,
    request: (n) => `Request ${n}`,
    requests: {
      idle: '–',
      trying: 'tries',
      failed: `+${TIMEOUT} s`,
      skipped: '0 s',
      testing: 'tests',
      cloud: 'cloud',
    },
    balance: (seconds) => `Waiting on the dead cloud: ${seconds} s.`,
    without: (seconds) => `Without giving up: ${seconds} s.`,
    check: 'Stop trying after two failures',
    run: 'Take the cloud down at rush hour',
    back: 'Two minutes later, the cloud is back',
    idle: 'Take the cloud down and see how long each request waits.',
    running: 'Requests are going out, one at a time.',
    open: 'Every one went to the dead cloud, waited for nothing and only then came back to your machine.',
    opened: 'Two failures, and the others did not even try. This is a circuit breaker.',
    recovered: 'One request tested the cloud before the others. This is the half-open state.',
    hook: 'And with ten machines, each with its own circuit: how many will test the cloud at once?',
  },
};

/** O que a tela diz num quadro, igual no servidor e no navegador. */
export function view(story: Story | null, breaker: boolean, frame: Frame, done: boolean, lang: Lang) {
  const words = text[lang];
  const spared = story === 'outage' && breaker && done;
  const balance = words.balance(wasted(frame));
  return {
    cloud: `${words.cloud}: ${words.clouds[frame.cloud]}`,
    requests: frame.requests.map((state) => ({ state, label: words.requests[state] })),
    balance: spared ? `${balance} ${words.without(wasted(outage(false).at(-1) ?? frame))}` : balance,
    verdict: !story
      ? words.idle
      : !done
        ? words.running
        : story === 'recovery'
          ? words.recovered
          : breaker
            ? words.opened
            : words.open,
    damaged: story === 'outage' && !breaker && done,
    canReturn: story === 'recovery' || spared,
    hook: story === 'recovery' && done,
  };
}
