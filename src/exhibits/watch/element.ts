import { Exhibit, find } from '../../lib/dom';
import { VISIBLE, sample, type Night } from './model';
import { describeAlert, describeWatch, text } from './text';

class FlowWatch extends Exhibit {
  private readonly list = find<HTMLOListElement>(this, 'ol');
  private readonly alert = find<HTMLElement>(this, '[data-alert]');
  private readonly watcher = find<HTMLElement>(this, '[data-watcher]');
  private nights = sample;

  protected start(signal: AbortSignal): void {
    this.querySelectorAll<HTMLButtonElement>('[data-next]').forEach((button) => {
      button.addEventListener('click', () => this.pass(button.dataset['next'] as Night), { signal });
    });
  }

  private pass(night: Night): void {
    this.nights = [...this.nights, night].slice(-VISIBLE);
    // Reaproveita a noite mais antiga, que já traz os estilos da página.
    const item = find<HTMLElement>(this.list, 'li');
    item.dataset['night'] = night;
    find(item, 'span').textContent = text[this.locale].nights[night];
    this.list.append(item);
    this.alert.textContent = describeAlert(this.nights, this.locale);
    this.watcher.textContent = describeWatch(this.nights, this.locale);
  }
}

customElements.define('flow-watch', FlowWatch);
