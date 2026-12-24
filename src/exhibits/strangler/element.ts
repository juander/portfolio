import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange } from '../../lib/motion';
import { reveal } from '../hook';
import { idle, rollback, step, swap, unserved, type Frame } from './model';
import { actionOf, view, type Worst } from './text';

const FRAME_MS = 900;

class FlowStrangler extends Exhibit {
  private readonly facade = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly button = find<HTMLButtonElement>(this, 'button');
  private readonly parts = [...this.querySelectorAll('li')];
  private readonly whole = find<HTMLElement>(this, '[data-worst="whole"]');
  private readonly partial = find<HTMLElement>(this, '[data-worst="parts"]');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly hook = find<HTMLElement>(this, '.hook');
  /** Sobrevive à caixa marcada e desmarcada: é a comparação entre os dois jeitos. */
  private readonly worst: Worst = { whole: null, parts: null };
  private frame = idle;
  private ahead: Frame[] = [];
  private timer = 0;

  protected start(signal: AbortSignal): void {
    this.button.addEventListener('click', () => this.act(), { signal });
    const restart = () => this.play([idle]);
    this.facade.addEventListener('change', restart, { signal });
    // O navegador pode restaurar a caixa ao voltar para a página.
    restart();
    onMotionChange(() => {
      const end = this.ahead.at(-1);
      if (!motionAllowed() && end) this.step([end]);
    }, signal);
    signal.addEventListener('abort', () => clearTimeout(this.timer));
  }

  private act(): void {
    // Uma coisa por vez: enquanto a troca corre, o botão continua em foco e não faz nada.
    if (this.ahead.length > 0) return;
    const action = actionOf(this.frame, this.facade.checked);
    if (action === 'swap') this.play(swap());
    else if (action === 'rollback') this.play(rollback());
    else this.play([step(this.frame)]);
  }

  private play(frames: Frame[]): void {
    if (!motionAllowed()) {
      // Sem a animação, o que ela contaria continua contando.
      frames.forEach((frame) => this.count(frame));
      this.step(frames.slice(-1));
    } else this.step(frames);
  }

  private count(frame: Frame): void {
    if (frame.stage === 'start') return;
    const mode = this.facade.checked ? 'parts' : 'whole';
    this.worst[mode] = Math.max(this.worst[mode] ?? 0, unserved(frame));
  }

  private step([frame, ...rest]: Frame[]): void {
    if (!frame) return;
    clearTimeout(this.timer);
    this.frame = frame;
    this.ahead = rest;
    this.count(frame);
    this.show();
    if (rest.length > 0) this.timer = window.setTimeout(() => this.step(rest), FRAME_MS);
  }

  private show(): void {
    const screen = view(this.frame, this.facade.checked, this.worst, this.locale);
    this.dataset['damaged'] = String(screen.damaged);
    this.dataset['facade'] = String(this.facade.checked);
    screen.parts.forEach(({ state, label }, index) => {
      const item = this.parts[index];
      if (!item) return;
      item.dataset['state'] = state;
      find(item, '.sr-only').textContent = label;
    });
    this.button.textContent = screen.button;
    this.whole.textContent = screen.whole;
    this.partial.textContent = screen.partial;
    if (this.caption.textContent !== screen.caption) this.caption.textContent = screen.caption;
    reveal(this.hook, screen.hook);
  }
}

customElements.define('flow-strangler', FlowStrangler);
