import type { Lang } from '../lib/lang';
import type { CaseLinkId } from './closing-model';
import { MINUTES_PER_HOUR, SEATS, TEAM_HOURS, type Report } from './model';
import { count } from './text';

export interface ClosingCopy {
  door: {
    forecast: string;
    arriving: string;
    noTest: string;
    pickOne: string;
    selected: (name: string) => string;
    free: string;
    hours: (hours: number, over: number) => string;
  };
  opening: {
    title: string;
    skip: string;
    /** Na queda, o relógio espera por este botão. */
    goOn: string;
    seeReport: string;
    sold: string;
    queue: string;
    errors: string;
    ofSeats: (total: string) => string;
    stillIntro: string;
    startEvent: string;
    endEvent: string;
    soldOutEvent: string;
    /** Cada corpo recebe os números daquele minuto; `failing` é a parte dos pedidos com erro, ou `null` se nenhum. */
    events: {
      /** O site não atendia ninguém quando isto aconteceu. */
      off: string;
      unrehearsed: { head: string; body: (hours: number) => string };
      warmupOk: { head: string; body: (failing: string | null) => string };
      warmupFail: { head: string; body: (errors: string) => string };
      slow: {
        head: string;
        queue: (failing: string | null) => string;
        breaker: (bought: number, failing: string | null) => string;
        storm: (bought: number, mapLost: string) => string;
        held: (bought: number, mapLost: string) => string;
        threads: Record<'storm' | 'held', (errors: string) => string>;
      };
      expired: { head: string; body: (aside: boolean, failing: string | null) => string };
      split: { head: string; refuse: string; both: string; quota: string };
      lostAlone: { head: string; body: string };
      lostReplicas: { head: string; body: (others: number, failing: string | null) => string };
      collapseHead: string;
    };
    /** A noite que foi até o fim, a que caiu e ainda vendeu, e a que parou de vender no ponto que cedeu. */
    ended: Record<'through' | 'limping' | 'stopped', (report: Report) => string>;
  };
  report: {
    shared: string;
    playOwn: string;
    moreNumbers: string;
    doorNote: string;
    choicesTitle: string;
    mapTitle: string;
    mapGaveWay: string;
    untouched: string;
    backTitle: string;
    noCauses: string;
    cases: Record<CaseLinkId, { title: string; line: string }>;
  };
}

const n = (value: number) => count(value, 'pt');
const c = (value: number) => count(value, 'en');
const minutes = (value: number) => (value === 1 ? '1 minuto' : `${value} minutos`);
const minutesEn = (value: number) => (value === 1 ? '1 minute' : `${value} minutes`);
/** Quantas compras passam e o que sobra do mapa, com o provedor lento. */
const stuck = (bought: number, mapLost: string) =>
  `De cada 100 compras, ${bought} ${bought === 1 ? 'passa' : 'passam'}, e ${mapLost === '0%' ? 'o mapa segue no ar' : `${mapLost} do mapa falha`}.`;
const stuckEn = (bought: number, mapLost: string) =>
  `Out of every 100 purchases, ${bought} ${bought === 1 ? 'goes' : 'go'} through, and ${mapLost === '0%' ? 'the map stays up' : `${mapLost} of the map fails`}.`;

