import { Exhibit, find, onResize } from '../lib/dom';
import { motionAllowed, onMotionChange, runWhileVisible } from '../lib/motion';
import { BUDGET, TEAM_HOURS, costOf, decode, hoursOf, isComplete, rewind, type Choices } from './rules';
import { after, isRoom, restore, save, type Step, type StopId } from './play';
import type { Closing } from './closing';
import type { Room } from './room';
import type { Sound } from './sound';
import type { Mood } from './score';
import type { PlayText } from './text';
import { Walls, type Pose } from './walls';

/**
 * A noite: a barra que está sempre à mão, o túnel, a câmera entre as paradas e o progresso. Cada parada é um
 * elemento de `Night.astro`; as salas carregam sob demanda em `room.ts`, e 19h58/20h/relatório em `closing.ts`.
 */

const PROGRESS = 'noite';
const OWN_LINK = 'noite-link';
const SOUND = 'som';
/** Botões que não soam como botão: o efeito deles vem por outro caminho, às vezes um instante depois. */
const OWN_SOUND = '[data-sound], [data-enter], [data-next], [data-copy-link], [data-opening-finish]';
/** Duração da câmera, em segundos. */
const TRAVEL = 0.9;
const FULL = { left: 0, top: 0, width: 1, height: 1 };

const read = (storage: () => Storage, key: string): string | null => {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
};
const write = (storage: () => Storage, key: string, value: string): void => {
  try {
    storage().setItem(key, value);
  } catch {
    // Sem armazenamento, vale só enquanto a página estiver aberta.
  }
};
const session = () => sessionStorage;
const local = () => localStorage;

const formatMoney = (thousands: number, lang: PlayText['lang']) =>
  lang === 'pt' ? `R$ ${thousands} mil` : `R$${thousands}k`;

type RoomModule = typeof import('./room');
type ClosingModule = typeof import('./closing');

const isClosingStop = (stop: StopId): stop is 'door' | 'opening' | 'report' =>
  stop === 'door' || stop === 'opening' || stop === 'report';

