import { Exhibit, find } from '../lib/dom';

const RESTORE_MS = 2500;

class CopyEmail extends Exhibit {
  protected start(signal: AbortSignal): void {
    const button = find<HTMLButtonElement>(this, 'button');
    const status = find<HTMLElement>(this, '[role="status"]');
    const label = button.textContent;
    let timer = 0;

    const show = (message: string) => {
      button.textContent = message;
      status.textContent = message;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.textContent = label;
        status.textContent = '';
      }, RESTORE_MS);
    };

    button.addEventListener(
      'click',
      () => {
        navigator.clipboard.writeText(this.dataset['email'] ?? '').then(
          () => show('E-mail copiado'),
          () => show('Não foi possível copiar'),
        );
      },
      { signal },
    );
    signal.addEventListener('abort', () => clearTimeout(timer));
  }
}

customElements.define('copy-email', CopyEmail);
