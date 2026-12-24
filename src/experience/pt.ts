import { BUDGET, EXPIRY, MINUTES_PER_HOUR, PAY_SLOW, REPLICAS, SEATS, STORM } from './model';
import type { Outcome, Report, WhatIf } from './model';
import { ptPlay, timesOver } from './pt-play';
import {
  changeOf,
  clock,
  count,
  money,
  percent,
  plural,
  shortOf,
  timeOf,
  told,
  type NightText,
} from './text';

const n = (value: number) => count(value, 'pt');
const at = (minute: number) => clock(minute, 'pt');
const minutes = (value: number) => (value === 1 ? '1 minuto' : `${value} minutos`);
const people = (value: number) => `${n(value)} ${plural(value, 'pessoa', 'pessoas')}`;
const upper = (phrase: string) => phrase.charAt(0).toUpperCase() + phrase.slice(1);
/** O mapa só cai junto quando depende do que ficou preso. */
const withMap = (map: number) =>
  map < 0.95 ? `${percent(1 - map)} do mapa falhou junto` : 'as compras falharam com o mapa no ar';
const ENDS: Record<Outcome, string> = { held: 'aguentado', degraded: 'degradado', fell: 'caído' };

/** O desfecho em uma frase, só com o que a noite mostrou. */
const tally = (report: Report): string => {
  const { downMinutes, sold, undue, duplicated, refunded, locked, minutes: steps } = report;
  const back = steps.at(-1)?.map ?? 0;
  const site = !downMinutes
    ? 'O site não saiu do ar.'
    : `O site ficou ${minutes(downMinutes)} fora do ar${back >= 0.5 ? ' e voltou' : ' e terminou a noite assim'}.`;
  const rest =
    undue >= 1
      ? `, com ${n(undue)} ${plural(undue, 'cobrança indevida', 'cobranças indevidas')} para resolver`
      : duplicated >= 1 && !refunded
        ? `, com ${n(duplicated)} ${plural(duplicated, 'assento', 'assentos')} de dois donos`
        : locked >= 1
          ? `, com ${n(locked)} lugares presos a quem não pagou`
          : refunded >= 1
            ? `, com ${people(refunded)} ${plural(refunded, 'estornada', 'estornadas')} e sem lugar`
            : '';
  return `${site} ${n(sold)} de ${n(SEATS)} ingressos vendidos${rest}.`;
};

const change = ({ room, pieces, before }: Pick<WhatIf, 'room' | 'pieces' | 'before'>): string => {
  const { added, removed, kept } = changeOf({ pieces, before });
  const names = (list: readonly (keyof typeof ptPlay.pieces)[]) =>
    list.map((piece) => `“${ptPlay.pieces[piece].name}”`).join(' e ');
  const time = timeOf(room, 'pt');
  if (added.length && removed.length) return `com ${names(added)} no lugar de ${names(removed)} às ${time}`;
  if (added.length) return `com ${names(added)}${kept.length ? ' também' : ''} às ${time}`;
  return `sem ${names(removed)}${kept.length ? `, só com ${names(kept)},` : ''} às ${time}`;
};

export { ptPlay };