/** Registra a noite com os textos do idioma da página: só um idioma vai para o navegador. */
export function openNight(words: PlayText): void {
  class FlowNight extends Exhibit {
    private readonly walls = new Walls(find(this, 'canvas.walls'), {
      mouth: FULL,
      far: { left: 0.5, top: 0.46, width: 0, height: 0 },
      marks: 1,
      lines: 1,
    });
    private readonly toggle = find<HTMLButtonElement>(this, '[data-sound]');
    private readonly roomElement = find<HTMLElement>(this, '[data-stop="room"]');
    private readonly board = find<HTMLElement>(this, '.board');
    private readonly ask = find<HTMLDialogElement>(this, '[data-ask]');
    private readonly liveRegion = find<HTMLElement>(this, '[data-live-region]');
    private room: Room | null = null;
    private roomLoad: Promise<RoomModule> | null = null;
    private closing: Closing | null = null;
    private closingLoad: Promise<ClosingModule> | null = null;
    private signal!: AbortSignal;
    private choices: Choices = {};
    private stop: StopId = 'entrance';
    private shared = false;
    private travelling = false;
    /** Veio do convite: o túnel desta página continua o que já tomava a tela. */
    private entering = document.documentElement.hasAttribute('data-entrada');

    private sound: Sound | null = null;
    private soundLoad: Promise<void> | null = null;
    private context: AudioContext | null = null;
    /** O que a pessoa escolheu, e o que de fato toca: ao recarregar, o som espera um gesto. */
    private wanted = read(local, SOUND) === 'ligado';
    private playing = false;
    /** A viagem que começou antes de o módulo de som chegar. */
    private pendingHour = false;
    private pendingMood: Mood = 'calm';
    /** Se o gesto em curso já teve o seu efeito: senão, um botão soa como botão. */
    private cued = false;

    protected start(signal: AbortSignal): void {
      this.signal = signal;
      const click = (selector: string, act: () => void) =>
        this.querySelectorAll(selector).forEach((button) =>
          button.addEventListener('click', act, { signal }),
        );
      click('[data-enter="sound"]', () => void this.hear(true));
      click('[data-enter="silent"]', () => void this.hear(false));
      click('[data-enter]', () => void this.go('machine', 'look'));
      click('[data-again]', () => !this.travelling && this.ask.showModal());
      click('[data-ask-keep]', () => this.ask.close());
      click('[data-ask-wipe]', () => {
        this.ask.close();
        this.restart();
      });
      this.listen(signal);

      if (this.entering) this.arrive();
      this.applyHash(true);
      window.addEventListener('hashchange', () => this.applyHash(false), { signal });
      onResize(this, () => this.measure(), signal);
      onResize(this.board, () => !this.travelling && this.pose(), signal);
      this.measure();
      onMotionChange(() => !motionAllowed() && this.walls.settle(this.poseOf(this.shown)), signal);
      runWhileVisible(
        this,
        (dt) => {
          // Com a pergunta de recomeçar aberta, a noite espera.
          if (this.ask.open) return;
          this.walls.tick(dt);
          if (this.room && !this.room.element.hidden) this.room.tick(dt);
          this.closing?.tick(dt);
        },
        signal,
      );
      signal.addEventListener('abort', () => this.closing?.dispose());
      this.dataset['live'] = '';
    }

    private arrive(): void {
      this.walls.settle({
        mouth: FULL,
        far: { left: 0.5, top: 0.46, width: 0, height: 0 },
        marks: 0,
        lines: 1,
      });
      this.walls.travel(this.poseOf(this.shown), TRAVEL);
      window.setTimeout(() => {
        this.entering = false;
        document.documentElement.removeAttribute('data-entrada');
        if (!this.travelling) this.pose();
      }, TRAVEL * 1500);
    }

    private applyHash(initial: boolean): void {
      const hash = window.location.hash;
      if (hash.startsWith('#n=')) {
        const code = hash.slice(3).trim();
        const decoded = code ? decode(code) : null;
        if (decoded && isComplete(decoded)) {
          this.choices = decoded;
          this.shared = read(session, OWN_LINK) !== code;
          void this.go('report', 'result', true);
          return;
        }
        this.clearHash();
        write(session, PROGRESS, '');
        if (initial) this.pose();
        else void this.go('entrance', 'look', true);
        return;
      }
      if (!initial) return;
      const saved = restore(read(session, PROGRESS));
      if (saved && saved.stop !== 'entrance') {
        this.choices = saved.choices;
        void this.go(saved.stop, saved.step, true);
      } else this.pose();
    }

    private clearHash(): void {
      if (window.location.hash.startsWith('#n=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }

    /** Do zero: esquece as escolhas, o progresso e o link, e volta à entrada. */
    private restart(): void {
      this.shared = false;
      this.choices = {};
      this.clearHash();
      write(session, PROGRESS, '');
      write(session, OWN_LINK, '');
      void this.go('entrance', 'look');
    }

    private async loadClosing(): Promise<Closing> {
      const mod = await (this.closingLoad ??= import('./closing'));
      if (!this.closing) {
        this.closing = new mod.Closing(
          this,
          {
            words,
            sound: () => (this.playing ? this.sound : null),
            mood: (mood) => this.mood(mood),
            preview: (choices) => this.keep(choices, 'build'),
            openSales: (choices) => {
              this.choices = choices;
              this.shared = false;
              void this.go('opening', 'look');
            },
            toReport: () => {
              this.shared = false;
              void this.go('report', 'result');
            },
            backTo: (room) => {
              this.shared = false;
              this.clearHash();
              void this.go(room, room === 'door' ? 'look' : 'build');
            },
            restart: () => this.restart(),
            copied: (code) => {
              write(session, OWN_LINK, code);
            },
            announce: (text) => {
              this.liveRegion.textContent = '';
              requestAnimationFrame(() => {
                this.liveRegion.textContent = text;
              });
            },
          },
          this.signal,
        );
      }
      return this.closing;
    }

    private async loadRoom(): Promise<RoomModule> {
      const mod = await (this.roomLoad ??= import('./room'));
      if (!this.room) {
        this.room = new mod.Room(
          this.roomElement,
          {
            words,
            sound: () => (this.playing ? this.sound : null),
            mood: (mood) => this.mood(mood),
            changed: (choices, step) => {
              this.keep(choices, step);
              if (!this.travelling) requestAnimationFrame(() => !this.travelling && this.pose());
            },
            next: () => void this.go(after(this.stop), 'look'),
          },
          this.signal,
        );
      }
      return mod;
    }

    /* Paradas. */

    private get shown(): HTMLElement {
      return find(this, `[data-stop="${this.partOf(this.stop)}"]`);
    }

    /** As salas (14h–19h) dividem um elemento; entrada, 19h58, 20h e relatório têm paradas próprias. */
    private partOf(stop: StopId): string {
      return stop === 'entrance' || isClosingStop(stop) ? stop : 'room';
    }

    private async go(stop: StopId, step: Step, instant = false): Promise<void> {
      if (this.travelling) return;
      const from = this.shown;
      const closing = isClosingStop(stop) ? await this.loadClosing() : null;
      if (stop !== 'entrance' && !closing) await this.loadRoom();
      if (this.travelling) return;
      this.stop = stop;
      const to = this.shown;
      const moving = motionAllowed() && !instant;
      const part = this.partOf(stop);
      // A mesma sala em outra hora: o que saiu fica para trás como uma cópia sem vida.
      const past = from === to && moving ? (from.cloneNode(true) as HTMLElement) : from;
      if (past !== from) {
        past.removeAttribute('data-stop');
        past.dataset['leaving'] = '';
        past.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
        from.before(past);
      }
      to.hidden = false;
      if (stop === 'door' && closing) {
        this.choices = rewind(this.choices, 'door');
        closing.openDoor(this.choices);
      } else if (stop === 'opening' && closing) {
        await closing.openOpening(this.choices);
      } else if (stop === 'report' && closing) {
        await closing.openReport(this.choices, this.shared);
      } else if (isRoom(stop)) {
        this.choices = rewind(this.choices, stop);
        this.room?.open(stop, this.choices, step);
      } else if (stop === 'entrance') {
        this.closing?.stopOpening();
      }
      const updateBar = () => {
        this.dataset['at'] = part;
        this.keep(this.choices, step);
      };
      if (!moving) updateBar();
      const pose = this.poseOf(to);
      if (moving) {
        this.entering = false;
        this.travelling = true;
        past.inert = true;
        to.inert = true;
        // Deixa o layout preparado da sala assentar antes de disparar a câmera (evita tarefa longa no voo).
        await new Promise<void>((done) => requestAnimationFrame(() => done()));
        this.walls.travel(pose, TRAVEL);
        // Abrir as vendas já tem o seu som.
        if (stop !== 'opening') {
          if (this.playing && this.sound) this.sound.cue('hour');
          else this.pendingHour = this.wanted;
        }
        const timer = window.setTimeout(updateBar, Math.round(TRAVEL * 400));
        await this.fly(past, to);
        clearTimeout(timer);
        updateBar();
        this.walls.settle(pose);
        past.inert = false;
        to.inert = false;
        this.travelling = false;
      } else this.rest(pose);
      if (past !== from) past.remove();
      if (from !== to) from.hidden = true;
      if (!instant) find<HTMLElement>(to, 'h1').focus({ preventScroll: true });
      if (to !== this.roomElement && !isClosingStop(stop)) this.mood('calm');
    }

    private mood(mood: Mood): void {
      this.pendingMood = mood;
      if (this.playing) this.sound?.mood(mood);
    }

    /** O que ficou para trás passa por quem anda; a próxima parada vem do fundo. */
    private async fly(from: HTMLElement, to: HTMLElement): Promise<void> {
      const duration = TRAVEL * 1000;
      // Um de cada vez: no meio só existe o túnel, e dois textos nunca se cruzam.
      const leaving = from.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: 'translateZ(420px)', opacity: 0 },
        ],
        { duration: duration * 0.36, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'both' },
      );
      const arriving = to.animate(
        [
          { transform: 'translateZ(-900px)', opacity: 0 },
          { opacity: 1, offset: 0.7 },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: duration * 0.6,
          delay: duration * 0.4,
          easing: 'cubic-bezier(0.2, 0.6, 0.2, 1)',
          fill: 'both',
        },
      );
      await Promise.all([leaving.finished, arriving.finished]).catch(() => null);
      leaving.cancel();
      arriving.cancel();
    }

    private poseOf(element: HTMLElement): Pose {
      const whole = this.getBoundingClientRect();
      if (!whole.width || !whole.height)
        return { mouth: FULL, far: { left: 0.5, top: 0.46, width: 0, height: 0 }, marks: 1, lines: 1 };
      const share = (box: DOMRect) => ({
        left: (box.left - whole.left) / whole.width,
        top: (box.top - whole.top) / whole.height,
        width: box.width / whole.width,
        height: box.height / whole.height,
      });
      if (element === this.roomElement && this.room)
        return {
          mouth: share(this.room.frame),
          far: { left: this.room.vanish.x, top: this.room.vanish.y, width: 0, height: 0 },
          marks: 0,
          lines: 0.42,
        };
      const plate = element.querySelector<HTMLElement>('.plate');
      if (!plate)
        return { mouth: FULL, far: { left: 0.5, top: 0.46, width: 0, height: 0 }, marks: 0, lines: 0.28 };
      return { mouth: FULL, far: share(plate.getBoundingClientRect()), marks: 1, lines: 1 };
    }

    private pose(): void {
      this.rest(this.poseOf(this.shown));
    }

    private rest(pose: Pose): void {
      if (this.entering) this.walls.aim(pose);
      else this.walls.settle(pose);
    }

    private measure(): void {
      const { width, height } = this.getBoundingClientRect();
      this.walls.resize(width, height);
      if (!this.travelling) this.pose();
    }

    /* Barra e progresso. */

    private keep(choices: Choices, step: Step): void {
      this.choices = choices;
      const { stop } = this;
      write(session, PROGRESS, stop === 'entrance' ? '' : save({ stop, step, choices }));
      const left = TEAM_HOURS - hoursOf(choices);
      this.tell('[data-money]', formatMoney(BUDGET - costOf(choices), words.lang));
      const hoursElement = find<HTMLElement>(this, '[data-hours]');
      this.tell('[data-hours]', words.ui.hours(left));
      hoursElement.toggleAttribute('data-over', left < 0);
      if (left < 0) {
        const over = words.labels.over(-left);
        hoursElement.title = over;
        hoursElement.setAttribute('aria-label', over);
      } else {
        hoursElement.removeAttribute('title');
        hoursElement.removeAttribute('aria-label');
      }
      this.querySelectorAll<HTMLElement>('[data-place]').forEach((place) => {
        const here = place.dataset['place'] === stop;
        if (here) place.setAttribute('aria-current', 'step');
        else place.removeAttribute('aria-current');
      });
    }

    /** O número que muda destaca brevemente sem apagar o valor novo. */
    private tell(selector: string, value: string): void {
      const element = find<HTMLElement>(this, selector);
      const changed = element.textContent !== '' && element.textContent !== value;
      if (element.textContent === value) return;
      element.textContent = value;
      if (changed && motionAllowed())
        element.animate(
          [
            { textDecorationLine: 'underline', textUnderlineOffset: '4px', transform: 'translateY(-2px)' },
            { textDecorationLine: 'underline', textUnderlineOffset: '4px', transform: 'translateY(0)' },
          ],
          { duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
        );
    }

    /* Som. */

    private setSoundUi(on: boolean): void {
      this.toggle.dataset['on'] = String(on);
      find(this.toggle, 'span').textContent = words.ui.sound[on ? 'off' : 'on'];
    }

    private listen(signal: AbortSignal): void {
      this.toggle.addEventListener('click', () => void this.hear(!this.playing), { signal });
      const wake = (event: Event) => {
        if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
        const own =
          event.target instanceof Element ? event.target.closest('[data-sound], [data-enter]') : null;
        if (this.wanted && !this.playing && !own) void this.hear(true);
      };
      // Um toque de botão para o que não tem efeito próprio.
      this.addEventListener('click', () => (this.cued = false), { capture: true, signal });
      this.addEventListener(
        'click',
        (event) => {
          const button = (event.target as Element).closest('button, summary');
          if (this.playing && !this.cued && button && !button.matches(OWN_SOUND)) this.sound?.cue('click');
        },
        { signal },
      );
      this.addEventListener(
        'pointerover',
        (event) => {
          const opening = (event.target as Element).closest('.opening');
          if (
            this.playing &&
            event.pointerType === 'mouse' &&
            opening &&
            !opening.contains(event.relatedTarget as Node | null)
          )
            this.sound?.cue('hover');
        },
        { signal },
      );
      document.addEventListener('click', wake, { signal });
      document.addEventListener('keydown', wake, { signal });
      document.addEventListener(
        'visibilitychange',
        () => {
          if (this.playing) void this.sound?.toggle(!document.hidden);
        },
        { signal },
      );
      signal.addEventListener('abort', () => {
        this.sound?.dispose();
        void this.context?.close().catch(() => null);
      });
    }

    private async hear(on: boolean): Promise<void> {
      this.wanted = on;
      write(local, SOUND, on ? 'ligado' : 'desligado');
      if (!on) {
        if (this.playing) this.sound?.cue('off');
        this.playing = false;
        this.pendingHour = false;
        this.setSoundUi(false);
        await this.sound?.toggle(false);
        return;
      }
      try {
        if (!this.context) this.context = new AudioContext();
        await this.context.resume();
      } catch {
        this.playing = false;
        this.pendingHour = false;
        this.setSoundUi(false);
        return;
      }
      if (!this.wanted || this.context.state === 'closed') return;
      this.playing = true;
      this.setSoundUi(true);
      if (!this.sound) {
        const context = this.context;
        await (this.soundLoad ??= import('./sound')
          .then(({ Sound: Synth }) => {
            if (context.state === 'closed') return;
            this.sound = new Synth(context, (cue) => {
              this.cued = true;
              this.dispatchEvent(new CustomEvent('night-cue', { detail: cue, bubbles: true }));
            });
          })
          .catch(() => {
            this.soundLoad = null;
          }));
      }
      if (!this.sound) return;
      if (this.playing && !document.hidden) {
        const ok = await this.sound.toggle(true);
        if (!ok) {
          this.playing = false;
          this.setSoundUi(false);
          return;
        }
        this.sound.mood(this.pendingMood);
        this.sound.cue('on');
        if (this.pendingHour) {
          this.pendingHour = false;
          this.sound.cue('hour');
        }
      } else {
        await this.sound.toggle(false);
      }
    }
  }

  customElements.define('flow-night', FlowNight);
}
