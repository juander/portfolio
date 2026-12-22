import { Exhibit, find } from '../../lib/dom';
import { nextEvent, receive, resendLast, sample, type Delivery } from './model';
import { describe, text } from './text';

const VISIBLE = 4;

class FlowWebhook extends Exhibit {
  private readonly list = find<HTMLOListElement>(this, 'ol');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly words = text[this.locale];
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
    this.receiver =
      action === 'again'
        ? resendLast(this.receiver)
        : receive(this.receiver, nextEvent(this.receiver), action !== 'forged');
    const delivery = this.receiver.deliveries.at(-1);
    if (delivery) this.list.prepend(this.row(delivery));
    while (this.list.children.length > VISIBLE) this.list.lastElementChild?.remove();
    const { event, outcomes } = this.words;
    const last = delivery ? `${event} ${delivery.event} ${outcomes[delivery.outcome]}. ` : '';
    this.caption.textContent = last + describe(this.receiver, this.locale);
  }

  /** Copia uma linha que veio do servidor, com os estilos dela. */
  private row({ event, outcome }: Delivery): HTMLElement {
    const row = find<HTMLElement>(this.list, 'li').cloneNode(true) as HTMLElement;
    row.dataset['new'] = '';
    row.dataset['outcome'] = outcome;
    find(row, '.event').textContent = `${this.words.event} ${event}`;
    find(row, '.outcome').textContent = this.words.outcomes[outcome];
    return row;
  }
}

customElements.define('flow-webhook', FlowWebhook);
