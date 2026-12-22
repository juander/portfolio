import { Exhibit, find } from '../../lib/dom';
import { begin, cellOf, deadlocked, step, type Operation, type Resource, type State } from './model';
import { describe, text } from './text';

class FlowLocks extends Exhibit {
  private readonly sameOrder = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly cells = [...this.querySelectorAll<HTMLElement>('td')];
  private state = begin(false);

  protected start(signal: AbortSignal): void {
    const restart = () => this.show(begin(this.sameOrder.checked));
    this.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((button) => {
      const operation = Number(button.dataset['step']) as Operation;
      button.addEventListener('click', () => this.show(step(this.state, operation)), { signal });
    });
    find(this, '[data-reset]').addEventListener('click', restart, { signal });
    this.sameOrder.addEventListener('change', restart, { signal });
    // O navegador pode restaurar a caixa ao voltar para a página.
    restart();
  }

  private show(state: State): void {
    this.state = state;
    this.dataset['jam'] = String(deadlocked(state));
    this.cells.forEach((element, index) => {
      const cell = cellOf(state, Math.floor(index / 2) as Operation, (index % 2) as Resource);
      element.dataset['cell'] = cell;
      element.textContent = text[this.locale].cells[cell];
    });
    const caption = describe(state, this.locale);
    if (this.caption.textContent !== caption) this.caption.textContent = caption;
  }
}

customElements.define('flow-locks', FlowLocks);
