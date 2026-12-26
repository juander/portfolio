import { find, fitCanvas, onResize } from '../lib/dom';
import { ease } from '../lib/ease';
import { motionAllowed, onMotionChange } from '../lib/motion';
import type { Lang } from '../lib/lang';
import {
  drawingOf,
  fitOf,
  places,
  slots,
  wiringOf,
  type Drawing,
  type DrawnNode,
  type NodeId,
  type SlotId,
  type Wire,
  type Wiring,
} from './board';
import { Lifted, draggable, type Grip } from './drag';
import {
  BUDGET,
  TEAM_HOURS,
  costOf,
  hoursOf,
  panelOf,
  place,
  prices,
  remove,
  rewind,
  roomOf,
  waysOf,
  type Choices,
  type Panel,
  type PieceId,
  type RoomId,
  type Vitals,
} from './model';
import { between, stagesOf, waits, type OutagePhase, type Stage, type Step } from './play';
import {
  LINK_DASHES,
  LANES,
  PITCH,
  GAP,
  ROOM_VANISH,
  SETTLED,
  Stream,
  applyTagLayout,
  arrivalOf,
  boxOf,
  drawBrokenLink,
  drawTagLeaders,
  figureOf,
  isTagAbove,
  placePortCenters,
  routesOf,
  rowsOf,
  shortNodeName,
  slotSpot,
  spotOf,
  standOf,
  viewOf,
  yielding,
  type Box,
  type Rect,
  type TagLeader,
  type View,
} from './scene';
import type { Sound } from './sound';
import { moodOf, stageCue, verdictCue, type Mood } from './score';
import {
  count,
  describe,
  explain,
  midSentence,
  money,
  percent,
  seconds,
  timeOf,
  type PlayText,
} from './text';

/** Textos curtos de interface da sala, nos dois idiomas, sem alterar o contrato de `text.ts`. */
const roomCopy: Record<
  Lang,
  {
    awaiting: string;
    offline: string;
    needPiece: string;
    nothingPlaced: string;
    downVerdict: string;
    portPicked: (name: string) => string;
    wireDone: (from: string, to: string, left: number) => string;
    wireAlready: string;
    asked: (asked: string, limit: string) => string;
    overHours: (over: number) => string;
    needMoney: (left: string) => string;
    copyReads: string;
    copyLimit: string;
    poolerUse: (used: string, pool: string) => string;
    dbEvents: {
      expireWarn: string;
      expireHead: string;
      expireTag: string;
      expireBodyErr: (reads: string, errors: string, aside: boolean) => string;
      expireBodyOk: (reads: string, cpu: string, aside: boolean) => string;
      /** O limite que cedeu, no nó e no título: máquina, processador do banco, réplica de leitura ou conexões. */
      strain: Record<'cpu' | 'reads' | 'copy' | 'slots', { tag: string; head: string }>;
    };
    payMetrics: {
      slow: string;
      fast: string;
      breakerOpen: (pct: string) => string;
      queueHold: string;
      workerPace: string;
    };
    payEvents: {
      cascadeTag: string;
      cascadeHead: string;
      /** A compra trava e o mapa, que não passa pelo banco principal, segue. */
      apartHead: string;
      calmHead: string;
      threadsTag: string;
      threadsHead: string;
      stormTag: string;
      stormHead: string;
      breakerTag: string;
      breakerHead: string;
      queueTag: string;
      queueHead: string;
      queueBody: string;
    };
    chargeUi: {
      twiceFail: string;
      twiceFixed: string;
      lateFail: string;
      lateRefund: string;
      lateLocked: string;
      auditHead: string;
      auditCleanHead: string;
      tagTwice: string;
      tagKey: string;
      tagSaga: string;
      tagLocked: string;
    };
    netUi: {
      refuseMetric: string;
      bothApp: string;
      bothSeats: string;
      quotaApp: string;
      quotaSeats: string;
      refuseHead: string;
      bothHead: string;
      quotaHead: string;
      refuseTag: string;
      bothTag: string;
      quotaTag: string;
    };
    slots: Record<SlotId, string>;
    origin: {
      dbReplicas: string;
      dbBiggerCdn: string;
      dbBigger: string;
      dbCdn: string;
      dbNone: string;
      payContext: (from: string, cap: string) => string;
      chargeQueue: string;
      chargeBreaker: string;
      chargeRetry: string;
      chargeDirect: string;
      netSaga: string;
      netKey: string;
      netPlain: string;
    };
  }
> = {
  pt: {
    awaiting: 'aguardando teste',
    offline: 'fora do ar',
    needPiece: 'Escolha uma opção antes de seguir.',
    nothingPlaced: 'Nada foi posto no desenho.',
    downVerdict: 'Aguentou a carga, mas quando o teste desligou a máquina, o site saiu do ar.',
    portPicked: (name) => `${name} selecionado. Escolha o destino para ligar.`,
    wireDone: (from, to, left) =>
      left === 1
        ? `Ligado: ${from} a ${to}. Falta 1 ligação.`
        : `Ligado: ${from} a ${to}. Faltam ${left} ligações.`,
    wireAlready: 'Essa ligação já está feita.',
    asked: (asked, limit) => `${asked} pedidas, limite ${limit}`,
    overHours: (over) => `Passa ${over} h das 12 h (sem ensaio)`,
    needMoney: (left) => `Não cabe no orçamento (sobram ${left})`,
    copyReads: 'leituras do mapa',
    copyLimit: 'réplica no teto',
    poolerUse: (used, pool) => `${used} de ${pool} na fila`,
    dbEvents: {
      expireWarn: 'O cache vai expirar inteiro, de uma vez.',
      expireHead: 'Cache expirou de uma vez',
      expireTag: 'expirou',
      expireBodyErr: (reads, errors, aside) =>
        `${reads} leituras/s foram ${aside ? 'à réplica de leitura' : 'ao banco'}: ${errors} com erro.`,
      expireBodyOk: (reads, cpu, aside) =>
        aside
          ? `${reads} leituras/s foram de uma vez à réplica de leitura, que aguentou.`
          : `${reads} leituras/s foram de uma vez ao banco, que chegou a ${cpu}.`,
      strain: {
        cpu: { tag: 'no teto', head: 'Máquina no teto' },
        reads: { tag: 'processador cheio', head: 'Banco sem processador livre' },
        copy: { tag: 'réplica no teto', head: 'Réplica de leitura no teto' },
        slots: { tag: 'sem vagas', head: 'Sem conexão livre com o banco' },
      },
    },
    payMetrics: {
      slow: 'lento (8 s)',
      fast: '0,3 s',
      breakerOpen: (pct) => `aberto, ${pct} passam`,
      queueHold: 'acumulando compras',
      workerPace: 'ritmo próprio (8 s)',
    },
    payEvents: {
      cascadeTag: 'cascata (8 s)',
      cascadeHead: 'Travamento subiu até o mapa',
      apartHead: 'A compra trava, o mapa segue',
      calmHead: 'Cada compra leva 8 s',
      threadsTag: 'sem lugar',
      threadsHead: 'A aplicação ficou sem lugar',
      stormTag: '27× chamadas',
      stormHead: 'Tentativas multiplicaram a fila',
      breakerTag: 'aberto',
      breakerHead: 'Circuit breaker abriu e cortou',
      queueTag: 'na fila',
      queueHead: 'Fila absorve, worker tira devagar',
      queueBody: 'O mapa segue livre enquanto a fila segura as compras.',
    },
    chargeUi: {
      twiceFail: 'Cobrada 2×',
      twiceFixed: '2ª cobrança barrada',
      lateFail: 'Pagou, reserva venceu',
      lateRefund: 'Estornada sozinha',
      lateLocked: 'Assento preso (sem prazo)',
      auditHead: 'Nos 20 minutos de teste',
      auditCleanHead: 'Cobranças sob controle',
      tagTwice: 'cobrado 2×',
      tagKey: 'chave barra 2ª',
      tagSaga: 'estorno ativo',
      tagLocked: 'assentos presos',
    },
    netUi: {
      refuseMetric: 'sem linha, recusa',
      bothApp: 'vendendo isolada',
      bothSeats: 'mapa local, 2 donos',
      quotaApp: 'vendendo na cota',
      quotaSeats: 'cota 40%, sem duplicar',
      refuseHead: 'Linha partida: lado isolado recusa',
      bothHead: 'Linha partida: os dois lados vendem',
      quotaHead: 'Linha partida: cada lado na sua cota',
      refuseTag: 'recusa',
      bothTag: '2 donos',
      quotaTag: 'cota 60/40',
    },
    slots: {
      front: 'Na entrada',
      app: 'Na aplicação',
      read: 'Na leitura',
      door: 'No banco',
      side: 'Ao lado',
      call: 'Na chamada',
      behind: 'Atrás',
      charge: 'Na cobrança',
      undo: 'No estorno',
      seat: 'Na reserva',
      link: 'Na ligação',
      gate: 'Na entrada',
    },
    origin: {
      dbReplicas: 'Das 14h: 10 réplicas × 20 = 200 conexões (o banco aceita 150).',
      dbBiggerCdn: 'Das 14h: máquina maior e CDN herdadas.',
      dbBigger: 'Das 14h: máquina maior (1 máquina, até 20 conexões).',
      dbCdn: 'Das 14h: CDN na entrada; ainda é uma máquina só.',
      dbNone: 'Das 14h: nenhuma mudança; a máquina única segue no limite.',
      payContext: (from, cap) => `Das 14h–15h: ${from} (${cap} conexões disponíveis).`,
      chargeQueue: 'Das 16h30: a fila entrega ao menos uma vez e pode atrasar a cobrança.',
      chargeBreaker: 'Das 16h30: o circuit breaker cortou em 2 s, depois que a cobrança passou.',
      chargeRetry: 'Das 16h30: tentar de novo disparou uma segunda cobrança.',
      chargeDirect: 'Das 16h30: na chamada direta, o cliente clicou de novo esperando resposta.',
      netSaga: 'Das 18h: estorno automático ativo nas duas regiões.',
      netKey: 'Das 18h: chave de idempotência ativa (não evita assento duplicado entre regiões).',
      netPlain: 'Das 18h: sem estorno automático se um assento sair em dobro.',
    },
  },
  en: {
    awaiting: 'awaiting test',
    offline: 'offline',
    needPiece: 'Pick an option before moving on.',
    nothingPlaced: 'Nothing was placed on the drawing.',
    downVerdict: 'Held the load, but when the test shut the machine down, the site went dark.',
    portPicked: (name) => `${name} selected. Pick the destination to connect.`,
    wireDone: (from, to, left) =>
      left === 1
        ? `Connected: ${from} to ${to}. 1 connection left.`
        : `Connected: ${from} to ${to}. ${left} connections left.`,
    wireAlready: 'That connection is already in place.',
    asked: (asked, limit) => `${asked} asked, limit ${limit}`,
    overHours: (over) => `${over} h over 12 h (unrehearsed)`,
    needMoney: (left) => `Over budget (${left} left)`,
    copyReads: 'map reads',
    copyLimit: 'replica at limit',
    poolerUse: (used, pool) => `${used} of ${pool} pooled`,
    dbEvents: {
      expireWarn: 'The whole cache is about to expire at once.',
      expireHead: 'Cache expired at once',
      expireTag: 'expired',
      expireBodyErr: (reads, errors, aside) =>
        `${reads} reads/s hit the ${aside ? 'read replica' : 'database'}: ${errors} errors.`,
      expireBodyOk: (reads, cpu, aside) =>
        aside
          ? `${reads} reads/s hit the read replica at once, and it held.`
          : `${reads} reads/s hit the database at once, now at ${cpu}.`,
      strain: {
        cpu: { tag: 'at its limit', head: 'Machine at its limit' },
        reads: { tag: 'CPU full', head: 'Database out of CPU' },
        copy: { tag: 'replica at limit', head: 'Read replica at its limit' },
        slots: { tag: 'no slots', head: 'No free database connection' },
      },
    },
    payMetrics: {
      slow: 'slow (8 s)',
      fast: '0.3 s',
      breakerOpen: (pct) => `open, ${pct} pass`,
      queueHold: 'buffering checkouts',
      workerPace: 'own pace (8 s)',
    },
    payEvents: {
      cascadeTag: 'cascade (8 s)',
      cascadeHead: 'Stall climbed up to the map',
      apartHead: 'Purchases stall, the map goes on',
      calmHead: 'Each purchase takes 8 s',
      threadsTag: 'no slots',
      threadsHead: 'The application ran out of slots',
      stormTag: '27× calls',
      stormHead: 'Retries multiplied the queue',
      breakerTag: 'open',
      breakerHead: 'Circuit breaker opened and cut',
      queueTag: 'queued',
      queueHead: 'Queue buffers, worker drains slowly',
      queueBody: 'The map stays free while the queue holds checkouts.',
    },
    chargeUi: {
      twiceFail: 'Charged 2×',
      twiceFixed: '2nd charge blocked',
      lateFail: 'Paid, hold expired',
      lateRefund: 'Refunded automatically',
      lateLocked: 'Seat locked (no expiry)',
      auditHead: 'In the 20-minute test',
      auditCleanHead: 'Charges under control',
      tagTwice: 'charged 2×',
      tagKey: 'key blocks 2nd',
      tagSaga: 'refund active',
      tagLocked: 'seats locked',
    },
    netUi: {
      refuseMetric: 'no link, refuses',
      bothApp: 'selling isolated',
      bothSeats: 'local map, double-sold',
      quotaApp: 'selling on quota',
      quotaSeats: '40% quota, no overlap',
      refuseHead: 'Link cut: isolated side refuses',
      bothHead: 'Link cut: both sides keep selling',
      quotaHead: 'Link cut: each side sells its quota',
      refuseTag: 'refuses',
      bothTag: 'double-sold',
      quotaTag: '60/40 quota',
    },
    slots: {
      front: 'At the front',
      app: 'On the app',
      read: 'On reads',
      door: 'At the DB',
      side: 'Beside DB',
      call: 'On calls',
      behind: 'Behind',
      charge: 'On charge',
      undo: 'On refund',
      seat: 'On holds',
      link: 'On the link',
      gate: 'At the gate',
    },
    origin: {
      dbReplicas: 'From 2 pm: 10 replicas × 20 = 200 connections (DB allows 150).',
      dbBiggerCdn: 'From 2 pm: bigger machine and CDN carried over.',
      dbBigger: 'From 2 pm: bigger machine (1 machine, up to 20 connections).',
      dbCdn: 'From 2 pm: CDN at the front; still a single machine.',
      dbNone: 'From 2 pm: no changes; the single machine is still at its limit.',
      payContext: (from, cap) => `From 2–3 pm: ${from} (${cap} connections available).`,
      chargeQueue: 'From 4:30 pm: the queue delivers at least once and can delay charges.',
      chargeBreaker: 'From 4:30 pm: the circuit breaker cut at 2 s, after the charge went through.',
      chargeRetry: 'From 4:30 pm: retrying fired a second charge.',
      chargeDirect: 'From 4:30 pm: on direct calls, the customer clicked again while waiting.',
      netSaga: 'From 6 pm: automatic refund is active in both regions.',
      netKey: 'From 6 pm: idempotency key active (does not stop double-selling across regions).',
      netPlain: 'From 6 pm: no automatic refund if a seat is sold twice.',
    },
  },
};

