import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange } from '../../lib/motion';
import { PROVIDER, STEPS, runSaga, type StepState } from './model';
import { view } from './text';
import { reveal } from '../hook';

const FRAME_MS = 800;

class FlowSaga extends Exhibit {
  private readonly items = [...this.querySelectorAll('li')];
  private readonly coins = [...this.querySelectorAll<HTMLElement>('.coin')];
  private readonly token = find<HTMLElement>(this, '.token');
  private readonly verdict = find<HTMLElement>(this, '.caption span');
  private readonly hook = find<HTMLElement>(this, '.hook');
  private readonly compensate = find<HTMLInputElement>(this, '[type="checkbox"]');
  private timer = 0;
  private ahead: StepState[][] = [];

  protected start(signal: AbortSignal): void {
    this.querySelectorAll<HTMLButtonElement>('[data-run]').forEach((button) => {
      button.addEventListener('click', () => this.run(button.dataset['run'] === 'fail' ? PROVIDER : null), {
        signal,
      });
    });
    const restart = () => this.play(runSaga(STEPS, null, false).slice(0, 1));
    this.compensate.addEventListener('change', restart, { signal });
    // O navegador pode restaurar a caixa ao voltar para a página.
    restart();
    onMotionChange(() => !motionAllowed() && this.play(this.ahead.slice(-1)), signal);
    signal.addEventListener('abort', () => clearTimeout(this.timer));
  }

  private run(failsAt: number | null): void {
    // O quadro de antes de começar fica de fora: o clique já mostra a primeira etapa.
    const frames = runSaga(STEPS, failsAt, this.compensate.checked).slice(1);
    this.play(motionAllowed() ? frames : frames.slice(-1));
  }

  private play([frame, ...rest]: StepState[][]): void {
    clearTimeout(this.timer);
    this.ahead = rest;
    if (!frame) return;
    this.show(frame);
    if (rest.length > 0) this.timer = window.setTimeout(() => this.play(rest), FRAME_MS);
  }

  private show(states: StepState[]): void {
    const screen = view(states, this.compensate.checked, this.locale);
    this.items.forEach((item, index) => {
      const row = screen.rows[index];
      if (!row) return;
      item.dataset['state'] = row.state;
      find(item, '.label').textContent = row.label;
      find(item, '.status').textContent = row.status;
    });
    this.coins.forEach((coin, index) => {
      coin.dataset['gone'] = String(index >= this.coins.length - screen.spent);
    });
    // A marca do pedido fica no passo que acabou de mudar: desce ao avançar e sobe ao compensar.
    const undone = states.indexOf('undone');
    const failed = states.indexOf('failed');
    const reached = states.lastIndexOf('done');
    const at = undone >= 0 ? undone : failed >= 0 ? failed : reached;
    this.token.dataset['idle'] = String(at < 0);
    this.token.style.setProperty('--at', String(Math.max(at, 0)));
    for (const field of ['credits', 'order', 'summary'] as const) {
      find(this, `[data-field="${field}"] span`).textContent = screen[field];
    }
    this.dataset['outcome'] = screen.outcome;
    if (this.verdict.textContent !== screen.verdict) this.verdict.textContent = screen.verdict;
    reveal(this.hook, screen.outcome === 'compensated');
  }
}

customElements.define('flow-saga', FlowSaga);
