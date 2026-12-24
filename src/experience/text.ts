import type { Lang } from '../lib/lang';
import type { NodeId, SlotId } from './board';
import {
  SEATS,
  expiryOf,
  panelOf,
  piecesOf,
  variantOf,
  type Cause,
  type CauseId,
  type Choices,
  type During,
  type Ledger,
  type Outcome,
  type Pair,
  type Panel,
  type PieceId,
  type Report,
  type Refusal,
  type RoomId,
  type Strain,
  type Variant,
  type WhatIf,
} from './model';

/** Arredonda para ler: o modelo é ilustrativo, e 2.891 diria uma precisão que ele não tem. */
const rounded = (value: number): number => {
  const step = value >= 10_000 ? 100 : value >= 100 ? 10 : 1;
  return Math.round(value / step) * step;
};
const locale: Record<Lang, string> = { pt: 'pt-BR', en: 'en-US' };

export const count = (value: number, lang: Lang): string => rounded(value).toLocaleString(locale[lang]);
/** Lugares que faltaram vender, contados sobre os números que a pessoa lê: vendidos e faltantes somam o total. */
export const shortOf = ({ sold, locked }: Pick<Report, 'sold' | 'locked'>): number =>
  Math.max(0, SEATS - rounded(sold) - rounded(locked));
export const percent = (share: number): string => `${Math.round(share * 100)}%`;
export const seconds = (value: number, lang: Lang): string =>
  `${value.toLocaleString(locale[lang], { maximumFractionDigits: value < 0.1 ? 2 : value < 10 ? 1 : 0 })} s`;
/** Concorda com o número que a pessoa lê, já arredondado. */
export const plural = (value: number, one: string, many: string): string =>
  rounded(value) === 1 ? one : many;
/** O fato sozinho, ou a escolha que levou a ele. */
export const told = (regretted: boolean | undefined, choice: string, fact: string): string =>
  regretted ? `${choice}; ${fact}.` : `${fact.charAt(0).toUpperCase()}${fact.slice(1)}.`;
/** Uma troca em uma sala: o que entra, o que sai e o que fica. */
export const changeOf = ({ pieces, before }: Pick<WhatIf, 'pieces' | 'before'>) => ({
  added: pieces.filter((piece) => !before.includes(piece)),
  removed: before.filter((piece) => !pieces.includes(piece)),
  kept: before.filter((piece) => pieces.includes(piece)),
});
export const money = (thousands: number, lang: Lang): string =>
  lang === 'pt' ? `R$ ${thousands} mil` : `R$${thousands}k`;

const times: Record<RoomId, Record<Lang, string>> = {
  machine: { pt: '14h', en: '2 pm' },
  database: { pt: '15h', en: '3 pm' },
  payment: { pt: '16h30', en: '4:30 pm' },
  charge: { pt: '18h', en: '6 pm' },
  network: { pt: '19h', en: '7 pm' },
  door: { pt: '19h58', en: '7:58 pm' },
};
export const timeOf = (room: RoomId, lang: Lang): string => times[room][lang];

/** Um minuto da venda como hora do relógio. */
export function clock(minute: number, lang: Lang): string {
  const digits = String(minute).padStart(2, '0');
  if (lang === 'pt') return minute ? `20h${digits}` : '20h';
  return minute ? `8:${digits} pm` : '8 pm';
}

export interface PieceText {
  name: string;
  promise: string;
  gain: string | ((context: Context) => string);
  cost: (context: Context) => string;
  /** Só aparece depois do teste. */
  concept: string;
  best: string;
}

interface Context {
  has: (piece: PieceId) => boolean;
  /** Leituras do mapa por segundo que voltam de uma vez quando o cache expira, e a parte que falha. */
  expired: { reads: string; errors: string | null };
}

export interface RoomText {
  title: string;
  situation: Partial<Record<Variant, string>>;
  message: string;
  /** O sintoma que engana, com os números do painel. */
  misleading: Partial<Record<Variant, (panel: Panel) => string>>;
  /** Seguir sem mexer. Vazio nas salas em que é preciso escolher. */
  nothing: { name: string; best: string } | null;
}