/** O que a sala pede a quem a hospeda. */
export interface Host {
  words: PlayText;
  sound: () => Sound | null;
  mood: (mood: Mood) => void;
  /** As escolhas ou o passo mudaram. */
  changed: (choices: Choices, step: Step) => void;
  next: () => void;
}

interface Placed {
  item: HTMLElement;
  faces: HTMLElement;
  tag: HTMLElement;
  name: HTMLElement;
  metric: HTMLElement;
  node: DrawnNode;
  /** Centro e tamanho desenhados agora, e os de destino. */
  now: { x: number; y: number; width: number; height: number };
  to: Box & { x: number; y: number; scale: number };
}

/** O que está na mão: uma peça à procura de lugar, ou uma peça à espera das ligações. */
interface Pending {
  piece: PieceId;
  next: Choices;
  wiring: Wiring;
  left: Wire[];
  from: NodeId | null;
}

/** Distância em que um encaixe percebe a peça, em pixels. */
const REACH = 84;
/** Quanto a peça que não ajuda fica no lugar antes de voltar, em milissegundos. */
const IDLE = 1500;
const RAMP = 0.9;
const TAU = 0.1;
/** Leituras por segundo do painel: anda aos passos, como um monitor. */
const REFRESH = 0.12;
const SURGE = 1.35;
const EXTRUDE = 0.12;

const tones = { line: '#595959', mark: '#fff' };
const isOutage = (event: Stage['event']): event is OutagePhase =>
  event === 'warn' || event === 'drop' || event === 'lost' || event === 'recover';

export class Room {
  readonly vanish = ROOM_VANISH;
  private id: RoomId = 'machine';
  private step: Step = 'look';
  private choices: Choices = {};
  private held: PieceId | null = null;
  private pending: Pending | null = null;
  private panel: Panel = panelOf('machine', {}, 'before');
  private beforeVitals: Vitals = this.panel.vitals;
  private beforeLedger: Panel['ledger'] = null;
  private drawing: Drawing = drawingOf({}, 'machine');

  private readonly board: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly list: HTMLElement;
  private readonly lostTag: HTMLElement;
  private readonly callout: HTMLElement;
  private readonly openings: HTMLElement;
  private readonly tray: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly liveRegion: HTMLElement;
  private context: CanvasRenderingContext2D | null = null;
  private size = { width: 0, height: 0 };
  private view: View = viewOf({ width: 1, height: 1 }, [0, 1]);
  private readonly nodes = new Map<NodeId, Placed>();
  private tagLeaders: TagLeader[] = [];
  private streams: Stream[] = [];
  private rubber: { from: NodeId; x: number; y: number } | null = null;
  private idling = 0;
  private outage: OutagePhase | null = null;
  private spotlight: {
    kind: string;
    focus: NodeId[];
    target: NodeId;
    tag?: string;
    head: string;
    body?: string;
    severe?: boolean;
  } | null = null;
  private bypassCache = false;
  private deflect = 0;
  private gripping = false;
  private trayAbort: AbortController | null = null;
  private openingsAbort: AbortController | null = null;
  private notesAbort: AbortController | null = null;

  /** O teste em curso: os trechos, o painel de onde cada um parte e o tempo já passado. */
  private test: {
    stages: Stage[];
    from: Panel;
    at: number;
    elapsed: number;
    shown: number;
    settled: boolean;
    /** A pessoa disse que leu o evento deste trecho. */
    read: boolean;
  } | null = null;

  constructor(
    readonly element: HTMLElement,
    private readonly host: Host,
    private readonly signal: AbortSignal,
  ) {
    this.board = this.find('.board');
    this.canvas = this.find('.board canvas');
    this.list = this.find('.nodes');
    this.lostTag = this.find('[data-lost-tag]');
    this.callout = this.find('[data-callout]');
    this.openings = this.find('.openings');
    this.tray = this.find('.tray');
    this.hint = this.find('[data-hint]');
    this.liveRegion = this.find('[data-live-region]');
    const on = (selector: string, act: () => void) =>
      this.find(selector).addEventListener('click', act, { signal });
    on('[data-build]', () => this.go('build'));
    on('[data-test]', () => this.run());
    on('[data-skip]', () => this.goOn());
    on('[data-redo]', () => this.go('build'));
    on('[data-next]', () => host.next());
    element.addEventListener('keydown', (event) => this.keys(event), { signal });
    signal.addEventListener('abort', () => {
      this.trayAbort?.abort();
      this.openingsAbort?.abort();
      this.notesAbort?.abort();
    });
    onResize(this.board, () => this.measure(), signal);
    onMotionChange(() => {
      if (motionAllowed()) {
        if (this.step === 'result') this.clearOutage();
        return;
      }
      if (this.waiting) this.show(this.waiting.panel, false);
      else if (this.test) this.finish();
      else if (this.step === 'result' && this.id === 'machine') this.markResultOutage();
      this.settle();
    }, signal);
  }

  private get copy() {
    return roomCopy[this.host.words.lang];
  }

  private childSignal(previous: AbortController | null): AbortController {
    previous?.abort();
    const next = new AbortController();
    this.signal.addEventListener('abort', () => next.abort(), { once: true, signal: next.signal });
    return next;
  }

  /** Prepara a sala com o que já foi decidido. */
  open(id: RoomId, choices: Choices, step: Step): void {
    const { words } = this.host;
    this.id = id;
    this.choices = rewind(choices, id);
    this.held = this.pending = this.test = null;
    this.gripping = false;
    this.clearOutage();
    this.clearSpotlight();
    const beforePanel = panelOf(id, this.choices, 'before');
    this.beforeVitals = beforePanel.vitals;
    this.beforeLedger = beforePanel.ledger;
    const { title, situation, message, misleading } = describe(id, choices, words);
    this.write('[data-hour]', timeOf(id, words.lang));
    this.write('[data-name]', title);
    const origin = this.originOf(id, this.choices);
    const originEl = this.find('[data-origin]');
    originEl.textContent = origin ?? '';
    originEl.hidden = !origin;
    this.write('[data-situation]', situation);
    this.write('[data-message]', message);
    this.write('[data-misleading]', misleading);
    this.write('[data-test]', id === 'door' ? words.labels.open : words.labels.test);
    this.reserve();
    this.fillTray();
    this.nodes.forEach(({ item }) => item.remove());
    this.nodes.clear();
    this.streams = [];
    this.measure();
    this.go(step === 'test' ? 'result' : step, true);
  }

  private originOf(id: RoomId, choices: Choices): string | null {
    const { origin } = this.copy;
    const { lang, pieces } = this.host.words;
    const m = choices.machine ?? [];
    const d = choices.database ?? [];
    const p = choices.payment ?? [];
    const c = choices.charge ?? [];
    if (id === 'database') {
      if (m.includes('replicas')) return origin.dbReplicas;
      if (m.includes('bigger') && m.includes('cdn')) return origin.dbBiggerCdn;
      if (m.includes('bigger')) return origin.dbBigger;
      if (m.includes('cdn')) return origin.dbCdn;
      return origin.dbNone;
    }
    if (id === 'payment') {
      const before = panelOf('payment', choices, 'before').vitals.connections;
      const cap = count(Math.min(before.pool, before.limit), lang);
      const inherited = [...m, ...d].map((piece) => midSentence(pieces[piece].name));
      const from = inherited.length
        ? inherited.join(', ')
        : lang === 'pt'
          ? 'arquitetura inicial'
          : 'initial setup';
      return origin.payContext(from, cap);
    }
    if (id === 'charge') {
      if (p.includes('queue')) return origin.chargeQueue;
      if (p.includes('breaker')) return origin.chargeBreaker;
      if (p.includes('retry')) return origin.chargeRetry;
      return origin.chargeDirect;
    }
    if (id === 'network') {
      if (c.includes('saga')) return origin.netSaga;
      if (c.includes('key')) return origin.netKey;
      return origin.netPlain;
    }
    return null;
  }

  /** Onde a boca do túnel descansa nesta sala. */
  get frame(): DOMRect {
    return this.board.getBoundingClientRect();
  }

  tick(dt: number): void {
    if (!this.context) return;
    if (this.test) this.play(dt);
    let moved = false;
    for (const placed of this.nodes.values()) moved = this.approach(placed, dt) || moved;
    const want =
      (this.outage === 'drop' || this.outage === 'lost') && this.element.dataset['outageEffect'] === 'many'
        ? 1
        : 0;
    this.deflect += (want - this.deflect) * Math.min(1, dt * 6);
    if (Math.abs(want - this.deflect) < 0.01) this.deflect = want;
    if (moved && (this.outage || this.spotlight || !this.lostTag.hidden)) this.placeOutageUi();
    const pace = this.test ? SURGE : 1;
    for (const stream of this.streams) {
      stream.advance(dt * pace);
      stream.presence = Math.min(1, stream.presence + dt * 2.5);
    }
    this.draw();
  }

  /* Passos. */

