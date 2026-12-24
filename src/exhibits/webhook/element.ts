import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange } from '../../lib/motion';
import { emptyReceiver, run, type Kind, type Receiver } from './model';
import { view } from './text';
import { reveal } from '../hook';

const FRAME_MS = 800;

class FlowWebhook extends Exhibit {
  private readonly items = [...this.querySelectorAll('li')];
  private readonly coins = [...this.querySelectorAll<HTMLElement>('.coin')];
  private readonly check = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly balance = find<HTMLElement>(this, '.balance');
  private readonly verdict = find<HTMLElement>(this, '.caption');
  private readonly hook = find<HTMLElement>(this, '.hook');
  private kind: Kind | null = null;
  private receiver: Receiver = emptyReceiver;
  private timer = 0;

  protected start(signal: AbortSignal): void {
    this.querySelectorAll<HTMLButtonElement>('[data-run]').forEach((button) => {
      button.addEventListener('click', () => this.play(button.dataset['run'] as Kind), { signal });
    });
    const restart = () => this.play(null);
    this.check.addEventListener('change', restart, { signal });
    // O navegador pode restaurar a caixa ao voltar para a página.
    restart();
    onMotionChange(() => {
      if (motionAllowed()) return;
      clearTimeout(this.timer);
      this.show(this.receiver.deliveries.length);
    }, signal);
    signal.addEventListener('abort', () => clearTimeout(this.timer));
  }

  /** Cada clique começa do zero. */
  private play(kind: Kind | null): void {
    clearTimeout(this.timer);
    this.kind = kind;
    this.receiver = kind ? run(kind, this.check.checked) : emptyReceiver;
    const total = this.receiver.deliveries.length;
    this.advance(motionAllowed() ? Math.min(1, total) : total);
  }

  private advance(arrived: number): void {
    this.show(arrived);
    if (arrived < this.receiver.deliveries.length) {
      this.timer = window.setTimeout(() => this.advance(arrived + 1), FRAME_MS);
    }
  }

  private show(arrived: number): void {
    const screen = view(this.kind, this.check.checked, this.receiver, arrived, this.locale);
    this.items.forEach((item, index) => {
      const notice = screen.notices[index];
      if (!notice) return;
      item.dataset['outcome'] = notice.outcome;
      item.dataset['forged'] = String(notice.forged);
      find(item, '.status').textContent = notice.status;
    });
    this.coins.forEach((coin, index) => {
      coin.dataset['state'] =
        index >= screen.credits ? 'empty' : index >= screen.credits - screen.excess ? 'excess' : 'paid';
    });
    this.balance.textContent = screen.balance;
    this.dataset['damaged'] = String(screen.damaged);
    if (this.verdict.textContent !== screen.verdict) this.verdict.textContent = screen.verdict;
    reveal(this.hook, screen.safe);
  }
}

customElements.define('flow-webhook', FlowWebhook);
