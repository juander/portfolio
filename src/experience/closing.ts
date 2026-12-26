import { find } from '../lib/dom';
import { motionAllowed, onMotionChange } from '../lib/motion';
import { closingCopy } from './closing-copy';
import { keyMomentsOf, timelineOf, type OpeningTimeline, type TimelineStep } from './closing-model';
import { ClosingScene } from './closing-scene';
import { errorsOf, sayEnd, sayEvent, soldOf, type Said } from './closing-words';
import {
  CROWD,
  FORECAST,
  SEATS,
  TEAM_HOURS,
  hoursOf,
  place,
  prices,
  regretOf,
  reportOf,
  sceneOf,
  type Cause,
  type Choices,
  type PieceId,
  type Report,
  type RoomId,
} from './model';
import { renderReport } from './report';
import { figureOf } from './scene';
import type { Sound } from './sound';
import { moodOf, nightCue, type Mood } from './score';
import { clock, count, describe, money, timeOf, type NightText, type PlayText } from './text';

export interface ClosingHost {
  words: PlayText;
  sound: () => Sound | null;
  mood: (mood: Mood) => void;
  preview: (choices: Choices) => void;
  openSales: (choices: Choices) => void;
  toReport: () => void;
  backTo: (room: RoomId) => void;
  restart: () => void;
  copied: (code: string) => void;
  announce: (text: string) => void;
}

/**
 * Controla as três paradas finais da Sala de guerra: 19h58 (`door`), 20h (`opening`) e relatório (`report`).
 * Carregado sob demanda por `element.ts` para manter a entrada abaixo de 30 KB comprimidos.
 */
export class Closing {
  private readonly doorEl: HTMLElement;
  private readonly openingEl: HTMLElement;
  private readonly reportEl: HTMLElement;
  private readonly scene: ClosingScene;
  private readonly figures: Record<string, HTMLTemplateElement>;

  private fullWords: NightText | null = null;
  private fullWordsLoad: Promise<NightText> | null = null;
  private doorAbort: AbortController | null = null;
  private openingAbort: AbortController | null = null;
  private reportAbort: AbortController | null = null;

  private selectedDoor: PieceId | null = null;
  private doorBase: Choices = {};

  private running = false;
  private finished = false;
  private timeline: OpeningTimeline | null = null;
  private reportData: Report | null = null;
  private openingChoices: Choices = {};
  private regretted: (cause: Cause) => boolean = () => false;
  /** A câmera está parada no ponto que cedeu. */
  private frozen = false;
  /** A pessoa disse que leu a queda. */
  private read = false;
  private stepIndex = 0;
  private stepElapsed = 0;

  constructor(
    root: HTMLElement,
    private readonly host: ClosingHost,
    signal: AbortSignal,
  ) {
    this.doorEl = find(root, '[data-stop="door"]');
    this.openingEl = find(root, '[data-stop="opening"]');
    this.reportEl = find(root, '[data-stop="report"]');
    this.scene = new ClosingScene(find(this.openingEl, '.opening-board'), root, host.words, signal);
    this.figures = Object.fromEntries(
      [...root.querySelectorAll<HTMLTemplateElement>('template[data-figure]')].map((tpl) => [
        tpl.dataset['figure'] ?? '',
        tpl,
      ]),
    );

    onMotionChange(() => {
      if (!this.openingEl.hidden && this.timeline && this.reportData) {
        this.renderOpeningMode();
      }
    }, signal);
  }

  /** Carrega os textos completos do relatório apenas para o idioma ativo. */
  private async loadFullWords(): Promise<NightText> {
    if (this.fullWords) return this.fullWords;
    this.fullWordsLoad ??=
      this.host.words.lang === 'pt' ? import('./pt').then((m) => m.pt) : import('./en').then((m) => m.en);
    this.fullWords = await this.fullWordsLoad;
    return this.fullWords;
  }

  /* 1. Parada das 19h58 (`door`): decisão sem teste e sem cronômetro. */

