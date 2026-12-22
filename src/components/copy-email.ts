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
      async () => {
        try {
          await navigator.clipboard.writeText(this.dataset['email'] ?? '');
          show(this.dataset['copied'] ?? '');
        } catch {
          // Sem permissão, ou fora de HTTPS: deixa o endereço selecionado para a pessoa copiar.
          getSelection()?.selectAllChildren(find(document, '.email'));
          show(this.dataset['selected'] ?? '');
        }
      },
      { signal },
    );
    signal.addEventListener('abort', () => clearTimeout(timer));
  }
}

customElements.define('copy-email', CopyEmail);
