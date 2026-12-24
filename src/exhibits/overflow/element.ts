import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange } from '../../lib/motion';
import { reveal } from '../hook';
import { idle, outage, recovery, type Frame } from './model';
import { view, type Story } from './text';

const FRAME_MS = 600;

class FlowOverflow extends Exhibit {
  private readonly breaker = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly back = find<HTMLButtonElement>(this, '[data-run="recovery"]');
  private readonly cloud = find<HTMLElement>(this, '.cloud');
  private readonly requests = [...this.querySelectorAll('li')];
  private readonly balance = find<HTMLElement>(this, '.balance');
  private readonly verdict = find<HTMLElement>(this, '.caption');
  private readonly hook = find<HTMLElement>(this, '.hook');
  private story: Story | null = null;
  private ahead: Frame[] = [];
  private timer = 0;

  protected start(signal: AbortSignal): void {
    find(this, '[data-run="outage"]').addEventListener(
      'click',
      () => this.play('outage', outage(this.breaker.checked)),
      { signal },
    );
    this.back.addEventListener('click', () => this.play('recovery', recovery()), { signal });
    const restart = () => this.play(null, [idle]);
    this.breaker.addEventListener('change', restart, { signal });
    // O navegador pode restaurar a caixa ao voltar para a página.
    restart();
    onMotionChange(() => {
      const end = this.ahead.at(-1);
      if (!motionAllowed() && end) this.step([end]);
    }, signal);
    signal.addEventListener('abort', () => clearTimeout(this.timer));
  }

  private play(story: Story | null, frames: Frame[]): void {
    this.story = story;
    this.step(motionAllowed() ? frames : frames.slice(-1));
  }

  private step([frame, ...rest]: Frame[]): void {
    if (!frame) return;
    clearTimeout(this.timer);
    this.ahead = rest;
    this.show(frame, rest.length === 0);
    if (rest.length > 0) this.timer = window.setTimeout(() => this.step(rest), FRAME_MS);
  }

  private show(frame: Frame, done: boolean): void {
    const screen = view(this.story, this.breaker.checked, frame, done, this.locale);
    this.dataset['cloud'] = frame.cloud;
    this.dataset['damaged'] = String(screen.damaged);
    this.cloud.textContent = screen.cloud;
    screen.requests.forEach(({ state, label }, index) => {
      const item = this.requests[index];
      if (!item) return;
      item.dataset['state'] = state;
      find(item, '.status').textContent = label;
    });
    this.balance.textContent = screen.balance;
    if (this.verdict.textContent !== screen.verdict) this.verdict.textContent = screen.verdict;
    this.back.disabled = !screen.canReturn;
    reveal(this.hook, screen.hook);
  }
}

customElements.define('flow-overflow', FlowOverflow);