export const closingCopy: Record<Lang, ClosingCopy> = {
  pt: {
    door: {
      forecast: 'Previsto no teste',
      arriving: 'Na porta agora',
      noTest: 'Sem tempo para testar.',
      pickOne: 'Escolha uma ação para abrir as vendas.',
      selected: (name) => `${name} selecionado. Pronto para abrir as vendas.`,
      free: 'Sem custo extra',
      hours: (hours, over) =>
        `${hours} h de montagem${over > 0 ? `, ${over} h além da equipe: vai sem ensaio` : ''}`,
    },
    opening: {
      title: 'Vendas abertas',
      skip: 'Ir para o resultado',
      goOn: 'Entendi, continuar',
      seeReport: 'Ver relatório da noite',
      sold: 'Ingressos vendidos',
      queue: 'Na fila',
      errors: 'Erros',
      ofSeats: (total) => `de ${total}`,
      stillIntro: 'Movimento pausado. Abaixo estão os eventos das 20h, minuto a minuto.',
      startEvent: 'As vendas abriram com três vezes a carga prevista.',
      endEvent: 'Fim da janela principal das vendas.',
      soldOutEvent: 'Ingressos esgotados.',
      events: {
        off: 'O site já não atendia ninguém neste minuto.',
        unrehearsed: {
          head: 'Erro não ensaiado',
          body: (hours) =>
            `A montagem pedia ${hours} horas, e a equipe tinha ${TEAM_HOURS}. A venda parou por ${(hours - TEAM_HOURS) * MINUTES_PER_HOUR} minutos.`,
        },
        warmupOk: {
          head: 'Novas máquinas entraram',
          body: (failing) =>
            `As dez máquinas pedidas às 19h58 começaram a atender.${failing ? ` Ainda assim, ${failing} dos pedidos falham.` : ''}`,
        },
        warmupFail: {
          head: 'Conexões recusadas',
          body: (errors) =>
            `As vinte máquinas pedem mais conexões do que o banco aceita: ${errors} dos pedidos falham.`,
        },
        slow: {
          head: 'Provedor lento (8 s)',
          queue: (failing) =>
            `As compras ficam em “processando”, e a cobrança espera na fila.${failing ? ` No resto do site, ${failing} dos pedidos falham.` : ' O site segue no ar.'}`,
          breaker: (bought, failing) =>
            `O circuit breaker abriu: ${bought ? `de cada 100 compras, só ${bought} ${bought === 1 ? 'passa' : 'passam'}` : 'quase nenhuma compra passa'}. No site todo, ${failing ?? 'quase nada'} dos pedidos ${failing ? 'falham' : 'falha'}.`,
          storm: (bought, mapLost) =>
            `Cada compra virou até 27 chamadas, presas às conexões do banco. ${stuck(bought, mapLost)}`,
          held: (bought, mapLost) =>
            `As compras em espera prendem as conexões do banco. ${stuck(bought, mapLost)}`,
          threads: {
            storm: (errors) =>
              `Cada compra virou até 27 chamadas e ocupou a aplicação. Nem o mapa responde: ${errors} de erro.`,
            held: (errors) =>
              `As compras em espera ocuparam todos os lugares da aplicação. O mapa sofre junto: ${errors} de erro.`,
          },
        },
        expired: {
          head: 'Cache expirou inteiro',
          body: (aside, failing) =>
            `As leituras do mapa foram de uma vez ${aside ? 'à réplica de leitura' : 'ao banco'}${failing ? `. Neste minuto, ${failing} dos pedidos falham.` : ', que aguentou.'}`,
        },
        split: {
          head: 'Rede entre regiões caiu',
          refuse: 'O lado isolado recusa compras para não repetir assento.',
          both: 'Os dois lados vendem sem se falar, e alguns assentos saem em dobro.',
          quota: 'Cada região vende só a própria cota de assentos.',
        },
        lostAlone: {
          head: 'A máquina parou',
          body: 'Sem réplica para assumir, a aplicação saiu do ar por três minutos.',
        },
        lostReplicas: {
          head: 'Uma máquina parou',
          body: (others, failing) =>
            failing
              ? `As outras ${others} assumiram a carga. Neste minuto, ${failing} dos pedidos falham.`
              : `As outras ${others} absorveram a queda, e o site seguiu no ar.`,
        },
        collapseHead: 'Aqui cedeu',
      },
      ended: {
        through: ({ sold, downMinutes }) =>
          `Fim da noite: ${n(sold)} de ${n(SEATS)} ingressos vendidos${downMinutes ? `, com ${minutes(downMinutes)} fora do ar` : ', sem sair do ar'}.`,
        limping: ({ sold, downMinutes }) =>
          `Aqui cedeu. O site ainda vendeu aos trancos: ${n(sold)} de ${n(SEATS)}${downMinutes ? `, com ${minutes(downMinutes)} fora do ar` : ''}.`,
        stopped: ({ sold }) => `A venda parou aqui, com ${n(sold)} de ${n(SEATS)} ingressos vendidos.`,
      },
    },
    report: {
      shared: 'Esta noite foi montada por outra pessoa. Veja o que aconteceu ou monte a sua.',
      playOwn: 'Montar a sua noite',
      moreNumbers: 'Ver detalhes e decisões da noite',
      doorNote: 'Decisão das 19h58',
      choicesTitle: 'Arquitetura montada',
      mapTitle: 'Desenho final da arquitetura',
      mapGaveWay: 'cedeu aqui',
      untouched: 'Seguiu sem mexer',
      backTitle: 'Voltar a uma sala',
      noCauses: 'Nenhuma falha relevante apareceu durante as 20h.',
      cases: {
        saga: {
          title: 'Saga com compensação',
          line: 'Quando um serviço de terceiro cai no meio da operação e é preciso desfazer de trás para frente.',
        },
        webhook: {
          title: 'Webhook repetido e idempotência',
          line: 'Quando o mesmo aviso de pagamento chega duas vezes ou fora de ordem.',
        },
        locks: {
          title: 'Lock ordering e deadlock',
          line: 'Quando consumo e estorno disputam os mesmos registros ao mesmo tempo.',
        },
      },
    },
  },
  en: {
    door: {
      forecast: 'Tested forecast',
      arriving: 'At the door now',
      noTest: 'No time to test.',
      pickOne: 'Pick one action to open sales.',
      selected: (name) => `${name} selected. Ready to open sales.`,
      free: 'No extra cost',
      hours: (hours, over) =>
        `${hours} h of build${over > 0 ? `, ${over} h past the team: goes live unrehearsed` : ''}`,
    },
    opening: {
      title: 'Sales open',
      skip: 'Go to result',
      goOn: 'Got it, continue',
      seeReport: 'See report of the night',
      sold: 'Tickets sold',
      queue: 'In queue',
      errors: 'Errors',
      ofSeats: (total) => `of ${total}`,
      stillIntro: 'Motion paused. Below are the events of 8 pm, minute by minute.',
      startEvent: 'Sales opened with three times the expected load.',
      endEvent: 'End of the main sales window.',
      soldOutEvent: 'Sold out.',
      events: {
        off: 'The site was already serving nobody at this minute.',
        unrehearsed: {
          head: 'Unrehearsed error',
          body: (hours) =>
            `The build took ${hours} hours, and the team had ${TEAM_HOURS}. Sales stopped for ${(hours - TEAM_HOURS) * MINUTES_PER_HOUR} minutes.`,
        },
        warmupOk: {
          head: 'New machines joined',
          body: (failing) =>
            `The ten machines ordered at 7:58 pm started serving.${failing ? ` Even so, ${failing} of requests fail.` : ''}`,
        },
        warmupFail: {
          head: 'Connections refused',
          body: (errors) =>
            `All twenty machines ask for more connections than the database accepts: ${errors} of requests fail.`,
        },
        slow: {
          head: 'Provider slowed (8 s)',
          queue: (failing) =>
            `Purchases sit in “processing” while the charge waits in the queue.${failing ? ` Across the rest of the site, ${failing} of requests fail.` : ' The site stays up.'}`,
          breaker: (bought, failing) =>
            `The circuit breaker opened: ${bought ? `out of every 100 purchases, only ${bought} ${bought === 1 ? 'goes' : 'go'} through` : 'almost no purchase goes through'}. Site-wide, ${failing ?? 'almost none'} of requests fail.`,
          storm: (bought, mapLost) =>
            `Each purchase became up to 27 calls, stuck to database connections. ${stuckEn(bought, mapLost)}`,
          held: (bought, mapLost) =>
            `Waiting purchases hold the database connections. ${stuckEn(bought, mapLost)}`,
          threads: {
            storm: (errors) =>
              `Each purchase became up to 27 calls and filled the application. Not even the map answers: ${errors} errors.`,
            held: (errors) =>
              `Waiting purchases took every slot in the application. The map suffers too: ${errors} errors.`,
          },
        },
        expired: {
          head: 'Cache expired all at once',
          body: (aside, failing) =>
            `Map reads hit the ${aside ? 'read replica' : 'database'} all at once${failing ? `. At this minute, ${failing} of requests fail.` : ', and it held.'}`,
        },
        split: {
          head: 'Link between regions dropped',
          refuse: 'The isolated side refuses purchases so no seat repeats.',
          both: 'Both sides sell without talking, and some seats go out twice.',
          quota: 'Each region sells only its own share of seats.',
        },
        lostAlone: {
          head: 'The machine stopped',
          body: 'With no replica to take over, the application went down for three minutes.',
        },
        lostReplicas: {
          head: 'One machine stopped',
          body: (others, failing) =>
            failing
              ? `The other ${others} took over the load. At this minute, ${failing} of requests fail.`
              : `The other ${others} absorbed the outage, and the site stayed up.`,
        },
        collapseHead: 'It gave way here',
      },
      ended: {
        through: ({ sold, downMinutes }) =>
          `End of the night: ${c(sold)} of ${c(SEATS)} tickets sold${downMinutes ? `, with ${minutesEn(downMinutes)} of downtime` : ', without going down'}.`,
        limping: ({ sold, downMinutes }) =>
          `It gave way here. The site still limped along: ${c(sold)} of ${c(SEATS)}${downMinutes ? `, with ${minutesEn(downMinutes)} of downtime` : ''}.`,
        stopped: ({ sold }) => `Sales stopped here, with ${c(sold)} of ${c(SEATS)} tickets sold.`,
      },
    },
    report: {
      shared: 'This night was built by someone else. See what happened or build your own.',
      playOwn: 'Build your own night',
      moreNumbers: 'See details and decisions of the night',
      doorNote: 'Decision at 7:58 pm',
      choicesTitle: 'Architecture built',
      mapTitle: 'Final architecture',
      mapGaveWay: 'gave way here',
      untouched: 'Left untouched',
      backTitle: 'Go back to a room',
      noCauses: 'No major failure showed up at 8 pm.',
      cases: {
        saga: {
          title: 'Saga with compensation',
          line: 'When a third-party service fails mid-flight and steps must be undone in reverse.',
        },
        webhook: {
          title: 'Repeated webhook and idempotency',
          line: 'When the same payment notice arrives twice or out of order.',
        },
        locks: {
          title: 'Lock ordering and deadlock',
          line: 'When consumption and refund contend for the same records at once.',
        },
      },
    },
  },
};
