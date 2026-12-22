import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange } from '../../lib/motion';
import { PROVIDER, describe, labelOf, runSaga, steps, type StepState } from './model';

const FRAME_MS = 650;

class FlowSaga extends Exhibit {
  private readonly items = [...this.querySelectorAll('li')];
  private readonly caption = find<HTMLElement>(this, '.caption');
  private timer = 0;
  private ahead: StepState[][] = [];

  protected start(signal: AbortSignal): void {
    this.querySelectorAll<HTMLButtonElement>('[data-run]').forEach((button) => {
      button.addEventListener('click', () => this.run(button.dataset['run'] === 'fail' ? PROVIDER : null), {
        signal,
      });
    });
    onMotionChange(() => !motionAllowed() && this.play(this.ahead.slice(-1)), signal);
    signal.addEventListener('abort', () => clearTimeout(this.timer));
  }

  private run(failsAt: number | null): void {
    // O quadro de antes de começar fica de fora: o clique já mostra a primeira etapa.
    const frames = runSaga(steps.length, failsAt).slice(1);
    this.play(motionAllowed() ? frames : frames.slice(-1));
  }

  private play([frame, ...rest]: StepState[][]): void {
    clearTimeout(this.timer);
    this.ahead = rest;
    if (!frame) return;
    this.show(frame);
    this.timer = window.setTimeout(() => this.play(rest), FRAME_MS);
  }

  private show(states: StepState[]): void {
    this.items.forEach((item, index) => {
      const state = states[index] ?? 'waiting';
      item.dataset['state'] = state;
      find(item, '.status').textContent = labelOf(index, state);
    });
    const caption = describe(states);
    if (this.caption.textContent !== caption) this.caption.textContent = caption;
  }
}

customElements.define('flow-saga', FlowSaga);