  private buildPanel(choices: Choices): Panel {
    const active = choices[this.id] ?? [];
    return active.length > 0 ? panelOf(this.id, choices, 'build') : panelOf(this.id, this.choices, 'before');
  }

  private verdictLines(
    known: Choices,
    results: string[],
    strain: Panel['strain'] = this.panel.strain,
  ): HTMLElement[] {
    const downOne = this.id === 'machine' && strain === null && !(known.machine ?? []).includes('replicas');
    const verdict = downOne ? [this.copy.downVerdict] : results;
    const empty = !known[this.id]?.length && this.host.words.rooms[this.id].nothing;
    // No lugar da segunda frase, para o resultado vazio não pedir mais altura que os outros.
    const lines = empty ? [...verdict.slice(0, 1), this.copy.nothingPlaced] : verdict;
    return lines.map((phrase, index) => {
      const p = paragraph(phrase);
      p.className = index === 0 ? 'verdict' : 'verdict-sub';
      return p;
    });
  }

  private go(step: Step, arriving = false): void {
    this.step = step;
    this.element.dataset['step'] = step;
    this.release();
    this.clearOutage();
    this.clearSpotlight();
    const { words } = this.host;
    const known = { ...this.choices, [this.id]: this.choices[this.id] ?? [] };
    if (step === 'look') this.panel = panelOf(this.id, this.choices, 'before');
    if (step === 'build') {
      this.panel = this.buildPanel(known);
      this.say(words.ui.hint);
    }
    if (step === 'result') {
      this.choices = known;
      this.panel = panelOf(this.id, known, 'after');
      const { results } = explain(this.id, known, words);
      this.find('[data-results]').replaceChildren(...this.verdictLines(known, results));
      this.find('.notes').replaceChildren(...this.notes(known));
    }
    this.refreshTray();
    this.compose();
    this.show(this.panel, step === 'result');
    if (!motionAllowed() || arriving) this.settle();
    if (step === 'result' && this.id === 'machine' && !motionAllowed()) this.markResultOutage();
    this.host.changed(this.choices, step);
    if (arriving) return;
    if (step === 'build') this.tray.querySelector('button')?.focus({ preventScroll: true });
    if (step === 'result') this.find('[data-results]').focus({ preventScroll: true });
    this.reveal();
  }

  private run(): void {
    if (this.pending) {
      this.say(this.host.words.wire[this.pending.piece] ?? '');
      return;
    }
    const chosen = this.choices[this.id] ?? [];
    if (chosen.length < roomOf(this.id).min) {
      this.say(this.copy.needPiece);
      return;
    }
    this.choices = { ...this.choices, [this.id]: chosen };
    this.release();
    if (!motionAllowed()) {
      this.conclude();
      return;
    }
    this.host.sound()?.cue('test');
    this.step = 'test';
    this.element.dataset['step'] = 'test';
    this.host.changed(this.choices, 'test');
    this.test = {
      stages: stagesOf(this.id, this.choices),
      from: this.panel,
      at: -1,
      elapsed: Infinity,
      shown: Infinity,
      settled: false,
      read: false,
    };
    this.find('[data-skip]').focus({ preventScroll: true });
    this.reveal();
  }

  /** Numa tela baixa: montando, o desenho e a bandeja aparecem juntos; no resto, vale o começo da sala. */
  private reveal(): void {
    const build = this.step === 'build';
    const { scrollHeight, clientHeight } = document.documentElement;
    if (scrollHeight > clientHeight + 1) scrollTo({ top: build ? scrollHeight : 0 });
    else if (scrollY > 0) scrollTo({ top: 0 });
  }

  /** O evento explicado que está na tela, à espera da leitura. */
  private get waiting(): Stage | null {
    const stage = this.test?.stages[this.test.at];
    return stage && waits(stage.event) ? stage : null;
  }

  /** O botão do teste: no evento explicado, passa ao próximo trecho; fora dele, pula para o resultado. */
  private goOn(): void {
    const { test } = this;
    if (!test || !this.waiting || test.at === test.stages.length - 1 || !motionAllowed()) this.finish();
    else {
      this.host.sound()?.cue('ack');
      test.read = true;
    }
  }

  private finish(): void {
    this.test = null;
    this.clearOutage();
    this.clearSpotlight();
    this.conclude();
  }

  private conclude(): void {
    this.go('result');
    this.host.sound()?.cue(verdictCue(this.id, this.choices, this.panel));
  }

  /** O teste de carga: cada trecho leva o painel de um estado a outro e fica um pouco nele. */
  private play(dt: number): void {
    const { test } = this;
    if (!test) return;
    const { lang, ui } = this.host.words;
    let stage = test.stages[test.at];
    test.elapsed += dt;
    test.shown += dt;
    if (!stage || (this.waiting ? test.read : test.elapsed >= stage.seconds)) {
      if (stage) test.from = stage.panel;
      test.at += 1;
      test.elapsed = 0;
      test.shown = REFRESH;
      test.settled = false;
      test.read = false;
      stage = test.stages[test.at];
      if (!stage) {
        this.finish();
        return;
      }
      const many = (this.nodes.get('app')?.node.count ?? 1) > 1;
      this.write('[data-skip]', waits(stage.event) ? ui.goOn : ui.skip);
      this.find('[data-skip]').classList.toggle('quiet', !waits(stage.event));
      if (isOutage(stage.event)) {
        this.clearSpotlight();
        this.enterOutage(stage.event, stage.panel, many);
      } else if (stage.event === 'expire-warn' || stage.event === 'expired' || stage.event === 'db-strain') {
        this.clearOutage();
        this.enterDatabaseEvent(stage.event, stage.panel);
      } else if (
        stage.event === 'pay-cascade' ||
        stage.event === 'pay-storm' ||
        stage.event === 'pay-breaker' ||
        stage.event === 'pay-queue'
      ) {
        this.clearOutage();
        this.enterPaymentEvent(stage.event, stage.panel);
      } else if (stage.event === 'charge-audit') {
        this.clearOutage();
        this.enterChargeEvent(stage.panel);
      } else if (stage.event === 'net-split') {
        this.clearOutage();
        this.enterNetworkEvent(stage.panel);
      } else {
        this.clearOutage();
        this.clearSpotlight();
        const said = ui.testing(count(stage.panel.rps, lang));
        this.announceEvent(said);
      }
      // O cache que venceu volta sozinho no trecho seguinte.
      const back = stage.event === null && test.stages[test.at - 1]?.event === 'expired';
      const cue = stageCue(back ? 'recover' : stage.event, stage.panel);
      if (cue) this.host.sound()?.cue(cue);
      this.apply(stage.panel);
    }
    if (test.settled) return;
    const ramp = stage.event === 'drop' ? 0.42 : stage.event === 'recover' ? 0.52 : RAMP;
    if (test.elapsed >= ramp) {
      test.settled = true;
      test.shown = 0;
      this.show(stage.panel, false);
      return;
    }
    if (test.shown < REFRESH) return;
    test.shown = 0;
    this.show(between(test.from, stage.panel, test.elapsed / ramp), false);
  }

  /** Cena da queda às 14h: aviso em destaque, queda com efeito real do modelo e volta suave. */
  private enterOutage(phase: OutagePhase, panel: Panel, many: boolean): void {
    const { lang, ui } = this.host.words;
    const { lost } = ui;
    const down = phase === 'drop' || phase === 'lost';
    this.outage = phase;
    this.element.dataset['outage'] = phase;
    if (down) this.element.dataset['outageEffect'] = many ? 'many' : 'down';
    else delete this.element.dataset['outageEffect'];
    this.markTarget(true, down);
    this.find('[data-reading="errors"]').toggleAttribute('data-alert', down && panel.vitals.errors > 0);
    const body = many
      ? lost.absorbed((this.nodes.get('app')?.node.count ?? 2) - 1, percent(panel.vitals.cpu))
      : panel.vitals.errors >= 0.99
        ? lost.downAll(count(panel.vitals.queue, lang), percent(panel.vitals.errors))
        : lost.downDynamic(count(panel.vitals.queue, lang), percent(panel.vitals.errors));
    const head =
      phase === 'warn' ? (many ? lost.warnMany : lost.warnOne) : phase === 'recover' ? lost.back : lost.head;
    this.write('[data-callout-head]', head);
    this.write('[data-callout-body]', down ? body : '');
    this.lostTag.hidden = !down;
    this.callout.hidden = false;
    if (phase === 'warn') this.announceEvent(head);
    else if (phase === 'lost') {
      // A caixa junto da máquina diz o que houve; a legenda, por que aconteceu.
      const why = many ? lost.whyMany : lost.whyOne;
      this.write('[data-event]', why);
      this.announceLive(`${head}. ${body} ${why}`);
    } else if (down) this.write('[data-event]', `${head}. ${body}`);
    else if (phase === 'recover') this.announceEvent(head);
    this.placeOutageUi();
  }

  /** Em movimento reduzido ou pausado, o resultado das 14h ainda mostra qual máquina caiu. */
  private markResultOutage(): void {
    this.markTarget(true, true);
    this.lostTag.hidden = false;
    this.callout.hidden = true;
    this.placeOutageUi();
  }

  private clearOutage(): void {
    this.outage = null;
    this.deflect = 0;
    delete this.element.dataset['outage'];
    delete this.element.dataset['outageEffect'];
    this.find('[data-reading="errors"]').removeAttribute('data-alert');
    this.markTarget(false, false);
    this.lostTag.textContent = this.host.words.ui.lost.tag;
    this.lostTag.hidden = true;
    this.callout.hidden = true;
  }

  private enterDatabaseEvent(event: 'expire-warn' | 'expired' | 'db-strain', panel: Panel): void {
    const { lang, results } = this.host.words;
    const { dbEvents } = this.copy;
    const hasCopy = this.nodes.has('copy');
    const impact: NodeId = hasCopy ? 'copy' : 'database';
    if (event === 'expire-warn') {
      this.setBypassCache(false);
      this.setSpotlight({
        kind: 'expire-warn',
        focus: ['cache', impact],
        target: 'cache',
        head: dbEvents.expireWarn,
      });
      this.announceEvent(dbEvents.expireWarn);
      return;
    }
    if (event === 'expired') {
      this.setBypassCache(true);
      const reads = count((panel as Panel & { reads?: number }).reads ?? panel.rps * 0.48, lang);
      const severe = panel.vitals.errors > 0;
      const body = severe
        ? dbEvents.expireBodyErr(reads, percent(panel.vitals.errors), hasCopy)
        : dbEvents.expireBodyOk(reads, percent(panel.vitals.database), hasCopy);
      this.find('[data-reading="errors"]').toggleAttribute('data-alert', severe);
      this.setSpotlight({
        kind: 'expired',
        focus: ['cache', impact, 'app'],
        target: 'cache',
        tag: dbEvents.expireTag,
        head: dbEvents.expireHead,
        body,
        severe,
      });
      this.announceEvent(`${dbEvents.expireHead}. ${body}`);
      return;
    }
    const strain = panel.strain;
    const target: NodeId =
      strain === 'cpu'
        ? 'app'
        : strain === 'copy' && hasCopy
          ? 'copy'
          : (strain === 'pool' || strain === 'refused-connections') && this.nodes.has('pooler')
            ? 'pooler'
            : 'database';
    const body = strain ? results[strain](panel) : '';
    const limit =
      dbEvents.strain[
        strain === 'cpu' || strain === 'copy'
          ? strain
          : strain === 'reads' || strain === 'contention'
            ? 'reads'
            : 'slots'
      ];
    const severe = panel.vitals.errors > 0;
    this.find('[data-reading="errors"]').toggleAttribute('data-alert', severe);
    this.setSpotlight({
      kind: 'db-strain',
      focus: ['app', target, 'database'],
      target,
      tag: limit.tag,
      head: limit.head,
      body,
      severe,
    });
    this.announceEvent(`${limit.head}. ${body}`);
  }