/** O que a interface diz enquanto a pessoa monta e testa. */
export interface Ui {
  look: string;
  /** Antes de escolher uma peça, com ela na mão e depois de cada gesto. */
  hint: string;
  held: (piece: string, places: number) => string;
  placed: (piece: string, money: string, hours: string) => string;
  swapped: (piece: string, other: string) => string;
  removed: (piece: string) => string;
  missed: (piece: string) => string;
  /** A ligação puxada não existe, ou ainda falta uma. */
  unwired: string;
  take: string;
  price: (cost: number, hours: number) => string;
  hours: (value: number) => string;
  at: (node: string) => string;
  amid: (from: string, to: string) => string;
  copies: (count: number, name: string) => string;
  perSecond: (value: string) => string;
  queued: (value: string) => string;
  cpu: (share: string) => string;
  connections: (used: string, limit: string) => string;
  /** Pedidos em andamento na aplicação e quantos cabem. */
  threads: (used: string, limit: string) => string;
  testing: (perSecond: string) => string;
  lost: {
    warnOne: string;
    warnMany: string;
    head: string;
    tag: string;
    downAll: (queue: string, errors: string) => string;
    downDynamic: (queue: string, errors: string) => string;
    absorbed: (others: number, cpu: string) => string;
    back: string;
    /** Por que parou, e por que isso derrubou ou não o site. */
    whyOne: string;
    whyMany: string;
  };
  expired: string;
  skip: string;
  /** No evento explicado, o teste espera por este botão. */
  goOn: string;
  was: (value: string) => string;
  sound: { on: string; off: string };
}

export interface NightText {
  lang: Lang;
  opening: { lines: string[]; rules: string; notice: string; withSound: string; silent: string };
  sender: string;
  ui: Ui;
  labels: {
    load: string;
    queue: string;
    cpu: string;
    database: string;
    connections: string;
    mean: string;
    p99: string;
    errors: string;
    perSecond: string;
    waiting: string;
    of: (used: string, limit: string) => string;
    ledger: Record<keyof Ledger, string>;
    money: string;
    hours: string;
    over: (hours: number) => string;
    pieces: string;
    before: string;
    after: string;
    gain: string;
    cost: string;
    best: string;
    name: string;
    test: string;
    redo: string;
    next: string;
    open: string;
  };
  rooms: Record<RoomId, RoomText>;
  pieces: Record<PieceId, PieceText>;
  nodes: Record<NodeId, string>;
  refusals: Record<Refusal, string>;
  /** Encaixa, mas não ajuda aqui. */
  idle: Partial<Record<SlotId, Partial<Record<PieceId, string>>>>;
  idleWires: Partial<Record<PieceId, string>>;
  wire: Partial<Record<PieceId, string>>;
  /** `expiredLater`: aguentou a carga e falhou só quando o cache expirou. */
  results: Record<Strain | 'fine' | 'spared' | 'expiredLater', (panel: Panel) => string>;
  /** Às 16h30: o que o painel não chama de erro. */
  purchases: (share: number, queued: boolean) => string;
  /** O teste das 14h desliga uma máquina de propósito. */
  outage: { one: string; oneFine: (panel: Panel) => string; many: string };
  ledger: (ledger: Ledger, room: 'charge' | 'network') => string;
  /** Veredito principal quando a sala mede dinheiro (18h) ou assentos (19h). */
  ledgerVerdict: (ledger: Ledger, room: 'charge' | 'network') => string;
  /** O texto do desfecho sai dos números da noite. */
  outcomes: Record<Outcome, { title: string; text: (report: Report) => string }>;
  report: {
    title: string;
    sold: string;
    refused: string;
    duplicated: string;
    undue: string;
    refunded: string;
    locked: string;
    cost: string;
    hours: string;
    down: string;
    /** Embaixo do total vendido: esgotou, ficou sem lugar livre por um tempo ou sobrou. */
    soldOut: (report: Report) => string;
    longestWait: string;
    minutes: (value: number) => string;
    gaveWay: string;
    chain: string;
    whatIf: Record<'held' | 'lost' | 'none', string>;
    noSwap: string;
    noPair: string;
    back: (time: string) => string;
    copy: string;
    copied: string;
    again: string;
    related: string;
    notice: string;
  };
  during: Record<During, string>;
  /** `regretted`: outra escolha naquela sala teria sido melhor. Sem isso, a frase conta o fato e não cobra ninguém. */
  causes: Record<CauseId, (cause: Cause, regretted?: boolean) => string>;
  whatIf: (option: WhatIf) => string;
  pair: (pair: Pair) => string;
}

