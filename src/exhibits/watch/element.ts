import { Exhibit, find } from '../../lib/dom';
import { motionAllowed } from '../../lib/motion';
import { reveal } from '../hook';
import { start, unknown, type Night } from './model';
import { view } from './text';

class FlowWatch extends Exhibit {
  private readonly watcher = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly items = [...this.querySelectorAll('li')];
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly hook = find<HTMLElement>(this, '.hook');
  private readonly without = find<HTMLElement>(this, '[data-worst="without"]');
  private readonly with = find<HTMLElement>(this, '[data-worst="with"]');
  /** Sobrevive à caixa marcada e desmarcada: é a comparação entre os dois jeitos. */
  private readonly worst: { without: number | null; with: number | null } = { without: null, with: null };
  private nights = start;
  private named = false;

  protected start(signal: AbortSignal): void {
    this.querySelectorAll<HTMLButtonElement>('[data-next]').forEach((button) => {
      button.addEventListener('click', () => this.pass(button.dataset['next'] as Night), { signal });
    });
    // Ligar ou desligar o vigia volta à semana em ordem, para repetir a mesma noite.
    const restart = () => {
      this.nights = start;
      this.named = false;
      this.show();
    };
    this.watcher.addEventListener('change', restart, { signal });
    // O navegador pode restaurar a caixa ao voltar para a página.
    restart();
  }

  private pass(night: Night): void {
    this.nights = [...this.nights, night];
    const mode = this.watcher.checked ? 'with' : 'without';
    this.worst[mode] = Math.max(this.worst[mode] ?? 0, unknown(this.nights, this.watcher.checked));
    this.show();
    this.slide();
  }

  private show(): void {
    const screen = view(this.nights, this.watcher.checked, this.locale);
    screen.nights.forEach(({ night, result, mark, label }, index) => {
      const item = this.items[index];
      if (!item) return;
      item.dataset['morning'] = result;
      find<HTMLElement>(item, '.night').dataset['night'] = night;
      find(item, '.support').textContent = mark;
      find(item, '.sr-only').textContent = label;
    });
    this.dataset['damaged'] = String(screen.damaged);
    if (this.caption.textContent !== screen.caption) this.caption.textContent = screen.caption;
    this.without.textContent = String(this.worst.without ?? '–');
    this.with.textContent = String(this.worst.with ?? '–');
    this.named ||= screen.named;
    reveal(this.hook, this.named);
  }

  /** A semana anda uma casa: a noite nova entra pela direita. */
  private slide(): void {
    if (!motionAllowed()) return;
    for (const item of this.items)
      item.animate([{ transform: 'translateX(calc(100% + 4px))' }, { transform: 'none' }], {
        duration: 420,
        easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
      });
  }
}

customElements.define('flow-watch', FlowWatch);