  openDoor(choices: Choices): void {
    this.stopOpening();
    this.doorAbort?.abort();
    this.doorAbort = new AbortController();
    const { signal } = this.doorAbort;
    const { words } = this.host;
    const copy = closingCopy[words.lang].door;

    // Base sem a decisão das 19h58 para permitir escolher ou trocar livremente.
    const base: Choices = { ...choices };
    delete (base as Record<string, unknown>)['door'];
    this.doorBase = base;
    this.selectedDoor = choices.door?.[0] ?? null;

    const info = describe('door', base, words);
    const scene = sceneOf('door', base);

    find(this.doorEl, '[data-door-hour]').textContent = timeOf('door', words.lang);
    find(this.doorEl, '[data-door-name]').textContent = info.title;
    find(this.doorEl, '[data-door-situation]').textContent = info.situation;
    find(this.doorEl, '[data-door-message]').textContent = info.message;
    find(this.doorEl, '[data-door-forecast-label]').textContent = copy.forecast;
    find(this.doorEl, '[data-door-forecast-value]').textContent = words.ui.perSecond(
      count(FORECAST, words.lang),
    );
    find(this.doorEl, '[data-door-arriving-label]').textContent = copy.arriving;
    find(this.doorEl, '[data-door-arriving-value]').textContent = words.ui.perSecond(
      count(FORECAST * CROWD, words.lang),
    );
    find(this.doorEl, '[data-door-notice]').textContent = copy.noTest;

    const confirmBtn = find<HTMLButtonElement>(this.doorEl, '[data-door-open]');
    confirmBtn.textContent = words.labels.open;

    const statusEl = find(this.doorEl, '[data-door-status]');
    const list = find(this.doorEl, '[data-door-options]');
    list.replaceChildren();

    const buttons: HTMLButtonElement[] = [];

    const syncSelection = () => {
      const chosen = this.selectedDoor;
      for (const btn of buttons) {
        const piece = btn.dataset['doorPiece'] as PieceId;
        btn.setAttribute('aria-pressed', String(piece === chosen));
      }
      confirmBtn.disabled = !chosen;
      this.doorEl.toggleAttribute('data-chosen', Boolean(chosen));
      statusEl.classList.toggle('sr-only', !chosen);
      if (chosen) {
        const next = place(this.doorBase, 'door', chosen);
        if (typeof next !== 'string') {
          this.host.preview(next);
          statusEl.textContent = copy.selected(words.pieces[chosen].name);
        }
      } else {
        this.host.preview(this.doorBase);
        statusEl.textContent = copy.pickOne;
      }
    };

    for (const { piece, refusal } of scene.options) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'door-option';
      btn.dataset['doorPiece'] = piece;
      btn.setAttribute('aria-pressed', String(this.selectedDoor === piece));
      if (refusal) {
        btn.setAttribute('aria-disabled', 'true');
        btn.dataset['refused'] = refusal;
      }

      const fig = document.createElement('span');
      fig.className = 'door-figure';
      fig.setAttribute('aria-hidden', 'true');
      const tpl = this.figures[figureOf[piece]];
      if (tpl) fig.append(tpl.content.cloneNode(true));

      const body = document.createElement('span');
      body.className = 'door-option-body';
      const title = document.createElement('strong');
      title.textContent = words.pieces[piece].name;
      const promise = document.createElement('span');
      promise.className = 'door-promise';
      promise.textContent = words.pieces[piece].promise;

      const meta = document.createElement('span');
      meta.className = 'door-meta';
      const { cost, hours } = prices[piece];
      const price = cost > 0 ? money(cost, words.lang) : copy.free;
      const over = hoursOf(base) + hours - TEAM_HOURS;
      meta.textContent = refusal
        ? words.refusals[refusal]
        : hours
          ? `${price}, ${copy.hours(hours, over)}`
          : price;

      body.append(title, promise, meta);
      btn.append(fig, body);

      btn.addEventListener(
        'click',
        () => {
          if (refusal) {
            this.host.sound()?.cue('blocked');
            statusEl.textContent = words.refusals[refusal];
            this.host.announce(words.refusals[refusal]);
            return;
          }
          this.selectedDoor = piece;
          this.host.sound()?.cue('fit', 0);
          syncSelection();
          this.host.announce(copy.selected(words.pieces[piece].name));
        },
        { signal },
      );

      buttons.push(btn);
      li.append(btn);
      list.append(li);
    }