/** Casos reais do site que tratam do mesmo problema. */
export const related: Partial<Record<PieceId, string>> = {
  saga: 'saga',
  key: 'webhook',
  breaker: 'overflow',
};

export interface PieceNote {
  piece: PieceId;
  name: string;
  gain: string;
  cost: string;
  concept: string;
  best: string;
}

/** Só o que o navegador precisa enquanto a pessoa joga as salas: o relatório não pesa na carga inicial. */
export type PlayText = Omit<
  NightText,
  'opening' | 'outcomes' | 'report' | 'during' | 'causes' | 'whatIf' | 'pair'
>;

/** O que a sala diz antes da primeira escolha. */
export function describe(room: RoomId, choices: Choices, words: PlayText) {
  const variant = variantOf(room, choices);
  const { situation, misleading, title, message } = words.rooms[room];
  return {
    title,
    message,
    situation: situation[variant] ?? '',
    misleading: misleading[variant]?.(panelOf(room, choices, 'before')) ?? '',
  };
}

/**
 * O que se lê depois do teste: o resultado, e o que cada peça posta deu e custou. Às 19h58 não há tempo de
 * testar: ali só as notas interessam, e só depois das 20h.
 */
export function explain(room: RoomId, choices: Choices, words: PlayText) {
  const panel = panelOf(room, choices, 'after');
  const pieces = new Set(piecesOf(choices));
  const expiry = expiryOf(choices);
  const context: Context = {
    has: (piece) => pieces.has(piece),
    expired: {
      reads: count(expiry?.reads ?? 0, words.lang),
      errors: expiry?.strain ? percent(expiry.vitals.errors) : null,
    },
  };
  const fine = panel.buying < 0.9 ? 'spared' : 'fine';
  const hasLedger = Boolean(panel.ledger && (room === 'charge' || room === 'network'));
  const results =
    hasLedger && panel.ledger && (room === 'charge' || room === 'network')
      ? [words.ledgerVerdict(panel.ledger, room)]
      : room === 'machine' && !pieces.has('replicas') && !panel.strain
        ? [words.outage.oneFine(panel)]
        : // O trecho do cache expirado também é teste: se só ele falhou, o veredito é esse.
          room === 'database' && !panel.strain && expiry?.strain && percent(expiry.vitals.errors) !== '0%'
          ? [words.results.expiredLater(expiry)]
          : [words.results[panel.strain ?? fine](panel)];
  if (hasLedger && panel.strain) results.push(words.results[panel.strain](panel));
  if (room === 'machine' && (pieces.has('replicas') || panel.strain))
    results.push(pieces.has('replicas') ? words.outage.many : words.outage.one);
  if (room === 'payment') results.push(words.purchases(panel.buying, pieces.has('queue')));
  if (panel.ledger && (room === 'charge' || room === 'network'))
    results.push(words.ledger(panel.ledger, room));
  const notes: PieceNote[] = (choices[room] ?? []).map((piece) => {
    const { name, gain, cost, concept, best } = words.pieces[piece];
    return {
      piece,
      name,
      gain: typeof gain === 'function' ? gain(context) : gain,
      cost: cost(context),
      concept,
      best,
    };
  });
  return { results, notes };
}

/** Nome de peça no meio da frase: só a maiúscula de começo cai; siglas e marcas ficam. */
export const midSentence = (name: string): string =>
  /^(CDN|Redis)\b/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