  private enterPaymentEvent(
    event: 'pay-cascade' | 'pay-storm' | 'pay-breaker' | 'pay-queue',
    panel: Panel,
  ): void {
    const { purchases, results } = this.host.words;
    const { payEvents } = this.copy;
    const hasQueue = this.nodes.has('queue');
    const hasBreaker = this.nodes.has('breaker');
    if (event === 'pay-breaker' && hasBreaker) {
      const body = purchases(panel.buying, hasQueue);
      this.setSpotlight({
        kind: 'pay-breaker',
        focus: ['app', 'breaker', 'payment', ...(hasQueue ? (['queue', 'worker'] as NodeId[]) : [])],
        target: 'breaker',
        tag: payEvents.breakerTag,
        head: payEvents.breakerHead,
        body,
      });
      this.announceEvent(`${payEvents.breakerHead}. ${body}`);
      return;
    }
    if (event === 'pay-queue' && hasQueue) {
      const body = `${purchases(panel.buying, true)} ${payEvents.queueBody}`;
      this.setSpotlight({
        kind: 'pay-queue',
        focus: ['app', 'queue', 'worker', 'payment'],
        target: 'queue',
        tag: payEvents.queueTag,
        head: payEvents.queueHead,
        body,
      });
      this.announceEvent(`${payEvents.queueHead}. ${body}`);
      return;
    }
    const severe = panel.vitals.errors > 0;
    const starved = panel.strain === 'threads';
    const target: NodeId = starved ? 'app' : 'payment';
    this.find('[data-reading="errors"]').toggleAttribute('data-alert', severe);
    if (event === 'pay-storm') {
      const body = panel.strain ? results[panel.strain](panel) : '';
      this.setSpotlight({
        kind: 'pay-storm',
        focus: ['app', 'payment', 'database', ...(this.nodes.has('pooler') ? (['pooler'] as NodeId[]) : [])],
        target,
        tag: starved ? payEvents.threadsTag : payEvents.stormTag,
        head: starved ? payEvents.threadsHead : payEvents.stormHead,
        body,
        severe,
      });
      this.announceEvent(`${starved ? payEvents.threadsHead : payEvents.stormHead}. ${body}`);
      return;
    }
    const body = panel.strain ? results[panel.strain](panel) : purchases(panel.buying, false);
    const head = starved
      ? payEvents.threadsHead
      : !panel.strain
        ? payEvents.calmHead
        : panel.map < 0.95
          ? payEvents.cascadeHead
          : payEvents.apartHead;
    this.setSpotlight({
      kind: 'pay-cascade',
      focus: ['payment', 'app', 'database', ...(this.nodes.has('pooler') ? (['pooler'] as NodeId[]) : [])],
      target,
      tag: starved ? payEvents.threadsTag : payEvents.cascadeTag,
      head,
      body,
      severe,
    });
    this.announceEvent(`${head}. ${body}`);
  }

  private enterChargeEvent(panel: Panel): void {
    const { ledger: ledgerText } = this.host.words;
    const { chargeUi } = this.copy;
    const picked = this.choices.charge ?? [];
    const hasKey = picked.includes('key') && this.nodes.has('keys');
    const hasSaga = picked.includes('saga') && this.nodes.has('saga');
    const hasForever = picked.includes('forever');
    const target: NodeId = hasKey ? 'keys' : hasSaga ? 'saga' : hasForever ? 'database' : 'payment';
    const focus: NodeId[] = ['app', 'database', 'payment'];
    if (hasKey) focus.push('keys');
    if (hasSaga) focus.push('saga');
    const ledger = panel.ledger;
    const body = ledger ? ledgerText(ledger, 'charge') : '';
    const severe = Boolean(ledger && (ledger.twice > 0 || ledger.late > 0 || ledger.locked > 0));
    const tag = hasKey
      ? chargeUi.tagKey
      : hasSaga
        ? chargeUi.tagSaga
        : hasForever
          ? chargeUi.tagLocked
          : chargeUi.tagTwice;
    const head = severe ? chargeUi.auditHead : chargeUi.auditCleanHead;
    this.setSpotlight({ kind: 'charge-audit', focus, target, tag, head, body, severe });
    this.announceEvent(`${head}. ${body}`);
  }

  private enterNetworkEvent(panel: Panel): void {
    const { ledger: ledgerText } = this.host.words;
    const { netUi } = this.copy;
    const pick = this.choices.network?.[0] ?? 'refuse';
    const target: NodeId = pick === 'refuse' ? 'far-app' : 'far-seats';
    const focus: NodeId[] = [
      'far-app',
      'database',
      ...(this.nodes.has('far-seats') ? (['far-seats'] as NodeId[]) : []),
    ];
    const body = panel.ledger ? ledgerText(panel.ledger, 'network') : '';
    const head = pick === 'both' ? netUi.bothHead : pick === 'quota' ? netUi.quotaHead : netUi.refuseHead;
    const tag = pick === 'both' ? netUi.bothTag : pick === 'quota' ? netUi.quotaTag : netUi.refuseTag;
    const severe = pick === 'both' ? (panel.ledger?.duplicated ?? 0) > 0 : pick === 'refuse';
    this.setSpotlight({ kind: `net-${pick}`, focus, target, tag, head, body, severe });
    this.announceEvent(`${head}. ${body}`);
  }

  private showLedger(panel: Panel, compare: boolean): void {
    const container = this.find('[data-ledger]');
    const show = this.id === 'charge' || this.id === 'network';
    container.hidden = !show;
    this.element.toggleAttribute('data-has-ledger', show);
    if (!show) return;
    const { lang, labels, ui } = this.host.words;
    const unmeasured = !panel.measured || !panel.ledger;
    const active = this.pending?.next ?? this.choices;
    const hasSaga = (active.charge ?? []).includes('saga');
    const entries: { label: string; value: number; before: number | undefined; alert: boolean }[] =
      this.id === 'charge'
        ? [
            {
              label: labels.ledger.twice,
              value: panel.ledger?.twice ?? 0,
              before: this.beforeLedger?.twice,
              alert: (panel.ledger?.twice ?? 0) > 0,
            },
            hasSaga
              ? {
                  label: labels.ledger.refunded,
                  value: panel.ledger?.refunded ?? 0,
                  before: this.beforeLedger?.refunded,
                  alert: false,
                }
              : {
                  label: labels.ledger.late,
                  value: panel.ledger?.late ?? 0,
                  before: this.beforeLedger?.late,
                  alert: (panel.ledger?.late ?? 0) > 0,
                },
            {
              label: labels.ledger.locked,
              value: panel.ledger?.locked ?? 0,
              before: this.beforeLedger?.locked,
              alert: (panel.ledger?.locked ?? 0) > 0,
            },
          ]
        : [
            {
              label: labels.ledger.sold,
              value: panel.ledger?.sold ?? 0,
              before: this.beforeLedger?.sold,
              alert: false,
            },
            {
              label: labels.ledger.cut,
              value: panel.ledger?.cut ?? 0,
              before: this.beforeLedger?.cut,
              alert: (panel.ledger?.cut ?? 0) > 0,
            },
            {
              label: labels.ledger.duplicated,
              value: panel.ledger?.duplicated ?? 0,
              before: this.beforeLedger?.duplicated,
              alert: (panel.ledger?.duplicated ?? 0) > 0,
            },
          ];
    (['a', 'b', 'c'] as const).forEach((slot, i) => {
      const entry = entries[i];
      if (!entry) return;
      const box = find(container, `[data-ledger-item="${slot}"]`);
      find(box, '[data-label]').textContent = entry.label;
      const val = unmeasured ? '—' : count(entry.value, lang);
      find(box, '[data-value]').textContent = val;
      const was = entry.before !== undefined ? count(entry.before, lang) : '';
      find(box, '[data-was]').textContent = compare && !unmeasured && was && was !== val ? ui.was(was) : '';
      box.toggleAttribute('data-alert', !unmeasured && entry.alert);
    });
  }

  private showTickets(panel: Panel): void {
    const box = this.find('[data-tickets]');
    box.hidden = this.id !== 'charge';
    box.toggleAttribute('data-pending', Boolean(this.pending));
    if (box.hidden || this.pending) return;
    const { chargeUi } = this.copy;
    const active = this.choices;
    const picked = active.charge ?? [];
    const hasKey = picked.includes('key');
    const hasSaga = picked.includes('saga');
    const hasForever = picked.includes('forever');
    const twiceFixed = hasKey && (panel.measured || this.step === 'build');
    const secondCharge = find<HTMLElement>(box, '[data-charge="2"]');
    secondCharge.dataset['state'] = twiceFixed ? 'undone' : 'fail';
    find(box, '[data-ticket-twice]').textContent = twiceFixed ? chargeUi.twiceFixed : chargeUi.twiceFail;

    const lateCharge = find<HTMLElement>(box, '[data-late-charge]');
    const lateSeat = find<HTMLElement>(box, '[data-late-seat]');
    if (hasSaga) {
      lateCharge.dataset['state'] = 'undone';
      lateSeat.dataset['state'] = 'undone';
      find(box, '[data-ticket-late]').textContent = chargeUi.lateRefund;
    } else if (hasForever) {
      lateCharge.dataset['state'] = 'ok';
      lateSeat.dataset['state'] = 'locked';
      find(box, '[data-ticket-late]').textContent = chargeUi.lateLocked;
    } else {
      lateCharge.dataset['state'] = 'fail';
      lateSeat.dataset['state'] = 'undone';
      find(box, '[data-ticket-late]').textContent = chargeUi.lateFail;
    }
  }

  private routeOptions() {
    const active = this.pending?.next ?? this.choices;
    const pay = active.payment ?? [];
    const inPay = this.id === 'payment' && this.panel.measured;
    const inNet = this.id === 'network' && this.panel.measured;
    const netPick = active.network?.[0];
    return {
      bypassCache: this.bypassCache,
      retryStorm: inPay && pay.includes('retry') && !pay.includes('breaker'),
      breakerOpen:
        inPay &&
        pay.includes('breaker') &&
        (this.panel.buying < 0.9 || this.spotlight?.kind === 'pay-breaker'),
      slowWorker: inPay && pay.includes('queue'),
      networkCut:
        inNet && (!netPick || netPick === 'refuse') && (this.step !== 'test' || this.spotlight !== null),
    };
  }

  private setBypassCache(bypass: boolean): void {
    if (this.bypassCache === bypass) return;
    this.bypassCache = bypass;
    this.route();
  }

  private setSpotlight(next: NonNullable<Room['spotlight']>): void {
    this.spotlight = next;
    this.element.dataset['spotlight'] = next.kind;
    this.element.toggleAttribute('data-spotlight-severe', Boolean(next.severe));
    for (const [id, { item }] of this.nodes) {
      item.toggleAttribute('data-dim', !next.focus.includes(id));
      item.toggleAttribute('data-focus', id === next.target);
      item.toggleAttribute('data-expired', next.kind === 'expired' && id === 'cache');
    }
    this.write('[data-callout-head]', next.head);
    this.write('[data-callout-body]', next.body ?? '');
    this.callout.hidden = false;
    if (next.tag) {
      this.lostTag.textContent = next.tag;
      this.lostTag.hidden = false;
    } else {
      this.lostTag.hidden = true;
    }
    this.placeOutageUi();
  }

  private clearSpotlight(): void {
    if (!this.spotlight && !this.bypassCache) return;
    this.spotlight = null;
    this.setBypassCache(false);
    delete this.element.dataset['spotlight'];
    this.element.removeAttribute('data-spotlight-severe');
    for (const { item } of this.nodes.values()) {
      item.removeAttribute('data-dim');
      item.removeAttribute('data-focus');
      item.removeAttribute('data-expired');
    }
    this.find('[data-reading="errors"]').removeAttribute('data-alert');
    this.lostTag.textContent = this.host.words.ui.lost.tag;
    this.lostTag.hidden = true;
    this.callout.hidden = true;
  }

  private targetIndex(count: number): number {
    if (count <= 1) return 0;
    return this.view.stacked ? count - 1 : count / 2 - 1;
  }

  private markTarget(target: boolean, lost: boolean): void {
    const faces = this.nodes.get('app')?.faces.children;
    const picked = this.targetIndex(faces?.length ?? 1);
    [...(faces ?? [])].forEach((face, i) => {
      face.toggleAttribute('data-target', target && i === picked);
      face.toggleAttribute('data-lost', lost && i === picked);
    });
  }

