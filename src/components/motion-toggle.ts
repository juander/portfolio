import { Exhibit, find } from '../lib/dom';
import { isPaused, onMotionChange, prefersReducedMotion, setPaused } from '../lib/motion';

/** Com movimento reduzido no sistema não há o que pausar, e o botão some. */
class MotionToggle extends Exhibit {
  protected start(signal: AbortSignal): void {
    const button = find<HTMLButtonElement>(this, 'button');
    const verb = find<HTMLElement>(button, '[data-verb]');
    const render = () => {
      this.hidden = prefersReducedMotion();
      verb.textContent = this.dataset[isPaused() ? 'resume' : 'pause'] ?? '';
    };
    button.addEventListener('click', () => setPaused(!isPaused()), { signal });
    onMotionChange(render, signal);
    render();
  }
}

customElements.define('motion-toggle', MotionToggle);