    confirmBtn.addEventListener(
      'click',
      () => {
        if (!this.selectedDoor) {
          statusEl.textContent = copy.pickOne;
          this.host.announce(copy.pickOne);
          return;
        }
        const next = place(this.doorBase, 'door', this.selectedDoor);
        if (typeof next === 'string') {
          statusEl.textContent = words.refusals[next];
          this.host.announce(words.refusals[next]);
          return;
        }
        if (motionAllowed()) this.host.sound()?.cue('test');
        this.host.openSales(next);
      },
      { signal },
    );

    syncSelection();
    this.host.mood('calm');
  }

  /* 2. Simulação das 20h (`opening`): minuto a minuto com eventos em foco. */

  async openOpening(choices: Choices): Promise<void> {
    this.stopOpening();
    this.openingAbort = new AbortController();
    const { signal } = this.openingAbort;

    const full = await this.loadFullWords();
    if (signal.aborted) return;

    this.openingChoices = choices;
    const report = reportOf(choices);
    const timeline = timelineOf(choices, report);
    this.reportData = report;
    this.regretted = regretOf(choices);
    this.frozen = false;
    this.timeline = timeline;
    this.stepIndex = 0;
    this.stepElapsed = 0;
    this.finished = false;

    const copy = closingCopy[full.lang].opening;
    this.openingEl.dataset['outcome'] = report.outcome;
    delete this.openingEl.dataset['ended'];

    find(this.openingEl, '[data-opening-title]').textContent = copy.title;
    find(this.openingEl, '[data-opening-sold-label]').textContent = copy.sold;
    find(this.openingEl, '[data-opening-queue-label]').textContent = copy.queue;
    find(this.openingEl, '[data-opening-errors-label]').textContent = copy.errors;
    find(this.openingEl, '[data-opening-total]').textContent = copy.ofSeats(count(SEATS, full.lang));

    const skipBtn = find<HTMLButtonElement>(this.openingEl, '[data-opening-skip]');
    skipBtn.textContent = copy.skip;
    skipBtn.hidden = false;
    find(this.openingEl, '[data-opening-caption]').textContent = '';
    skipBtn.addEventListener(
      'click',
      () => {
        if (this.waiting) {
          this.host.sound()?.cue('ack');
          this.read = true;
          return;
        }
        this.stopOpening();
        this.host.toReport();
      },
      { signal },
    );

    const finishBtn = find<HTMLButtonElement>(this.openingEl, '[data-opening-finish]');
    finishBtn.textContent = copy.seeReport;
    finishBtn.hidden = true;
    finishBtn.addEventListener(
      'click',
      () => {
        this.stopOpening();
        this.host.toReport();
      },
      { signal },
    );

    this.scene.mount(choices);
    this.renderOpeningMode();
  }

  private renderOpeningMode(): void {
    const timeline = this.timeline;
    const report = this.reportData;
    const full = this.fullWords;
    if (!timeline || !report || !full) return;

    const copy = closingCopy[full.lang].opening;
    const stillBox = find<HTMLElement>(this.openingEl, '[data-opening-still]');
    const boardBox = find<HTMLElement>(this.openingEl, '.opening-board');
    const finishBtn = find<HTMLButtonElement>(this.openingEl, '[data-opening-finish]');
    const caption = find<HTMLElement>(this.openingEl, '[data-opening-caption]');

    if (!motionAllowed()) {
      // Movimento reduzido ou pausado: linha do tempo parada com a mesma informação.
      this.running = false;
      this.finished = true;
      this.openingEl.dataset['still'] = '';
      this.openingEl.dataset['ended'] = report.outcome;
      stillBox.hidden = false;
      boardBox.hidden = false;
      finishBtn.hidden = false;
      const skipBtn = find(this.openingEl, '[data-opening-skip]');
      skipBtn.textContent = copy.skip;
      skipBtn.classList.add('quiet');

      find(stillBox, '[data-still-intro]').textContent = copy.stillIntro;
      const list = find(stillBox, '[data-still-list]');
      list.replaceChildren();

      const moments = keyMomentsOf(timeline, report);
      for (const step of moments) {
        const li = document.createElement('li');
        if (step.event) li.dataset['severity'] = step.event.severity;
        const time = document.createElement('span');
        time.className = 's-time';
        time.textContent = clock(step.minute.minute, full.lang);

        const text = document.createElement('span');
        text.className = 's-desc';
        const callout = this.said(step, full);
        if (callout) {
          const b = document.createElement('strong');
          b.textContent = callout.head;
          text.append(b, ` — ${callout.body}`);
        } else if (step.minute.minute === 0) {
          text.textContent = copy.startEvent;
        } else if (this.sellsOut(step)) {
          text.textContent = copy.soldOutEvent;
        } else {
          text.textContent = copy.endEvent;
        }

        const nums = document.createElement('span');
        nums.className = 's-nums';
        nums.textContent = `${count(step.minute.sold, full.lang)} ${copy.sold.toLowerCase()}, ${errorsOf(step.minute)} ${copy.errors.toLowerCase()}`;

        li.append(time, text, nums);
        list.append(li);
      }

      // Mostra o estado final parado no desenho, com o ponto que cedeu marcado.
      const lastStep = timeline.steps.at(-1);
      if (lastStep) {
        this.updateHud(lastStep, full);
        this.scene.show(lastStep, null);
        this.freeze(full);
      }
      caption.textContent = sayEnd(report, timeline.collapseMinute, full);
      this.host.mood('calm');
      this.host.sound()?.cue(report.outcome);
      return;
    }

    // Modo animado: percorre minuto a minuto.
    delete this.openingEl.dataset['still'];
    stillBox.hidden = true;
    boardBox.hidden = false;
    this.running = true;
    this.finished = false;
    this.stepIndex = 0;
    this.stepElapsed = 0;
    finishBtn.hidden = true;
    const first = timeline.steps[0];
    if (first) this.applyOpeningStep(first, full);
  }

  private said(step: TimelineStep, full: NightText): Said | null {
    return step.event && this.reportData
      ? sayEvent(step.event, step.minute, this.openingChoices, this.reportData, this.regretted, full)
      : null;
  }

  /** O minuto em que o relatório diz que esgotou: vendido, e não só reservado. */
  private sellsOut(step: TimelineStep): boolean {
    const report = this.reportData;
    return report?.soldOutAt === step.minute.minute && report.locked < 1;
  }

  /** Aproxima a câmera do ponto que cedeu, se a noite caiu. */
  private freeze(full: NightText): Said | null {
    const { timeline, reportData: report } = this;
    if (timeline?.collapseMinute == null || !timeline.collapseNode || !report?.gaveWay) return null;
    const { gaveWay } = report;
    const said = {
      head: closingCopy[full.lang].opening.events.collapseHead,
      body: full.causes[gaveWay.id](gaveWay, this.regretted(gaveWay)),
    };
    this.scene.freezeAt(timeline.collapseNode, said.head, said.body);
    this.frozen = true;
    return said;
  }

  private updateHud(step: TimelineStep, full: NightText): void {
    const { minute } = step;
    find(this.openingEl, '[data-opening-clock]').textContent = clock(minute.minute, full.lang);
    find(this.openingEl, '[data-opening-sold]').textContent = soldOf(minute, full.lang);
    const queueValue = minute.processing > minute.vitals.queue ? minute.processing : minute.vitals.queue;
    find(this.openingEl, '[data-opening-queue]').textContent = count(queueValue, full.lang);

    find(this.openingEl, '[data-opening-errors]').textContent = errorsOf(minute);
    find(this.openingEl, '[data-opening-errors-box]').toggleAttribute(
      'data-alert',
      minute.vitals.errors >= 0.1,
    );

    const fill = find<HTMLElement>(this.openingEl, '[data-opening-bar]');
    const ratio = Math.max(0, Math.min(1, minute.sold / SEATS));
    fill.style.setProperty('--sold', ratio.toFixed(4));
  }

  private applyOpeningStep(step: TimelineStep, full: NightText): void {
    this.updateHud(step, full);
    const caption = find<HTMLElement>(this.openingEl, '[data-opening-caption]');
    const callout = this.said(step, full);
    if (this.frozen) this.scene.release();
    this.frozen = false;
    this.scene.show(step, callout);

    if (callout) {
      caption.textContent = `${clock(step.minute.minute, full.lang)} — ${callout.head}. ${callout.body}`;
      this.host.announce(`${clock(step.minute.minute, full.lang)}: ${callout.head}`);
    } else if (this.sellsOut(step)) {
      caption.textContent = `${clock(step.minute.minute, full.lang)} — ${closingCopy[full.lang].opening.soldOutEvent}`;
    }

    const strained = step.minute.vitals.errors >= 0.12;
    const crowding = Math.min(1, step.minute.rps / (FORECAST * CROWD));
    const cue = step.event && nightCue(step.event.kind, step.event.severity);
    const strain = step.minute.strain ?? (strained ? 'errors' : null);
    this.host.mood(cue === 'recover' || cue === 'outage' ? cue : moodOf(true, crowding, strain));
    if (cue) this.host.sound()?.cue(cue);

    // No ponto que cedeu a câmera e o relógio param até a pessoa dizer que leu. Depois a noite segue.
    this.read = false;
    if (step.event?.kind === 'collapse') this.freeze(full);
    const copy = closingCopy[full.lang].opening;
    const skipBtn = find<HTMLButtonElement>(this.openingEl, '[data-opening-skip]');
    skipBtn.textContent = this.frozen ? copy.goOn : copy.skip;
    skipBtn.classList.toggle('quiet', !this.frozen);
  }

  private finishOpening(full: NightText): void {
    this.running = false;
    this.finished = true;
    const outcome = this.reportData?.outcome ?? 'held';
    this.openingEl.dataset['ended'] = outcome;
    const copy = closingCopy[full.lang].opening;
    const ending = this.reportData
      ? sayEnd(this.reportData, this.timeline?.collapseMinute ?? null, full)
      : copy.endEvent;
    find(this.openingEl, '[data-opening-caption]').textContent = ending;
    this.freeze(full);
    const finishBtn = find<HTMLButtonElement>(this.openingEl, '[data-opening-finish]');
    finishBtn.hidden = false;
    const skipBtn = find<HTMLButtonElement>(this.openingEl, '[data-opening-skip]');
    const hadFocus = document.activeElement === skipBtn;
    skipBtn.hidden = true;
    if (hadFocus) finishBtn.focus({ preventScroll: true });
    this.host.mood(outcome === 'held' ? 'recover' : 'calm');
    this.host.sound()?.cue(outcome);
    this.host.announce(ending);
  }

  /** A queda na tela, à espera da leitura: o relógio só segue com o clique. */
  private get waiting(): boolean {
    return this.running && !this.finished && this.frozen;
  }

  /** Avança o relógio das 20h e as marcas no canvas. */
  tick(dt: number): void {
    if (this.openingEl.hidden) return;
    this.scene.tick(dt);
    if (!this.running || this.finished || !this.timeline || !this.fullWords) return;

    const current = this.timeline.steps[this.stepIndex];
    if (!current) return;
    this.stepElapsed += dt;
    if (this.waiting ? this.read : this.stepElapsed >= current.seconds) {
      this.stepElapsed = this.waiting ? 0 : this.stepElapsed - current.seconds;
      this.stepIndex += 1;
      const next = this.timeline.steps[this.stepIndex];
      if (next) {
        this.applyOpeningStep(next, this.fullWords);
      } else {
        this.finishOpening(this.fullWords);
      }
    }
  }

  stopOpening(): void {
    this.running = false;
    this.openingAbort?.abort();
    this.openingAbort = null;
  }

  /* 3. Relatório da noite (`report`). */

  async openReport(choices: Choices, shared: boolean): Promise<void> {
    this.stopOpening();
    this.reportAbort?.abort();
    this.reportAbort = new AbortController();
    const { signal } = this.reportAbort;

    const full = await this.loadFullWords();
    if (signal.aborted) return;

    renderReport(
      this.reportEl,
      choices,
      full,
      shared,
      {
        onBackTo: (room) => this.host.backTo(room),
        onRestart: () => this.host.restart(),
        onCopied: (code) => {
          this.host.sound()?.cue('copy');
          this.host.copied(code);
        },
        announce: (text) => this.host.announce(text),
      },
      signal,
    );
    this.host.mood('calm');
  }

  dispose(): void {
    this.doorAbort?.abort();
    this.openingAbort?.abort();
    this.reportAbort?.abort();
  }
}
