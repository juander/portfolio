import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange } from '../../lib/motion';
import {
  begin,
  cellOf,
  deadlocked,
  finished,
  race,
  type Operation,
  type Resource,
  type State,
} from './model';
import { describe, text } from './text';
import { reveal } from '../hook';

const FRAME_MS = 800;

class FlowLocks extends Exhibit {
  private readonly sameOrder = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly hook = find<HTMLElement>(this, '.hook');
  private readonly cells = [...this.querySelectorAll<HTMLElement>('td')];
  private timer = 0;
  private ahead: State[] = [];

  protected start(signal: AbortSignal): void {
    const restart = () => this.play([begin(this.sameOrder.checked)]);
    find(this, '[data-run]').addEventListener(
      'click',
      () => {
        // O quadro de antes de começar fica de fora: o clique já mostra o primeiro lock.
        const frames = race(this.sameOrder.checked).slice(1);
        this.play(motionAllowed() ? frames : frames.slice(-1));
      },
      { signal },
    );
    this.sameOrder.addEventListener('change', restart, { signal });
    // O navegador pode restaurar a caixa ao voltar para a página.
    restart();
    onMotionChange(() => !motionAllowed() && this.play(this.ahead.slice(-1)), signal);
    signal.addEventListener('abort', () => clearTimeout(this.timer));
  }

  private play([frame, ...rest]: State[]): void {
    if (!frame) return;
    clearTimeout(this.timer);
    this.ahead = rest;
    this.show(frame);
    if (rest.length > 0) this.timer = window.setTimeout(() => this.play(rest), FRAME_MS);
  }

  private show(state: State): void {
    this.dataset['jam'] = String(deadlocked(state));
    this.cells.forEach((element, index) => {
      const cell = cellOf(state, Math.floor(index / 2) as Operation, (index % 2) as Resource);
      element.dataset['cell'] = cell;
      element.textContent = text[this.locale].cells[cell];
    });
    const caption = describe(state, this.locale);
    if (this.caption.textContent !== caption) this.caption.textContent = caption;
    reveal(this.hook, state.sameOrder && finished(state));
  }
}

customElements.define('flow-locks', FlowLocks);
