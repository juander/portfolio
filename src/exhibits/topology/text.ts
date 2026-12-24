import type { Lang } from '../../lib/lang';
import { actionOf, type Action, type Delivery, type Registration, type Signup } from './model';

interface TopologyText {
  choose: string;
  publishes: string;
  receives: string;
  idle: string;
  silent: string;
  written: string;
  map: string;
  signup: SignupText;
}

interface SignupText {
  intro: string;
  direct: string;
  project: string;
  users: string;
  finance: string;
  analytics: string;
  records: Record<Registration, string>;
  up: string;
  down: string;
  calls: Record<Exclude<Delivery, 'queued'>, string>;
  queue: (messages: number) => string;
  received: string;
  check: string;
  actions: Record<Action, string>;
  ready: string;
  dropped: string;
  readyProject: string;
  droppedProject: string;
  calling: string;
  publishing: string;
  returning: string;
  failed: string;
  waiting: string;
  done: string;
  hook: string;
}

export const text: Record<Lang, TopologyText> = {
  pt: {
    choose: 'Escolha um evento',
    publishes: 'publica',
    receives: 'recebe',
    idle: 'troca eventos, mas não este',
    silent: 'não troca eventos',
    written: 'As partes do sistema e os eventos, em texto',
    map: 'O mapa completo, com os cinco eventos',
    signup: {
      intro: 'A academia cadastra um funcionário, e dois outros sistemas precisam saber: Finanças e Análise.',
      direct: 'Se fosse chamada direta (o FitCore não faz assim)',
      project: 'Como o FitCore faz',
      users: 'Usuários',
      finance: 'Finanças',
      analytics: 'Análise',
      records: {
        none: 'nenhum cadastro',
        saving: 'cadastrando…',
        saved: 'salvo no banco',
        failed: 'cadastro falhou',
      },
      up: 'no ar',
      down: 'fora do ar',
      calls: { idle: 'chamada', calling: 'esperando…', got: 'respondeu', silent: 'sem resposta' },
      queue: (messages) => `fila: ${messages}`,
      received: 'recebeu',
      check: 'Publicar um aviso só, com uma fila para cada serviço',
      actions: {
        drop: 'Derrubar a Análise',
        register: 'Cadastrar funcionário',
        restore: 'Religar a Análise',
        restart: 'Recomeçar',
      },
      ready: 'Tudo no ar. Derrube a Análise e veja o que acontece com o cadastro.',
      dropped: 'A Análise está fora do ar. Cadastre um funcionário.',
      readyProject: 'Agora Usuários avisa pelas filas. Derrube a Análise.',
      droppedProject: 'Agora Usuários avisa pelas filas. Cadastre com a Análise fora do ar.',
      calling: 'Usuários chama um serviço de cada vez e espera a resposta.',
      publishing: 'Usuários salva no banco e depois publica o aviso.',
      returning: 'A Análise voltou e vai ler a fila dela.',
      failed: 'O cadastro falhou porque a Análise não respondeu. Marque a caixa e tente de novo.',
      waiting: 'O cadastro terminou. A cópia da Análise espera na fila dela.',
      done: 'A fila esvaziou. Isso é publish/subscribe, com uma fila por consumidor.',
      hook: 'E se o cadastro for salvo e a fila estiver fora do ar?',
    },
  },
  en: {
    choose: 'Choose an event',
    publishes: 'publishes',
    receives: 'receives',
    idle: 'exchanges events, but not this one',
    silent: 'does not exchange events',
    written: 'The parts of the system and the events, as text',
    map: 'The full map, with all five events',
    signup: {
      intro: 'The gym signs up an employee, and two other systems need to know: Finance and Analytics.',
      direct: 'If it were a direct call (FitCore does not do this)',
      project: 'How FitCore does it',
      users: 'Users',
      finance: 'Finance',
      analytics: 'Analytics',
      records: {
        none: 'no sign-up yet',
        saving: 'signing up…',
        saved: 'saved to the database',
        failed: 'sign-up failed',
      },
      up: 'up',
      down: 'down',
      calls: { idle: 'call', calling: 'waiting…', got: 'answered', silent: 'no answer' },
      queue: (messages) => `queue: ${messages}`,
      received: 'received',
      check: 'Publish a single notice, with one queue per service',
      actions: {
        drop: 'Take Analytics down',
        register: 'Sign up an employee',
        restore: 'Bring Analytics back',
        restart: 'Start over',
      },
      ready: 'Everything is up. Take Analytics down and see what happens to the sign-up.',
      dropped: 'Analytics is down. Sign up an employee.',
      readyProject: 'Now Users notifies through queues. Take Analytics down.',
      droppedProject: 'Now Users notifies through queues. Sign up while Analytics is down.',
      calling: 'Users calls one service at a time and waits for the answer.',
      publishing: 'Users saves to the database and then publishes the notice.',
      returning: 'Analytics is back and about to read its queue.',
      failed: 'The sign-up failed because Analytics did not answer. Tick the box and try again.',
      waiting: 'The sign-up finished. The copy for Analytics waits in its queue.',
      done: 'The queue is empty. This is publish/subscribe, with one queue per consumer.',
      hook: 'What if the sign-up is saved and the queue is down?',
    },
  },
};

/** O que a tela diz num quadro, igual no servidor e no navegador. */
export function view(state: Signup, done: boolean, lang: Lang) {
  const words = text[lang].signup;
  const { pattern, analyticsUp, record } = state;
  const service = (delivery: Delivery, up: boolean) => ({
    up,
    delivery,
    link: pattern
      ? words.queue(delivery === 'queued' ? 1 : 0)
      : words.calls[delivery === 'queued' ? 'idle' : delivery],
    status: !up ? words.down : delivery === 'got' && pattern ? words.received : words.up,
  });
  const action = actionOf(state);
  let verdict: string;
  if (!done) {
    verdict = !pattern ? words.calling : analyticsUp ? words.returning : words.publishing;
  } else if (action === 'restart') verdict = words.done;
  else if (record === 'failed') verdict = words.failed;
  else if (record === 'saved') verdict = words.waiting;
  else if (pattern) verdict = analyticsUp ? words.readyProject : words.droppedProject;
  else verdict = analyticsUp ? words.ready : words.dropped;
  return {
    mode: pattern ? words.project : words.direct,
    record: words.records[record],
    finance: service(state.finance, true),
    analytics: service(state.analytics, analyticsUp),
    action: words.actions[action],
    verdict,
    damaged: record === 'failed',
    hook: done && action === 'restart',
  };
}
