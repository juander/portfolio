import { Exhibit, find } from '../../lib/dom';
import { SLOTS, schedule } from './model';
import { describe } from './text';

class FlowLanes extends Exhibit {
  private readonly slider = find<HTMLInputElement>(this, 'input');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly slots = [...this.querySelectorAll<HTMLElement>('.slot')];
  private readonly tasks = [...this.querySelectorAll<HTMLElement>('.task')];

  protected start(signal: AbortSignal): void {
    this.slider.addEventListener('input', () => this.reserve(this.slider.valueAsNumber), { signal });
    // O navegador pode restaurar a posição do controle ao voltar para a página.
    this.reserve(this.slider.valueAsNumber);
  }

  private reserve(reserved: number): void {
    this.slots.forEach((slot, index) => {
      slot.dataset['reserved'] = String(index >= SLOTS - reserved);
    });
    schedule(reserved).forEach(({ slot, start }, index) => {
      this.tasks[index]?.style.setProperty('--slot', String(slot));
      this.tasks[index]?.style.setProperty('--start', String(start));
    });
    const caption = describe(reserved, this.locale);
    this.caption.textContent = caption;
    this.slider.setAttribute('aria-valuetext', caption);
  }
}

customElements.define('flow-lanes', FlowLanes);
