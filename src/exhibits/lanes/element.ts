import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange, runWhileVisible } from '../../lib/motion';
import { reveal } from '../hook';
import { SLOTS, YOURS } from './model';
import { text, view, type Seen } from './text';

/** Segundos da fila por segundo de tela. */
const SPEED = 16;

class FlowLanes extends Exhibit {
  private readonly check = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly slider = find<HTMLInputElement>(this, '[type="range"]');
  private readonly slots = [...this.querySelectorAll<HTMLElement>('.slot')];
  private readonly tasks = [...this.querySelectorAll<HTMLElement>('.task')];
  private readonly queued = [...this.querySelectorAll<HTMLElement>('.queue i')];
  private readonly you = find<HTMLElement>(this, '.you');
  private readonly columns = {
    single: [...this.querySelectorAll<HTMLElement>('[data-column="single"]')],
    split: [...this.querySelectorAll<HTMLElement>('[data-column="split"]')],
  };
  private readonly splitTitle = find<HTMLElement>(this, '.split-title');
  private readonly verdict = find<HTMLElement>(this, '.caption');
  private readonly extra = find<HTMLElement>(this, '.extra');
  private readonly hook = find<HTMLElement>(this, '.hook');
  private reserved = 0;
  private clock: number | null = null;
  private running = false;
  private seen: Seen = {};

  protected start(signal: AbortSignal): void {
    find(this, '[data-run]').addEventListener(
      'click',
      () => {
        this.running = motionAllowed();
        this.clock = this.running ? 0 : view(this.reserved, null, this.seen, this.locale).end;
        this.show();
      },
      { signal },
    );
    const change = () => {
      this.running = false;
      this.clock = null;
      this.reserved = this.check.checked ? 1 : 0;
      this.slider.value = String(this.reserved);
      this.show();
    };
    this.check.addEventListener('change', change, { signal });
    // O ajuste só aparece no fim: mexer nele mostra direto o resultado.
    this.slider.addEventListener(
      'input',
      () => {
        this.running = false;
        this.reserved = this.slider.valueAsNumber;
        this.check.checked = this.reserved > 0;
        this.clock = view(this.reserved, null, this.seen, this.locale).end;
        this.show();
      },
      { signal },
    );
    // O navegador pode restaurar a caixa ao voltar para a página.
    change();
    runWhileVisible(
      this,
      (dt) => {
        if (!this.running || this.clock === null) return;
        this.clock += dt * SPEED;
        this.show();
      },
      signal,
    );
    onMotionChange(() => {
      if (motionAllowed() || !this.running) return;
      this.clock = view(this.reserved, null, this.seen, this.locale).end;
      this.show();
    }, signal);
  }

  private show(): void {
    const screen = view(this.reserved, this.clock, this.seen, this.locale);
    if (screen.done) {
      this.running = false;
      if (this.reserved === 0) this.seen.single = true;
      else this.seen.split = this.reserved;
    }
    this.dataset['damaged'] = String(screen.damaged);
    this.slots.forEach((slot, index) => {
      slot.dataset['reserved'] = String(index >= SLOTS - this.reserved);
    });
    screen.tasks.forEach(({ slot, start, length, started }, index) => {
      const task = this.tasks[index];
      if (!task) return;
      task.style.setProperty('--slot', String(slot));
      task.style.setProperty('--start', String(start));
      task.style.setProperty('--length', String(length));
      task.dataset['started'] = String(length > 0);
      const place = this.queued[index];
      if (place) place.dataset['gone'] = String(started);
    });
    const yours = screen.tasks[YOURS];
    this.you.style.setProperty('--slot', String(yours?.slot));
    this.you.style.setProperty('--start', String(yours?.start));
    this.you.dataset['started'] = String(yours?.started);
    (['single', 'split'] as const).forEach((side) =>
      this.columns[side].forEach((cell, index) => (cell.textContent = screen[side][index] ?? '')),
    );
    this.splitTitle.textContent = screen.splitTitle;
    if (this.verdict.textContent !== screen.verdict) this.verdict.textContent = screen.verdict;
    this.slider.setAttribute('aria-valuetext', text[this.locale].value(this.reserved));
    // Aberto, o ajuste fica: ele não pode sumir de baixo de quem o usa.
    if (screen.named) reveal(this.extra, true);
    reveal(this.hook, screen.named);
  }
}

customElements.define('flow-lanes', FlowLanes);
