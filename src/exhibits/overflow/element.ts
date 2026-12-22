import { Exhibit, find } from '../../lib/dom';
import { ARRIVALS, advance, sample, type Arrival, type State } from './model';
import { describe } from './text';

class FlowOverflow extends Exhibit {
  private readonly down = find<HTMLInputElement>(this, '[type="checkbox"]');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly rows = {
    local: [...this.querySelectorAll<HTMLElement>('[data-row="local"] i')],
    cloud: [...this.querySelectorAll<HTMLElement>('[data-row="cloud"] i')],
    waiting: [...this.querySelectorAll<HTMLElement>('[data-row="waiting"] i')],
  };
  private state = sample;

  protected start(signal: AbortSignal): void {
    this.querySelectorAll<HTMLButtonElement>('[data-send]').forEach((button) => {
      button.addEventListener(
        'click',
        () => {
          this.state = advance(this.state, ARRIVALS[button.dataset['send'] as Arrival], !this.down.checked);
          this.show(this.state);
        },
        { signal },
      );
    });
  }

  private show({ local, cloud, failed, waiting, openFor }: State): void {
    const fill = (cells: HTMLElement[], count: number, state: string) =>
      cells.forEach((cell, index) => (cell.dataset['state'] = index < count ? state : 'free'));
    fill(this.rows.local, local, 'busy');
    fill(this.rows.waiting, waiting, 'busy');
    fill(this.rows.cloud, cloud || failed, failed ? 'failed' : 'busy');
    this.dataset['open'] = String(openFor > 0);
    this.caption.textContent = describe(this.state, this.locale);
  }
}

customElements.define('flow-overflow', FlowOverflow);
