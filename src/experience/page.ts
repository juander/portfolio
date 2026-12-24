import type { Lang } from '../lib/lang';

/** Textos que só o servidor usa: não pesam no JavaScript da página. */
export const page: Record<
  Lang,
  {
    night: string;
    leave: string;
    /** Voltar ao começo da noite, com a pergunta que evita perder a partida sem querer. */
    restart: { button: string; title: string; body: string; keep: string; wipe: string };
    /** O botão de som onde só cabe uma palavra. */
    sound: string;
    board: string;
    tray: string;
    results: string;
    stop: string;
    still: { title: string; intro: string; promise: string };
  }
> = {
  pt: {
    night: 'Horas da noite',
    leave: 'Sair',
    restart: {
      button: 'Recomeçar',
      title: 'Recomeçar do zero?',
      body: 'Suas escolhas desta partida serão apagadas.',
      keep: 'Continuar jogando',
      wipe: 'Recomeçar do zero',
    },
    sound: 'Som',
    board: 'A arquitetura agora',
    tray: 'Peças',
    results: 'Resultado do teste',
    stop: 'agora',
    still: {
      title: 'A noite, por escrito',
      intro:
        'Montar o sistema e rodar os testes depende de JavaScript, que está desligado aqui. Abaixo estão as decisões de cada parada e o que cada uma dá e cobra.',
      promise: 'Promete',
    },
  },
  en: {
    night: 'Hours of the night',
    leave: 'Leave',
    restart: {
      button: 'Restart',
      title: 'Restart from scratch?',
      body: 'Your choices in this game will be erased.',
      keep: 'Keep playing',
      wipe: 'Restart from scratch',
    },
    sound: 'Sound',
    board: 'The architecture now',
    tray: 'Pieces',
    results: 'Test result',
    stop: 'now',
    still: {
      title: 'The night, in writing',
      intro:
        'Building the system and running the tests needs JavaScript, which is off here. Below are the decisions at each stop, with what each one gives and charges.',
      promise: 'Promises',
    },
  },
};
