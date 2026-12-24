import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange } from '../../lib/motion';
import { reveal } from '../hook';
import { actionOf, press, start, toggle, type Signup } from './model';
import { view } from './text';

const FRAME_MS = 800;

class FlowSignup extends Exhibit {
  private readonly check = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly button = find<HTMLButtonElement>(this, '[data-run]');
  private readonly mode = find<HTMLElement>(this, '.mode');
  private readonly users = find<HTMLElement>(this, '.users .status');
  private readonly services = (['finance', 'analytics'] as const).map((name) => {
    const item = find<HTMLElement>(this, `[data-service="${name}"]`);
    return { name, item, link: find(item, '.link-text'), status: find(item, '.status') };
  });
  private readonly verdict = find<HTMLElement>(this, '.caption');
  private readonly hook = find<HTMLElement>(this, '.hook');
  private state = start(false);
  private ahead: Signup[] = [];
  private timer = 0;

  protected start(signal: AbortSignal): void {
    this.button.addEventListener(
      'click',
      () => {
        // Um toque no meio da animação só a leva ao fim.
        const end = this.ahead.at(-1);
        if (end) return this.step([end]);
        const restarting = actionOf(this.state) === 'restart';
        const frames = press(this.state);
        if (restarting) this.check.checked = false;
        this.step(motionAllowed() ? frames : frames.slice(-1));
      },
      { signal },
    );
    this.check.addEventListener(
      'change',
      () => {
        const end = this.ahead.at(-1) ?? this.state;
        this.step([toggle(end, this.check.checked)]);
      },
      { signal },
    );
    // O navegador pode restaurar a caixa ao voltar para a página.
    this.step([start(this.check.checked)]);
    onMotionChange(() => {
      const end = this.ahead.at(-1);
      if (!motionAllowed() && end) this.step([end]);
    }, signal);
    signal.addEventListener('abort', () => clearTimeout(this.timer));
  }

  private step([state, ...rest]: Signup[]): void {
    if (!state) return;
    clearTimeout(this.timer);
    this.state = state;
    this.ahead = rest;
    this.show(rest.length === 0);
    if (rest.length > 0) this.timer = window.setTimeout(() => this.step(rest), FRAME_MS);
  }

  private show(done: boolean): void {
    const screen = view(this.state, done, this.locale);
    this.dataset['pattern'] = String(this.state.pattern);
    this.dataset['record'] = this.state.record;
    this.dataset['damaged'] = String(screen.damaged);
    this.mode.textContent = screen.mode;
    this.users.textContent = screen.record;
    for (const { name, item, link, status } of this.services) {
      const service = screen[name];
      item.dataset['up'] = String(service.up);
      item.dataset['delivery'] = service.delivery;
      link.textContent = service.link;
      status.textContent = service.status;
    }
    // No meio do caminho o botão ainda diz o que foi pedido.
    if (done) this.button.textContent = screen.action;
    if (this.verdict.textContent !== screen.verdict) this.verdict.textContent = screen.verdict;
    reveal(this.hook, screen.hook);
  }
}

customElements.define('flow-signup', FlowSignup);