export const pt: NightText = {
  ...ptPlay,
  opening: {
    lines: [
      `São 14h. Às 20h abrem as vendas de um show, e o sistema está com você.`,
      `Uma máquina, um banco, ${money(BUDGET, 'pt')} e duas pessoas.`,
    ],
    rules: 'Olhe o painel, escolha e teste.',
    notice: 'Números ilustrativos.',
    withSound: 'Entrar com som',
    silent: 'Entrar em silêncio',
  },
  outcomes: {
    held: { title: 'Aguentou', text: tally },
    degraded: { title: 'Degradou', text: tally },
    fell: { title: 'Caiu', text: tally },
  },
  report: {
    title: 'Relatório da noite',
    sold: 'Ingressos vendidos',
    refused: 'Tentativas recusadas com lugar sobrando',
    duplicated: 'Assentos vendidos duas vezes',
    undue: 'Cobranças indevidas',
    refunded: 'Estornados sozinhos',
    locked: 'Assentos presos em reserva',
    cost: 'Custo da noite',
    hours: 'Horas de montagem',
    down: 'Fora do ar',
    soldOut: ({ soldOutAt, fullAt, locked, sold }) => {
      if (soldOutAt !== null)
        return locked >= 1
          ? `Sem lugar livre desde as ${at(soldOutAt)}: ${n(locked)} presos em reserva`
          : `Esgotou às ${at(soldOutAt)}`;
      if (fullAt === null) return 'Não esgotou';
      return `Sem lugar livre às ${at(fullAt)}; faltaram ${n(shortOf({ sold, locked }))}, de reservas não pagas`;
    },
    longestWait: 'Maior espera pela confirmação',
    minutes: (value) => (value === 1 ? '1 minuto' : `${value} minutos`),
    gaveWay: 'Onde cedeu',
    chain: 'De onde veio',
    whatIf: {
      held: 'O que segurava a noite',
      lost: 'Uma troca que teria mudado a noite',
      none: 'O que teria mudado a noite',
    },
    noSwap: 'Nenhuma troca sozinha mudaria o desfecho.',
    noPair: 'Nem duas trocas mudariam o desfecho: o caminho muda desde o começo.',
    back: (time) => `Voltar às ${time}`,
    copy: 'Copiar o link desta noite',
    copied: 'Link copiado',
    again: 'Começar de novo',
    related: 'O mesmo problema, em um caso real',
    notice: 'Modelo ilustrativo, com números inventados para caber em poucos minutos.',
  },
  during: {
    expired: ', quando o cache expirou',
    slow: ', com o provedor lento',
  },
  causes: {
    cpu: ({ piece, minute, values: [came, fits] }, regretted) =>
      told(
        regretted,
        {
          bigger: 'Às 14h você escolheu a máquina maior',
          replicas: 'Às 14h você pôs dez réplicas',
          cdn: 'Às 14h a CDN tirou metade da carga, e ficou uma máquina só',
        }[piece as string] ?? 'Às 14h ficou a máquina de sempre',
        `às ${at(minute)} chegaram ${n(came)} pedidos por segundo à aplicação e cabiam ${n(fits)}`,
      ),
    alone: ({ minute }, regretted) =>
      told(
        regretted,
        'Às 14h tudo ficou em uma máquina só',
        `às ${at(minute)} a única máquina parou, e o site ficou três minutos sem ela`,
      ),
    connections: ({ minute, during, values: [asked, limit] }, regretted) =>
      told(
        regretted,
        `Às 15h o limite de conexões ficou em ${n(limit)}`,
        `às ${at(minute)}${during ? pt.during[during] : ''}, as dez réplicas pediram ${n(asked)} conexões e o banco aceitava ${n(limit)}`,
      ),
    scaled: ({ minute, during, values: [asked, limit] }, regretted) =>
      told(
        regretted,
        'Às 19h58 você subiu mais dez máquinas',
        `às ${at(minute)}${during ? pt.during[during] : ''}, as ${REPLICAS * 2} pediram ${n(asked)} conexões e o banco aceitava ${n(limit)}`,
      ),
    pool: ({ minute, values: [came, limit] }, regretted) =>
      told(
        regretted,
        `Às 15h a aplicação ficou com ${n(limit)} conexões`,
        `às ${at(minute)}, ${n(came)} pedidos por segundo disputavam ${n(limit)} conexões`,
      ),
    reads: ({ piece, minute, values: [reads, demand] }, regretted) =>
      told(
        regretted,
        piece
          ? 'Às 15h você cuidou das conexões, e o mapa continuou saindo do banco'
          : 'Às 15h o mapa continuou saindo do banco',
        `às ${at(minute)}, ${n(reads)} leituras por segundo pediam ao banco ${timesOver(demand)}`,
      ),
    expired: ({ minute, aside, values: [reads, fits] }, regretted) =>
      told(
        regretted,
        'Às 15h você pôs o cache',
        `às ${at(minute)} o cache expirou inteiro, ${n(reads)} leituras por segundo foram de uma vez ${aside ? 'à réplica de leitura' : 'ao banco'}${reads > fits ? `, e cabiam ${n(fits)}` : ', e as conexões não deram conta'}`,
      ),
    copy: ({ minute, values: [reads, fits] }, regretted) =>
      told(
        regretted,
        'Às 15h o mapa foi para a réplica de leitura',
        `às ${at(minute)} vieram ${n(reads)} leituras por segundo, e a réplica de leitura dá conta de ${n(fits)}`,
      ),
    contention: ({ minute, values: [active] }, regretted) =>
      told(
        regretted,
        'Às 15h você deixou o banco abrir até 500 conexões',
        `às ${at(minute)}, ${n(active)} conexões ativas disputavam os 16 núcleos do banco`,
      ),
    held: ({ minute, map, values: [, limit] }, regretted) =>
      told(
        regretted,
        'Às 16h30 a compra continuou esperando o provedor',
        `às ${at(minute)}, cada espera de ${PAY_SLOW} s prendia uma das ${n(limit)} conexões, e ${withMap(map)}`,
      ),
    storm: ({ minute, map }, regretted) =>
      told(
        regretted,
        'Às 16h30 você mandou tentar de novo',
        `às ${at(minute)}, cada compra virou até ${STORM} chamadas a um provedor que já estava lento, e ${withMap(map)}`,
      ),
    threads: ({ piece, minute, map, values: [wanted, limit] }, regretted) =>
      told(
        regretted,
        piece === 'retry'
          ? 'Às 16h30 você mandou tentar de novo'
          : 'Às 16h30 a compra continuou esperando o provedor',
        `às ${at(minute)}, a aplicação segurava ${n(limit)} pedidos ao mesmo tempo, as compras em espera pediam ${n(wanted)} lugares, e ${withMap(map)}`,
      ),
    'gave-up': ({ minute, amount }, regretted) =>
      told(
        regretted,
        'Às 16h30 a compra continuou esperando o provedor',
        `a partir das ${at(minute)}, com ${PAY_SLOW} s de espera, ${n(amount)} compradores fecharam a página antes da resposta`,
      ),
    breaker: ({ minute, amount }, regretted) =>
      told(
        regretted,
        'Às 16h30 você decidiu parar de chamar o provedor lento',
        `a partir das ${at(minute)}, ${n(amount)} tentativas de compra foram recusadas na hora`,
      ),
    flicker: ({ amount }) =>
      `De cada 100 cobranças, 3 falham à toa, e ${n(amount)} se perderam assim. Uma única nova tentativa, com limite, recupera a maioria.`,
    provider: ({ minute, values: [came, fits] }, regretted) =>
      told(
        regretted,
        'Às 19h58 a multidão entrou inteira',
        `às ${at(minute)} chegaram ${n(came)} compras por segundo e o provedor cobra ${n(fits)}`,
      ),
    isolated: ({ minute, amount }, regretted) =>
      told(
        regretted,
        'Às 19h você decidiu recusar no lado isolado',
        `às ${at(minute)} a linha caiu de novo, e ${n(amount)} tentativas ouviram não com lugar sobrando`,
      ),
    unrehearsed: ({ room, piece, minute, values: [hours, team] }, regretted) =>
      told(
        regretted,
        `Às ${timeOf(room, 'pt')} a montagem passou das ${team} horas da equipe${piece ? `, com “${pt.pieces[piece].name}”` : ''}`,
        `às ${at(minute)}, com ${hours} horas de montagem para ${team} de equipe, um erro que ninguém ensaiou parou a venda por ${(hours - team) * MINUTES_PER_HOUR} minutos`,
      ),
    processing: ({ values: [wait], amount }, regretted) =>
      told(
        regretted,
        'Às 16h30 a cobrança foi para a fila',
        `até ${n(amount)} compras ficaram em “processando” ao mesmo tempo${wait > 0 ? `, algumas por ${minutes(wait)}` : ''}`,
      ),
    throttled: ({ minute, values: [missing, dropped] }, regretted) =>
      told(
        regretted,
        'Às 19h58 você pôs a sala de espera',
        missing >= 200
          ? `às ${at(minute)}, com gente ainda na sala de espera, faltava vender ${n(missing)} lugares`
          : `${n(dropped)} compradores desistiram na sala de espera`,
      ),
    twice: ({ piece, amount }, regretted) =>
      told(
        regretted,
        piece
          ? 'Às 18h você cuidou do atraso, e a cobrança repetida ficou sem trava'
          : 'Às 18h a cobrança repetida ficou sem trava',
        `${n(amount)} ${plural(amount, 'pessoa foi cobrada', 'pessoas foram cobradas')} duas vezes`,
      ),
    late: ({ piece, amount, values: [wait, impatient] }, regretted) =>
      told(
        regretted,
        piece
          ? 'Às 18h a chave resolveu a repetição, não o atraso'
          : 'Às 18h ninguém cuidou de quem paga atrasado',
        wait > EXPIRY
          ? `a fila chegou a ${minutes(wait)}, a reserva venceu em ${EXPIRY}, e o worker cobrou ${people(amount)} sem conferir: ficaram sem ingresso`
          : `${people(amount)} ${impatient ? plural(amount, 'pagou com a reserva vencida ou a página já fechada, e ficou', 'pagaram com a reserva vencida ou a página já fechada, e ficaram') : plural(amount, 'pagou com a reserva já vencida, e ficou', 'pagaram com a reserva já vencida, e ficaram')} sem ingresso`,
      ),
    refunded: ({ amount }, regretted) =>
      told(
        regretted,
        'Às 18h você pôs o estorno automático',
        `o estorno devolveu o dinheiro de ${people(amount)}, que ${plural(amount, 'ficou', 'ficaram')} sem lugar`,
      ),
    abandoned: ({ amount, values: [refused] }, regretted) =>
      told(
        regretted,
        'Às 18h a reserva ficou sem prazo',
        `${n(amount)} assentos terminaram a noite presos a quem nunca pagou${refused >= 100 ? `, e ${n(refused)} compradores ouviram que não havia lugar` : ''}`,
      ),
    overlap: ({ minute, amount }, regretted) =>
      told(
        regretted,
        'Às 19h você deixou os dois lados venderem',
        `às ${at(minute)} a linha caiu de novo, e ${n(amount)} ${plural(amount, 'assento ganhou', 'assentos ganharam')} dois donos`,
      ),
    quota: ({ amount, values: [left] }, regretted) =>
      told(
        regretted,
        'Às 19h você dividiu os assentos entre as regiões',
        left >= 100
          ? `uma região esgotou a parte dela, ${n(amount)} tentativas ouviram não, e na outra sobraram ${n(left)} lugares`
          : `uma região esgotou a parte dela antes, e ${n(amount)} tentativas ouviram não enquanto ainda havia lugar na outra`,
      ),
  },
  whatIf: ({ room, pieces, before, outcome }) =>
    `${upper(change({ room, pieces, before }))}, teria ${ENDS[outcome]}.`,
  pair: ({ swaps: [one, two], outcome }) =>
    `${upper(change(one))}, e ${change(two)}, teria ${ENDS[outcome]}.`,
};