  private targetBox(): { left: number; top: number; width: number; height: number } | null {
    if (this.spotlight) {
      const node = this.nodes.get(this.spotlight.target);
      if (!node) return null;
      return {
        left: node.now.x - node.now.width / 2,
        top: node.now.y - node.now.height / 2,
        width: node.now.width,
        height: node.now.height,
      };
    }
    const app = this.nodes.get('app');
    return app ? faceBox(app.now, app.to, this.targetIndex(app.to.count)) : null;
  }

  /** Posiciona o selo "parou" sobre a máquina alvo e o aviso perto dela, dentro do desenho. */
  private placeOutageUi(): void {
    const box = this.targetBox();
    if (!box || !this.size.width || !this.size.height) return;
    const dropped = this.outage === 'drop' || this.outage === 'lost';
    const many = (this.nodes.get('app')?.node.count ?? 1) > 1;
    const dropX = dropped && many && !this.view.stacked ? 6 : 0;
    const dropY = dropped ? (this.view.stacked ? 7 : many ? 6 : 10) : 0;
    const pad = 6;
    if (!this.lostTag.hidden) {
      const halfW = (this.lostTag.offsetWidth || 54) / 2;
      const halfH = (this.lostTag.offsetHeight || 22) / 2;
      const tx = clamp(box.left + box.width / 2 + dropX, halfW + pad, this.size.width - halfW - pad);
      const ty = clamp(box.top + box.height / 2 + dropY, halfH + pad, this.size.height - halfH - pad);
      this.lostTag.style.left = `${tx.toFixed(1)}px`;
      this.lostTag.style.top = `${ty.toFixed(1)}px`;
    }
    if (this.callout.hidden) return;
    let cx: number;
    let cy: number;
    if (!this.view.stacked) {
      this.callout.style.maxWidth = '';
      const cw = this.callout.offsetWidth || 210;
      const ch = this.callout.offsetHeight || 52;
      const desiredX = many ? box.left + box.width - cw : box.left + box.width / 2 - cw / 2;
      cx = clamp(desiredX, pad, this.size.width - cw - pad);
      cy = Math.max(pad, box.top - ch - 18);
    } else {
      const spaceRight = this.size.width - (box.left + box.width + 12) - pad;
      if (!many && spaceRight >= 132) {
        this.callout.style.maxWidth = `${Math.floor(spaceRight)}px`;
        const ch = this.callout.offsetHeight || 56;
        cx = box.left + box.width + 12;
        cy = clamp(box.top + box.height / 2 + dropY - ch / 2, pad, this.size.height - ch - pad);
      } else {
        this.callout.style.maxWidth = `${Math.min(162, this.size.width - 2 * pad)}px`;
        const cw = this.callout.offsetWidth || 156;
        const ch = this.callout.offsetHeight || 56;
        cx = clamp(this.size.width - cw - pad, pad, this.size.width - cw - pad);
        const below = box.top + box.height + dropY + 10;
        cy = below + ch <= this.size.height - pad ? below : Math.max(pad, box.top - ch - 10);
      }
    }
    this.callout.style.left = `${cx.toFixed(1)}px`;
    this.callout.style.top = `${cy.toFixed(1)}px`;
  }

  /* Painel. */

  private show(panel: Panel, compare: boolean): void {
    const { lang, nodes: names, ui } = this.host.words;
    const { vitals } = panel;
    const before = this.beforeVitals;
    const unmeasured = !panel.measured;
    const down = !unmeasured && panel.strain === 'down';
    const read = {
      mean: (value: number) => seconds(value, lang),
      p99: (value: number) => seconds(value, lang),
      errors: percent,
    };
    for (const key of ['mean', 'p99', 'errors'] as const) {
      const value = unmeasured
        ? '—'
        : down && (key === 'mean' || key === 'p99')
          ? '—'
          : read[key](vitals[key]);
      this.write(`[data-reading='${key}'] [data-value]`, value);
      const was = read[key](before[key]);
      this.write(
        `[data-reading='${key}'] [data-was]`,
        compare && !unmeasured && value !== was ? ui.was(was) : '',
      );
    }
    const readingsNote = this.find('[data-readings-note]');
    readingsNote.hidden = !unmeasured;
    readingsNote.textContent = unmeasured ? this.copy.awaiting : '';
    // No celular cabe uma linha por medida: o rótulo alto caía em cima do bloco vizinho.
    const cpu = (share: number) => (this.view.stacked ? `${percent(share)} CPU` : ui.cpu(percent(share)));
    const appLines = unmeasured
      ? []
      : down
        ? [this.copy.offline, ...(vitals.queue >= 1 ? [ui.queued(count(vitals.queue, lang))] : [])]
        : [
            panel.strain === 'threads'
              ? ui.threads(count(vitals.threads.used, lang), count(vitals.threads.limit, lang))
              : cpu(vitals.cpu),
            ...(vitals.queue >= 1 ? [ui.queued(count(vitals.queue, lang))] : []),
          ];
    const dbLines = unmeasured
      ? []
      : [
          cpu(vitals.database),
          vitals.connections.asked > vitals.connections.limit
            ? this.copy.asked(count(vitals.connections.asked, lang), count(vitals.connections.limit, lang))
            : ui.connections(count(vitals.connections.used, lang), count(vitals.connections.limit, lang)),
        ];
    const activeChoices = this.pending?.next ?? this.choices;
    const netPick = activeChoices.network?.[0];
    const payOpts = this.routeOptions();
    const metrics: Partial<Record<NodeId, string[]>> = {
      crowd: [this.view.stacked ? `${count(panel.rps, lang)}/s` : ui.perSecond(count(panel.rps, lang))],
      app: appLines,
      database: dbLines,
      pooler: unmeasured
        ? []
        : [this.copy.poolerUse(count(vitals.connections.used, lang), count(vitals.connections.pool, lang))],
      copy: unmeasured ? [] : [panel.strain === 'copy' ? this.copy.copyLimit : this.copy.copyReads],
      payment: unmeasured
        ? []
        : [this.id === 'payment' ? this.copy.payMetrics.slow : this.copy.payMetrics.fast],
      breaker: unmeasured
        ? []
        : payOpts.breakerOpen
          ? [this.copy.payMetrics.breakerOpen(percent(panel.buying))]
          : [],
      queue: unmeasured ? [] : payOpts.slowWorker ? [this.copy.payMetrics.queueHold] : [],
      worker: unmeasured ? [] : payOpts.slowWorker ? [this.copy.payMetrics.workerPace] : [],
      'far-app':
        this.id !== 'network'
          ? []
          : netPick === 'both'
            ? [this.copy.netUi.bothApp]
            : netPick === 'quota'
              ? [this.copy.netUi.quotaApp]
              : [this.copy.netUi.refuseMetric],
      'far-seats':
        netPick === 'both'
          ? [this.copy.netUi.bothSeats]
          : netPick === 'quota'
            ? [this.copy.netUi.quotaSeats]
            : [],
    };
    const compactNames = this.view.stacked || this.size.width < 780;
    for (const [id, { name, metric, item, faces, node }] of this.nodes) {
      name.textContent = compactNames
        ? shortNodeName(id, lang, node.count)
        : node.count > 1
          ? ui.copies(node.count, names[id])
          : names[id];
      const lines = metrics[id] ?? [];
      if (metric.textContent !== lines.join('')) metric.replaceChildren(...lines.map(line));
      const jammed = !unmeasured && panel.strain !== null && yielding[panel.strain].includes(id);
      item.toggleAttribute('data-jam', jammed);
      item.toggleAttribute('data-open', id === 'breaker' && payOpts.breakerOpen);
      if (this.id === 'network' && (id === 'far-app' || id === 'far-seats')) {
        item.dataset['net'] = netPick ?? 'refuse';
      } else {
        delete item.dataset['net'];
      }
      const use = unmeasured
        ? 0
        : id === 'app'
          ? down
            ? 0
            : vitals.cpu
          : id === 'database'
            ? vitals.database
            : 0;
      faces.style.setProperty('--use', String(use));
    }
    this.showLedger(panel, compare);
    this.showTickets(panel);
    this.layoutTags();
  }

  private layoutTags(): void {
    if (!this.size.width || !this.size.height || !this.nodes.size) return;
    const obstacles: Rect[] = [];
    const tickets = this.find('[data-tickets]');
    if (!tickets.hidden && !this.pending) {
      const boardBox = this.board.getBoundingClientRect();
      const tBox = tickets.getBoundingClientRect();
      if (boardBox.width && tBox.width && tBox.height) {
        obstacles.push({
          left: tBox.left - boardBox.left,
          top: tBox.top - boardBox.top,
          right: tBox.right - boardBox.left,
          bottom: tBox.bottom - boardBox.top,
        });
      }
    }
    const list = [...this.nodes.values()].map(({ node, to, tag }) => ({
      id: node.id,
      x: to.x,
      y: to.y,
      halfW: to.width / 2,
      halfH: to.height / 2,
      tag,
    }));
    this.element.toggleAttribute('data-dense', list.length > 6);
    this.tagLeaders = applyTagLayout(this.size, list, this.view.stacked, obstacles);
  }

  /** As filas e o som acompanham o painel. */
  private apply(panel: Panel): void {
    this.panel = panel;
    const unmeasured = !panel.measured;
    const opts = this.routeOptions();
    this.streams.forEach((stream) => stream.aim(panel, unmeasured, opts));
    const crowding = Math.min(1, panel.vitals.queue / 1500 + panel.vitals.cpu * 0.4);
    const running = this.step === 'test' && !unmeasured;
    this.host.mood(this.outage === 'recover' ? 'recover' : moodOf(running, crowding, panel.strain));
  }

  /* Desenho. */

