import { Exhibit, find } from '../../lib/dom';
import { describe, explain, lastApplied, nextEvent, receive, sample, type Delivery } from './model';

const VISIBLE = 4;

class FlowWebhook extends Exhibit {
  private readonly list = find<HTMLOListElement>(this, 'ol');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private receiver = sample;

  protected start(signal: AbortSignal): void {
    this.addEventListener(
      'click',
      ({ target }) => {
        const action = (target as Element).closest<HTMLElement>('[data-send]')?.dataset['send'];
        if (action) this.send(action);
      },
      { signal },
    );
  }

  private send(action: string): void {
    const repeated = action === 'again' ? lastApplied(this.receiver) : undefined;
    this.receiver = receive(this.receiver, repeated ?? nextEvent(this.receiver), action !== 'forged');
    const delivery = this.receiver.deliveries.at(-1);
    if (delivery) this.list.prepend(this.row(delivery));
    while (this.list.children.length > VISIBLE) this.list.lastElementChild?.remove();
    this.caption.textContent = `${delivery ? `Evento ${delivery.event} ${explain[delivery.outcome]}. ` : ''}${describe(this.receiver)}`;
  }

  /** Copia uma linha que veio do servidor, com os estilos dela. */
  private row({ event, outcome }: Delivery): HTMLElement {
    const row = find<HTMLElement>(this.list, 'li').cloneNode(true) as HTMLElement;
    row.dataset['new'] = '';
    row.dataset['outcome'] = outcome;
    find(row, '.event').textContent = `Evento ${event}`;
    find(row, '.outcome').textContent = explain[outcome];
    return row;
  }
}

customElements.define('flow-webhook', FlowWebhook);