  private measure(): void {
    // Medida do layout: a câmera pode estar no meio do caminho.
    const { offsetWidth: width, offsetHeight: height } = this.board;
    if (!width || !height) return;
    const active =
      document.activeElement instanceof HTMLElement && this.openings.contains(document.activeElement)
        ? { slot: document.activeElement.dataset['slot'], port: document.activeElement.dataset['port'] }
        : null;
    this.size = { width, height };
    this.context = fitCanvas(this.canvas, width, height);
    this.view = viewOf(this.size, rowsOf(this.id, this.choices));
    this.element.toggleAttribute('data-stacked', this.view.stacked);
    this.streams = [];
    this.compose();
    this.settle();
    if (this.outage || this.spotlight || !this.lostTag.hidden) this.placeOutageUi();
    if (this.held) this.hold(this.held, true);
    if (this.pending) this.wire();
    if (active?.slot) {
      this.openings
        .querySelector<HTMLElement>(`[data-slot="${active.slot}"]`)
        ?.focus({ preventScroll: true });
    } else if (active?.port) {
      this.openings
        .querySelector<HTMLElement>(`[data-port="${active.port}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  /** Põe na tela a arquitetura de agora: o que entrou aparece, o que saiu some, o resto anda até o lugar. */
  private compose(): void {
    if (!this.context) return;
    this.drawing = drawingOf(this.pending?.next ?? this.choices, this.id);
    const present = new Set(this.drawing.nodes.map(({ id }) => id));
    for (const [id, { item }] of this.nodes)
      if (!present.has(id)) {
        item.remove();
        this.nodes.delete(id);
      }
    for (const node of this.drawing.nodes) this.put(node);
    if (!this.pending) this.route();
    if (!this.test) this.show(this.panel, this.step === 'result');
  }

  private route(): void {
    const half = (id: NodeId) => {
      const to = this.nodes.get(id)?.to;
      return to ? (this.view.stacked ? to.height : to.width) / to.scale / 2 : 0;
    };
    const opts = this.routeOptions();
    const before = new Map(this.streams.map((stream) => [stream.route.traffic, stream]));
    this.streams = routesOf(this.drawing, opts).map((route) => {
      const known = before.get(route.traffic);
      // Um balanceador no meio do mesmo trajeto não faz ninguém voltar ao começo.
      const stream = new Stream(route, this.view, half, opts);
      if (
        known &&
        Math.abs(known.trace.length - stream.trace.length) < 1 &&
        !(route.traffic === 'buy' && opts.retryStorm)
      )
        stream.follow(known);
      else if (known) stream.presence = 0;
      return stream;
    });
    this.apply(this.panel);
  }

  private put(node: DrawnNode): void {
    const spot = standOf(this.view, node.id);
    const to = { ...boxOf(node, this.view, spot.scale), ...spot };
    let placed = this.nodes.get(node.id);
    if (!placed) {
      const item = this.stamp('node');
      placed = {
        item,
        faces: find(item, '.faces'),
        tag: find(item, '.tag'),
        name: find(item, '[data-name]'),
        metric: find(item, '[data-metric]'),
        node,
        now: { x: to.x, y: to.y, width: to.width * 0.6, height: to.height * 0.6 },
        to,
      };
      item.dataset['node'] = node.id;
      item.toggleAttribute('data-above', isTagAbove(node.id));
      this.nodes.set(node.id, placed);
      // A ordem de leitura é a do caminho.
      const later = [...this.list.children].find(
        (other) => places[(other as HTMLElement).dataset['node'] as NodeId].column > places[node.id].column,
      );
      this.list.insertBefore(item, later ?? null);
    }
    placed.node = node;
    placed.to = to;
    if (placed.faces.childElementCount !== to.count) {
      placed.faces.style.setProperty('--columns', String(to.columns));
      placed.faces.replaceChildren(
        ...Array.from({ length: to.count }, () => {
          const face = document.createElement('span');
          face.append(this.figure(figureOf[node.id]));
          return face;
        }),
      );
    }
    placed.item.toggleAttribute('data-many', node.count > 1);
    this.lay(placed);
  }

  private approach(placed: Placed, dt: number): boolean {
    const { now, to } = placed;
    const keys = ['x', 'y', 'width', 'height'] as const;
    if (keys.every((key) => now[key] === to[key])) return false;
    for (const key of keys)
      now[key] = Math.abs(now[key] - to[key]) < 0.2 ? to[key] : ease(now[key], to[key], dt, TAU);
    this.lay(placed);
    return true;
  }

  private lay({ item, faces, now, to }: Placed): void {
    item.style.transform = `translate(${now.x.toFixed(1)}px, ${now.y.toFixed(1)}px)`;
    faces.style.width = `${now.width.toFixed(1)}px`;
    faces.style.height = `${now.height.toFixed(1)}px`;
    const bandHalf = (LANES * PITCH * to.scale) / 2;
    const spaceLeft = Math.max(60, to.x - Math.max(to.width / 2, bandHalf) - 10);
    item.style.setProperty('--half', `${(to.height / 2).toFixed(1)}px`);
    item.style.setProperty('--wide', `${(to.width / 2).toFixed(1)}px`);
    item.style.setProperty('--band', `${bandHalf.toFixed(1)}px`);
    item.style.setProperty('--space-left', `${spaceLeft.toFixed(1)}px`);
    item.style.setProperty('--gap', `${(GAP * to.scale).toFixed(1)}px`);
    item.style.setProperty('--rise', `${Math.max(0, (to.y - this.view.vanish.y) * EXTRUDE).toFixed(1)}px`);
  }

  /** O estado final, sem viagem. */
  private settle(): void {
    for (const placed of this.nodes.values()) {
      const { x, y, width, height } = placed.to;
      placed.now = { x, y, width, height };
      this.lay(placed);
    }
    this.layoutTags();
    for (const stream of this.streams) {
      stream.presence = 1;
      stream.advance(SETTLED);
    }
    this.draw();
  }

  private draw(): void {
    const { context, size, view, nodes, rubber, outage } = this;
    if (!context) return;
    context.clearRect(0, 0, size.width, size.height);
    context.lineWidth = 1;
    const at = (id: NodeId) => nodes.get(id)?.now ?? spotOf(view, id);
    const downAll =
      (outage === 'drop' || outage === 'lost') && this.element.dataset['outageEffect'] === 'down';
    const dimAll = outage === 'warn' || this.spotlight !== null;

    context.strokeStyle = tones.line;
    const opts = this.routeOptions();
    const waiting = this.pending?.left ?? [];
    const ends = (id: NodeId) => (id === 'crowd' ? spotOf(view, id) : at(id));
    for (const { from, to, kind } of this.drawing.links) {
      if (waiting.some(([a, b]) => a === from && b === to)) continue;
      const dead = downAll && from === 'app';
      const cutBreaker = opts.breakerOpen && from === 'breaker' && to === 'payment';
      const cutRegion =
        kind === 'region' && this.id === 'network' && (this.step !== 'test' || this.spotlight !== null);
      const cascade =
        this.id === 'payment' &&
        this.panel.measured &&
        (this.panel.strain === 'held' || this.panel.strain === 'storm' || this.panel.strain === 'threads') &&
        ((from === 'app' && (to === 'payment' || to === 'database' || to === 'pooler')) ||
          (from === 'pooler' && to === 'database'));
      context.globalAlpha = dimAll && !cascade && !cutRegion ? 0.24 : dead ? 0.22 : 1;
      if (cutBreaker || cutRegion) {
        drawBrokenLink(context, ends(from), ends(to), tones.line, tones.mark);
        continue;
      }
      context.strokeStyle = cascade ? tones.mark : tones.line;
      context.lineWidth = cascade ? 2 : 1;
      context.setLineDash(dead ? [4, 6] : (LINK_DASHES[kind] ?? []));
      segment(context, ends(from), ends(to));
      context.lineWidth = 1;
      context.strokeStyle = tones.line;
    }
    context.globalAlpha = dimAll ? 0.24 : 1;
    context.setLineDash([]);
    segment(context, arrivalOf(view), spotOf(view, 'crowd'));

    // Cada bloco tem fundo: as arestas correm para o mesmo ponto de fuga das paredes.
    for (const [id, { now, to }] of nodes) {
      if (id === 'crowd') continue;
      const picked = id === 'app' ? this.targetIndex(to.count) : -1;
      for (let i = 0; i < to.count; i += 1) {
        const isTarget = i === picked;
        if (isTarget && (outage === 'drop' || outage === 'lost')) continue;
        const { left, top, width, height } = faceBox(now, to, i);
        if (dimAll && isTarget) {
          context.globalAlpha = 1;
          context.strokeStyle = tones.mark;
        } else {
          context.globalAlpha = dimAll ? 0.22 : downAll && (id === 'database' || id === 'payment') ? 0.25 : 1;
          context.strokeStyle = tones.line;
        }
        extrude(context, left, top, width, height, view.vanish);
      }
    }
    context.strokeStyle = tones.line;
    context.globalAlpha = 1;
    drawTagLeaders(context, this.tagLeaders);

    context.fillStyle = tones.mark;
    const failing = this.panel.vitals.errors;
    const appNode = nodes.get('app');
    const tbox = this.targetBox();
    const markDim = dimAll ? 0.3 : 1;
    for (const stream of this.streams)
      stream.each(failing, (x, y, side, fallen) => {
        let dx = 0;
        let dy = 0;
        if (this.deflect > 0.01 && appNode && tbox && !fallen) {
          if (!view.stacked) {
            const a = appNode.now.x - appNode.now.width / 2 - 56;
            const b = tbox.left + tbox.width + 44;
            if (x > a && x < b && y < appNode.now.y + 6)
              dy = Math.sin((Math.PI * (x - a)) / (b - a)) * (tbox.height + 16) * this.deflect;
          } else {
            const a = tbox.top - 36;
            const b = tbox.top + tbox.height + 56;
            if (y > a && y < b && x > appNode.now.x - 6)
              dx = -Math.sin((Math.PI * (y - a)) / (b - a)) * (tbox.width + 18) * this.deflect;
          }
        }
        context.globalAlpha = stream.presence * (1 - fallen) * markDim;
        const drop = fallen * fallen * (downAll ? 120 : 60);
        const bounce = downAll && fallen > 0 ? (view.stacked ? 18 * fallen : -18 * fallen) : 0;
        if (fallen) {
          context.strokeStyle = tones.mark;
          context.strokeRect(x + dx + bounce - side / 2 + 0.5, y + dy - side / 2 + drop, side - 1, side - 1);
        } else context.fillRect(x + dx - side / 2, y + dy - side / 2, side, side);
      });
    context.globalAlpha = 1;

    // Fio reto técnico ligando a máquina alvo ao aviso no desenho.
    if (!this.callout.hidden && tbox) {
      const many = (appNode?.node.count ?? 1) > 1;
      const dropped = outage === 'drop' || outage === 'lost';
      const dropX = dropped && many && !view.stacked ? 6 : 0;
      const dropY = dropped ? (view.stacked ? 7 : many ? 6 : 10) : 0;
      const tx = tbox.left + tbox.width / 2 + dropX;
      const ty = tbox.top + tbox.height / 2 + dropY;
      const cl = parseFloat(this.callout.style.left) || 0;
      const ct = parseFloat(this.callout.style.top) || 0;
      const cw = this.callout.offsetWidth;
      const ch = this.callout.offsetHeight;
      const px = clamp(tx, cl, cl + cw);
      const py = clamp(ty, ct, ct + ch);
      const sx = clamp(px, tbox.left + dropX, tbox.left + tbox.width + dropX);
      const sy = clamp(py, tbox.top + dropY, tbox.top + tbox.height + dropY);
      context.strokeStyle = tones.mark;
      context.lineWidth = 1.5;
      segment(context, { x: sx, y: sy }, { x: px, y: py });
      context.lineWidth = 1;
    }

    // Barra de vagas de conexão na porta do banco (15h e sempre que houver pressão nas conexões).
    const dbNode = nodes.get('database');
    const conn = this.panel.vitals.connections;
    if (
      dbNode &&
      this.panel.measured &&
      conn.limit > 0 &&
      (this.id === 'database' ||
        this.id === 'payment' ||
        conn.asked > conn.limit ||
        conn.used / conn.limit >= 0.75)
    ) {
      drawConnections(
        context,
        dbNode.now,
        conn,
        view.stacked,
        dimAll && !this.spotlight?.focus.includes('database'),
      );
    }

    if (rubber) {
      context.strokeStyle = tones.mark;
      context.lineWidth = 2;
      segment(context, at(rubber.from), rubber);
    }
  }

  /* Peças. */

  private fillTray(): void {
    const { words } = this.host;
    this.trayAbort = this.childSignal(this.trayAbort);
    const { signal } = this.trayAbort;
    const roomPieces = roomOf(this.id).pieces;
    this.tray.dataset['count'] = String(roomPieces.length);
    this.tray.replaceChildren(
      ...roomPieces.map((piece) => {
        const item = this.stamp('piece');
        const button = find<HTMLButtonElement>(item, 'button');
        const { name, promise } = words.pieces[piece];
        const { cost, hours } = prices[piece];
        button.dataset['piece'] = piece;
        find(item, '.figure').append(this.figure(figureOf[piece]));
        find(item, '[data-name]').textContent = name;
        find(item, '[data-promise]').textContent = promise;
        find(item, '[data-price]').textContent = words.ui.price(cost, hours);
        button.addEventListener('click', () => this.pick(piece), { signal });
        draggable(button, (x, y) => this.lift(piece, x, y), signal);
        return item;
      }),
    );
    this.refreshTray();
  }

  private refreshTray(): void {
    const { words } = this.host;
    const base = this.pending?.next ?? this.choices;
    const chosen = base[this.id] ?? [];
    const moneyLeft = money(BUDGET - costOf(base), words.lang);
    for (const button of this.tray.querySelectorAll<HTMLButtonElement>('[data-piece]')) {
      const piece = button.dataset['piece'] as PieceId;
      const placed = chosen.includes(piece);
      button.setAttribute('aria-pressed', String(placed));
      button.toggleAttribute('data-held', this.held === piece);
      find<HTMLElement>(button, '[data-take]').hidden = !placed;
      const note = find<HTMLElement>(button, '[data-note]');
      if (placed) {
        delete button.dataset['blocked'];
        delete button.dataset['overHours'];
        note.hidden = true;
        note.textContent = '';
        continue;
      }
      const probe = place(base, this.id, piece);
      if (typeof probe === 'string') {
        button.dataset['blocked'] = probe;
        delete button.dataset['overHours'];
        note.textContent = probe === 'money' ? this.copy.needMoney(moneyLeft) : words.refusals[probe];
        note.hidden = false;
      } else {
        delete button.dataset['blocked'];
        const over = hoursOf(probe) - TEAM_HOURS;
        if (over > 0) {
          button.dataset['overHours'] = '';
          note.textContent = this.copy.overHours(over);
          note.hidden = false;
        } else {
          delete button.dataset['overHours'];
          note.textContent = '';
          note.hidden = true;
        }
      }
    }
    this.find('[data-test]').classList.toggle('quiet', chosen.length === 0);
  }

  private buttonOf(piece: PieceId): HTMLElement {
    return find(this.tray, `[data-piece='${piece}']`);
  }

  private chosen(piece: PieceId): boolean {
    return (this.pending?.next[this.id] ?? this.choices[this.id] ?? []).includes(piece);
  }

  /** Toque ou teclado: escolhe a peça, ou tira a que já está no desenho. */
  private pick(piece: PieceId): void {
    const { words } = this.host;
    const { name } = words.pieces[piece];
    if (this.chosen(piece)) {
      if (this.pending) this.abandon();
      else this.change(remove(this.choices, this.id, piece));
      this.host.sound()?.cue('remove');
      this.say(words.ui.removed(name));
      return;
    }
    if (this.held === piece) {
      this.release();
      this.host.sound()?.cue('drop');
      this.say(words.ui.hint);
      return;
    }
    if (!this.admits(piece)) return;
    this.host.sound()?.cue('pick');
    this.hold(piece);
    this.openings.querySelector('button')?.focus({ preventScroll: true });
  }

  /** Diz por que uma peça não entra agora, quando não entra. */
  private admits(piece: PieceId): boolean {
    if (this.pending) this.abandon();
    const result = place(this.choices, this.id, piece);
    if (typeof result !== 'string') return true;
    this.release();
    this.host.sound()?.cue('blocked');
    this.say(this.host.words.refusals[result]);
    return false;
  }

  /** Abre os lugares em que a peça encaixa, ajudando ou não: a diferença se descobre ao tentar. */
  private hold(piece: PieceId, silent = false): void {
    const { words } = this.host;
    this.held = piece;
    this.openingsAbort = this.childSignal(this.openingsAbort);
    const { signal } = this.openingsAbort;
    const pad = this.view.stacked ? 10 : 14;
    const open = slots[this.id].filter(({ id }) => fitOf(this.id, piece, id) !== 'none');
    this.openings.replaceChildren(
      ...open.map(({ id, at }) => {
        const button = document.createElement('button');
        const spot = slotSpot(this.view, this.id, id);
        const box = typeof at === 'string' ? this.nodes.get(at)?.to : undefined;
        const band = LANES * PITCH * spot.scale;
        const [width, height] = box
          ? [box.width + pad, box.height + pad]
          : this.id === 'machine' && id === 'front'
            ? [100 * spot.scale + pad, 100 * spot.scale + pad]
            : this.view.stacked
              ? [band + 20, 48]
              : [76 * spot.scale, band + 28];
        const label = document.createElement('span');
        label.className = 'sr-only';
        label.textContent =
          typeof at === 'string'
            ? words.ui.at(words.nodes[at])
            : words.ui.amid(words.nodes[at[0]], words.nodes[at[1]]);
        const caption = document.createElement('span');
        caption.className = 'slot-label';
        caption.setAttribute('aria-hidden', 'true');
        caption.textContent = this.copy.slots[id];
        button.type = 'button';
        button.className = 'opening';
        button.dataset['slot'] = id;
        button.append(label, caption);
        position(button, spot, Math.max(48, width), Math.max(48, height));
        button.addEventListener('click', () => void this.fit(piece, id), { signal });
        return button;
      }),
    );
    this.element.dataset['holding'] = '';
    this.refreshTray();
    if (!silent) this.say(words.ui.held(words.pieces[piece].name, open.length));
  }

  private release(): void {
    this.held = null;
    this.rubber = null;
    this.openingsAbort?.abort();
    this.openingsAbort = null;
    this.openings.replaceChildren();
    delete this.element.dataset['holding'];
    this.refreshTray();
  }

  private lift(piece: PieceId, x: number, y: number): Grip | null {
    if (this.gripping || this.step !== 'build' || this.chosen(piece) || !this.admits(piece)) return null;
    this.gripping = true;
    this.host.sound()?.cue('pick');
    this.hold(piece);
    const feel = this.feeler(x, y);
    const card = new Lifted(this.buttonOf(piece), x, y);
    const back = () => {
      this.gripping = false;
      this.release();
      this.host.sound()?.cue('drop');
      this.say(this.host.words.ui.missed(this.host.words.pieces[piece].name));
      void card.back();
    };
    return {
      move: (px, py) => {
        const near = this.nearest(px, py);
        feel(px, py, near?.button);
        // Perto do lugar, a peça é puxada de leve para ele.
        const pull = near ? 0.35 : 0;
        card.move(px + ((near?.x ?? px) - px) * pull, py + ((near?.y ?? py) - py) * pull, Boolean(near));
        for (const opening of this.openings.children)
          opening.toggleAttribute('data-near', opening === near?.button);
      },
      drop: (px, py) => {
        const near = this.nearest(px, py);
        if (!near) {
          back();
          return;
        }
        this.gripping = false;
        const slot = near.button.dataset['slot'] as SlotId;
        void card.enter(near.x, near.y);
        void this.fit(piece, slot);
      },
      cancel: back,
    };
  }

  /** O tato do arraste: um tique ao achar um lugar e um atrito a cada tanto caminhado. */
  private feeler(x: number, y: number): (x: number, y: number, near?: Element) => void {
    // A porta de onde o fio sai já está na mão: não conta como lugar achado.
    let last: Element | undefined = this.nearest(x, y)?.button;
    let from = { x, y };
    return (px, py, near) => {
      if (near && near !== last) this.host.sound()?.cue('hover');
      else if (Math.hypot(px - from.x, py - from.y) >= 100) this.host.sound()?.cue('drag');
      else return void (last = near);
      last = near;
      from = { x: px, y: py };
    };
  }

  private nearest(x: number, y: number): { button: HTMLElement; x: number; y: number } | null {
    let best: { button: HTMLElement; x: number; y: number; far: number } | null = null;
    for (const button of this.openings.querySelectorAll<HTMLElement>('button')) {
      const box = button.getBoundingClientRect();
      const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const outside = Math.hypot(
        Math.max(0, Math.abs(x - center.x) - box.width / 2),
        Math.max(0, Math.abs(y - center.y) - box.height / 2),
      );
      if (outside < REACH && (!best || outside < best.far)) best = { button, ...center, far: outside };
    }
    return best;
  }

  /** A peça chega ao lugar: resolve, pede ligação, ou encaixa sem ajudar e volta com a explicação. */
  private async fit(piece: PieceId, slot: SlotId): Promise<void> {
    const { words, sound } = this.host;
    const match = fitOf(this.id, piece, slot);
    if (match === 'none') {
      this.release();
      return;
    }
    const button = this.buttonOf(piece);
    const fits = match === 'fits';
    sound()?.cue(fits ? 'fit' : 'idle', fits ? (this.choices[this.id] ?? []).length : 0);
    if (!fits) {
      const spot = slotSpot(this.view, this.id, slot);
      this.say(words.idle[slot]?.[piece] ?? '');
      this.linger(piece, spot);
      return;
    }
    const next = place(this.choices, this.id, piece);
    this.release();
    if (typeof next === 'string') return;
    const wiring = wiringOf(piece, next);
    if (wiring) {
      this.pending = { piece, next, wiring, left: [...wiring.pull], from: null };
      this.panel = this.buildPanel(next);
      this.compose();
      this.refreshTray();
      this.wire();
      this.say(words.wire[piece] ?? '');
      this.openings.querySelector('button')?.focus({ preventScroll: true });
      return;
    }
    const other = (this.choices[this.id] ?? []).find((id) => !next[this.id]?.includes(id));
    this.change(next);
    button.focus({ preventScroll: true });
    this.say(this.summary(piece, other));
  }

  private summary(piece: PieceId, other?: PieceId): string {
    const { pieces, ui, labels, lang } = this.host.words;
    const hoursLeft = TEAM_HOURS - hoursOf(this.choices);
    const left = ui.placed(
      pieces[piece].name,
      money(BUDGET - costOf(this.choices), lang),
      ui.hours(hoursLeft),
    );
    const head = other ? `${ui.swapped(pieces[piece].name, pieces[other].name)} ${left}` : left;
    return hoursLeft < 0 ? `${head} ${labels.over(-hoursLeft)}` : head;
  }

  /** O encaixe que não ajuda: a peça fica um instante, nada muda, e ela volta. */
  private linger(piece: PieceId, { x, y }: { x: number; y: number }): void {
    if (!motionAllowed()) return;
    clearTimeout(this.idling);
    this.openings.querySelector('.useless')?.remove();
    const mark = document.createElement('span');
    mark.className = 'useless';
    mark.append(this.figure(figureOf[piece]));
    position(mark, { x, y }, 56, 56);
    this.openings.append(mark);
    this.idling = window.setTimeout(() => {
      if (!mark.isConnected) return;
      const from = mark.getBoundingClientRect();
      const home = find(this.buttonOf(piece), '.figure').getBoundingClientRect();
      const by = `translate(${home.x - from.x}px, ${home.y - from.y}px)`;
      mark
        .animate(
          { transform: ['none', by], opacity: [1, 1, 0] },
          { duration: 420, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' },
        )
        .finished.catch(() => null)
        .then(() => mark.remove());
    }, IDLE);
  }

  private change(choices: Choices): void {
    this.choices = choices;
    if (this.step === 'build') this.panel = this.buildPanel(choices);
    this.refreshTray();
    this.compose();
    if (!motionAllowed()) this.settle();
    this.host.changed(choices, this.step);
  }

  /* Ligações. */

  /** Mostra os pontos que se ligam. Puxar de um a outro ou escolher um e depois o outro dá no mesmo. */
  private wire(): void {
    const { pending } = this;
    if (!pending) return;
    const { lang, nodes: names, ui } = this.host.words;
    this.showTickets(this.panel);
    this.openingsAbort = this.childSignal(this.openingsAbort);
    const { signal } = this.openingsAbort;
    const ends = [...new Set([...pending.wiring.pull, ...pending.wiring.idle].flat())];
    const centers = this.view.stacked
      ? placePortCenters(
          ends.map((id) => ({ id, ...spotOf(this.view, id) })),
          this.size,
          56,
        )
      : new Map(ends.map((id) => [id, spotOf(this.view, id)]));
    this.element.dataset['holding'] = '';
    this.openings.replaceChildren(
      ...ends.map((id) => {
        const button = document.createElement('button');
        const { width, height } = this.nodes.get(id)?.to ?? { width: 48, height: 48 };
        const label = document.createElement('span');
        label.className = 'sr-only';
        label.textContent = ui.at(names[id]);
        const caption = document.createElement('span');
        caption.className = 'slot-label';
        caption.setAttribute('aria-hidden', 'true');
        caption.textContent = this.view.stacked ? shortNodeName(id, lang) : names[id];
        button.type = 'button';
        button.className = 'opening port';
        button.dataset['port'] = id;
        button.setAttribute('aria-pressed', String(pending.from === id));
        button.append(label, caption);
        const w = this.view.stacked ? 48 : Math.max(48, width + 14);
        const h = this.view.stacked ? 48 : Math.max(48, height + 14);
        position(button, centers.get(id) ?? spotOf(this.view, id), w, h);
        button.addEventListener('click', () => this.join(id), { signal });
        draggable(button, (x, y) => this.pull(id, x, y), signal);
        return button;
      }),
    );
  }

  private pull(from: NodeId, x: number, y: number): Grip | null {
    if (this.gripping) return null;
    this.gripping = true;
    const inside = (px: number, py: number) => {
      const { left, top } = this.board.getBoundingClientRect();
      return { from, x: px - left, y: py - top };
    };
    const redraw = () => {
      if (!motionAllowed()) this.draw();
    };
    this.rubber = inside(x, y);
    this.host.sound()?.cue('port');
    const feel = this.feeler(x, y);
    return {
      move: (px, py) => {
        const near = this.nearest(px, py);
        feel(px, py, near?.button);
        this.rubber = near ? inside(near.x, near.y) : inside(px, py);
        for (const port of this.openings.children) port.toggleAttribute('data-near', port === near?.button);
        redraw();
      },
      drop: (px, py) => {
        this.gripping = false;
        const to = this.nearest(px, py)?.button.dataset['port'] as NodeId | undefined;
        this.rubber = null;
        for (const port of this.openings.children) port.removeAttribute('data-near');
        if (to && to !== from) this.connect(from, to);
        else this.host.sound()?.cue('drop');
        redraw();
      },
      cancel: () => {
        this.host.sound()?.cue('drop');
        this.gripping = false;
        this.rubber = null;
        for (const port of this.openings.children) port.removeAttribute('data-near');
        redraw();
      },
    };
  }

  private join(id: NodeId): void {
    const { pending } = this;
    if (!pending) return;
    const from = pending.from;
    pending.from = from ? null : id;
    if (from && from !== id) {
      this.connect(from, id);
    } else if (pending.from) {
      this.host.sound()?.cue('port');
      this.say(this.copy.portPicked(this.host.words.nodes[id]));
    }
    for (const port of this.openings.querySelectorAll<HTMLElement>('[data-port]'))
      port.setAttribute('aria-pressed', String(port.dataset['port'] === this.pending?.from));
  }

  private connect(a: NodeId, b: NodeId): void {
    const { pending } = this;
    const { words, sound } = this.host;
    if (!pending) return;
    pending.from = null;
    const same = ([from, to]: Wire) => (from === a && to === b) || (from === b && to === a);
    if (!pending.left.some(same)) {
      sound()?.cue('unwired');
      const doneAlready = pending.wiring.pull.some(same);
      this.say(
        doneAlready
          ? this.copy.wireAlready
          : pending.wiring.idle.some(same)
            ? (words.idleWires[pending.piece] ?? '')
            : words.ui.unwired,
      );
      return;
    }
    pending.left = pending.left.filter((wire) => !same(wire));
    const done = pending.wiring.pull.length - pending.left.length;
    sound()?.cue(pending.left.length ? 'wire' : 'wired', done - 1);
    if (pending.left.length) {
      this.say(this.copy.wireDone(words.nodes[a], words.nodes[b], pending.left.length));
      if (!motionAllowed()) this.draw();
      return;
    }
    const { piece, next } = pending;
    this.pending = null;
    this.release();
    this.change(next);
    this.say(this.summary(piece));
    this.buttonOf(piece).focus({ preventScroll: true });
  }

  private abandon(): void {
    this.pending = null;
    if (this.step === 'build') this.panel = this.buildPanel(this.choices);
    this.release();
    this.compose();
    if (!motionAllowed()) this.settle();
  }

  private keys(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (event.key === 'Escape' && (this.held || this.pending)) {
      const piece = this.held ?? this.pending?.piece;
      if (this.pending) this.abandon();
      else this.release();
      this.host.sound()?.cue('drop');
      this.say(this.host.words.ui.hint);
      if (piece) this.buttonOf(piece).focus();
      return;
    }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const group = target.closest('.openings, .tray, .note-tabs');
    if (!step || !group) return;
    const all = [...group.querySelectorAll('button')];
    const at = all.indexOf(target as HTMLButtonElement);
    all[(at + step + all.length) % all.length]?.focus();
    if (group.matches('.openings')) this.host.sound()?.cue('hover');
    event.preventDefault();
  }

  /* Texto. */

  private notes(
    choices: Choices,
    explained = explain(this.id, choices, this.host.words),
    interactive = true,
  ): HTMLElement[] {
    const { words } = this.host;
    const { notes } = explained;
    const nothing = words.rooms[this.id].nothing;
    const all: { name: string; gain?: string; cost?: string; concept?: string; best: string }[] =
      notes.length || !nothing ? notes : [nothing];
    const signal = interactive ? (this.notesAbort = this.childSignal(this.notesAbort)).signal : null;
    return all.map((note, index) => {
      const element = this.stamp('note');
      find(element, '[data-name]').textContent = note.name;
      const conceptRow = find<HTMLElement>(element, '.note-concept');
      if (note.concept) {
        find(element, '[data-concept]').textContent = note.concept;
        conceptRow.hidden = false;
      } else {
        conceptRow.hidden = true;
      }
      const facts = find<HTMLElement>(element, '[data-facts]');
      const more = find<HTMLButtonElement>(element, '[data-more]');
      const best = find<HTMLElement>(element, '[data-best]');
      best.textContent = note.best;
      if (note.gain && note.cost) {
        facts.hidden = false;
        find(element, '[data-gain]').textContent = note.gain;
        find(element, '[data-cost]').textContent = note.cost;
        more.hidden = false;
        more.setAttribute('aria-expanded', 'false');
        best.hidden = true;
        if (signal) {
          more.addEventListener(
            'click',
            () => {
              const open = best.hidden;
              best.hidden = !open;
              more.setAttribute('aria-expanded', String(open));
            },
            { signal },
          );
        }
      } else {
        facts.hidden = true;
        more.hidden = true;
        best.hidden = false;
      }
      if (all.length > 1) {
        element.toggleAttribute('data-collapsed', index > 0);
        const heading = find(element, '[data-name]');
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'note-toggle';
        toggle.textContent = note.name;
        toggle.setAttribute('aria-expanded', String(index === 0));
        heading.replaceChildren(toggle);
        if (signal) {
          toggle.addEventListener(
            'click',
            () => {
              const siblings = [...(element.parentElement?.children ?? [])];
              siblings.forEach((sib) => {
                const open = sib === element;
                sib.toggleAttribute('data-collapsed', !open);
                sib
                  .querySelector<HTMLButtonElement>('.note-toggle')
                  ?.setAttribute('aria-expanded', String(open));
              });
            },
            { signal },
          );
        }
      }
      return element;
    });
  }

  /** Os textos mais longos que a sala pode mostrar guardam a altura, invisíveis, no mesmo lugar. */
  private reserve(): void {
    const { words } = this.host;
    const ways = waysOf(this.choices, this.id);
    const explained = ways.map((way) => ({ way, data: explain(this.id, way, words) }));
    const longest = (list: HTMLElement[]) =>
      list.sort((a, b) => (b.textContent?.length ?? 0) - (a.textContent?.length ?? 0)).slice(0, 2);
    const wrap = (parts: HTMLElement[]) => {
      const ghost = document.createElement('div');
      ghost.className = 'reserve';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.append(...parts);
      return ghost;
    };
    this.element.querySelectorAll('.reserve').forEach((ghost) => ghost.remove());
    this.find('.said').append(
      ...longest(
        explained.map(({ way, data }) =>
          wrap(this.verdictLines(way, data.results, panelOf(this.id, way, 'after').strain)),
        ),
      ),
    );
    this.find('.outcome').append(
      ...longest(explained.map(({ way, data }) => wrap(this.notes(way, data, false)))),
    );
  }

  private announceLive(phrase: string): void {
    if (!phrase) return;
    if (this.liveRegion.textContent === phrase) this.liveRegion.textContent = '';
    this.liveRegion.textContent = phrase;
  }

  private announceEvent(phrase: string): void {
    this.write('[data-event]', phrase);
    this.announceLive(phrase);
  }

  private say(phrase: string): void {
    this.hint.textContent = phrase;
    this.announceLive(phrase);
  }

  private write(selector: string, phrase: string): void {
    const element = this.find(selector);
    if (element.textContent !== phrase) element.textContent = phrase;
  }

  private find<T extends HTMLElement = HTMLElement>(selector: string): T {
    return find<T>(this.element, selector);
  }

  private stamp(name: string): HTMLElement {
    const template = find<HTMLTemplateElement>(document, `template[data-stamp='${name}']`);
    return template.content.firstElementChild?.cloneNode(true) as HTMLElement;
  }

  private figure(name: string): Node {
    const template = find<HTMLTemplateElement>(document, `template[data-figure='${name}']`);
    return template.content.cloneNode(true);
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const faceBox = (
  now: { x: number; y: number; width: number; height: number },
  to: Box & { scale: number },
  index: number,
) => {
  const gap = to.count > 1 ? GAP * to.scale : 0;
  const width = (now.width - gap * (to.columns - 1)) / to.columns;
  const lines = to.count / to.columns;
  const height = (now.height - gap * (lines - 1)) / lines;
  return {
    left: now.x - now.width / 2 + (index % to.columns) * (width + gap),
    top: now.y - now.height / 2 + Math.floor(index / to.columns) * (height + gap),
    width,
    height,
  };
};

const paragraph = (phrase: string): HTMLElement => {
  const element = document.createElement('p');
  element.textContent = phrase;
  return element;
};

const line = (phrase: string): HTMLElement => {
  const element = document.createElement('span');
  element.textContent = phrase;
  return element;
};

const position = (element: HTMLElement, spot: { x: number; y: number }, width: number, height: number) => {
  element.style.left = `${spot.x - width / 2}px`;
  element.style.top = `${spot.y - height / 2}px`;
  element.style.width = `${width}px`;
  element.style.height = `${height}px`;
};

const segment = (
  context: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
) => {
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();
};

/** Desenha as vagas de conexão na porta do banco: cheias (ocupadas), vazadas (livres) e barreira se exceder. */
const drawConnections = (
  context: CanvasRenderingContext2D,
  box: { x: number; y: number; width: number; height: number },
  conn: Vitals['connections'],
  stacked: boolean,
  dimmed: boolean,
) => {
  const slots = 10;
  const filled = Math.min(slots, Math.round((conn.used / Math.max(1, conn.limit)) * slots));
  const overflow = conn.asked > conn.limit;
  context.save();
  context.globalAlpha = dimmed ? 0.24 : 1;
  context.lineWidth = 1;
  if (!stacked) {
    const gap = 2;
    const h = Math.max(3, (box.height - gap * (slots - 1)) / slots);
    const w = 5;
    const x = box.x - box.width / 2 - w - 5;
    const top = box.y - box.height / 2;
    for (let i = 0; i < slots; i += 1) {
      const y = top + i * (h + gap);
      if (i < filled) {
        context.fillStyle = tones.mark;
        context.fillRect(x, y, w, h);
      } else {
        context.strokeStyle = tones.line;
        context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }
    }
    if (overflow) {
      context.strokeStyle = tones.mark;
      context.lineWidth = 2;
      segment(context, { x: x - 5, y: top - 2 }, { x: x - 5, y: top + box.height + 2 });
    }
  } else {
    const gap = 2;
    const w = Math.max(3, (box.width - gap * (slots - 1)) / slots);
    const h = 5;
    const left = box.x - box.width / 2;
    const y = box.y + box.height / 2 + 5;
    for (let i = 0; i < slots; i += 1) {
      const x = left + i * (w + gap);
      if (i < filled) {
        context.fillStyle = tones.mark;
        context.fillRect(x, y, w, h);
      } else {
        context.strokeStyle = tones.line;
        context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }
    }
    if (overflow) {
      context.strokeStyle = tones.mark;
      context.lineWidth = 2;
      segment(context, { x: left - 2, y: y + h + 4 }, { x: left + box.width + 2, y: y + h + 4 });
    }
  }
  context.restore();
};

/** O fundo do bloco e as quatro arestas até ele. */
const extrude = (
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  vanish: { x: number; y: number },
) => {
  const back = (x: number, y: number) =>
    [x + (vanish.x - x) * EXTRUDE, y + (vanish.y - y) * EXTRUDE] as const;
  const [x, y] = back(left, top);
  const [right, bottom] = back(left + width, top + height);
  context.beginPath();
  context.rect(x, y, right - x, bottom - y);
  for (const [cx, cy, bx, by] of [
    [left, top, x, y],
    [left + width, top, right, y],
    [left, top + height, x, bottom],
    [left + width, top + height, right, bottom],
  ] as const) {
    context.moveTo(cx, cy);
    context.lineTo(bx, by);
  }
  context.stroke();
};
