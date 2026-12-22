import type { TopologyEvent } from '../../content/types';
import { Exhibit, find } from '../../lib/dom';
import { motionAllowed, onMotionChange, runWhileVisible } from '../../lib/motion';
import { pointAlong, type Point } from './model';

const TRAVEL_SECONDS = 1.8;
const REST_SECONDS = 0.5;

const pointsOf = (edge: Element): Point[] =>
  Array.from(find<SVGPolylineElement>(edge, 'polyline').points, ({ x, y }) => ({ x, y }));

class FlowTopology extends Exhibit {
  private readonly events = JSON.parse(this.dataset['events'] ?? '[]') as TopologyEvent[];
  private readonly description = find<HTMLElement>(this, '.description');
  private readonly nodes = [...this.querySelectorAll<SVGElement>('[data-node]')];
  private readonly edges = [...this.querySelectorAll<SVGElement>('[data-event]')].map((element) => ({
    element,
    mark: find<SVGElement>(element, '.mark'),
    points: pointsOf(element),
  }));
  private elapsed = 0;

  protected start(signal: AbortSignal): void {
    this.addEventListener('change', ({ target }) => this.select((target as HTMLInputElement).value), {
      signal,
    });
    const restored = this.querySelector<HTMLInputElement>('input:checked');
    if (restored) this.select(restored.value);
    onMotionChange(() => !motionAllowed() && this.moveMarks(1), signal);
    runWhileVisible(
      find(this, '.map'),
      (dt) => {
        this.elapsed = (this.elapsed + dt) % (TRAVEL_SECONDS + REST_SECONDS);
        this.moveMarks(Math.min(this.elapsed / TRAVEL_SECONDS, 1));
      },
      signal,
    );
  }

  private select(id: string): void {
    const event = this.events.find((candidate) => candidate.id === id);
    if (!event) return;
    if (this.description.textContent !== event.description) this.description.textContent = event.description;
    for (const { element } of this.edges) {
      element.dataset['active'] = String(element.dataset['event'] === id);
    }
    for (const node of this.nodes) {
      const name = node.dataset['node'] ?? '';
      if (name === event.from) node.dataset['role'] = 'publica';
      else if (event.to.includes(name)) node.dataset['role'] = 'consome';
      else delete node.dataset['role'];
    }
    this.elapsed = 0;
    if (!motionAllowed()) this.moveMarks(1);
  }

  private moveMarks(fraction: number): void {
    for (const { element, mark, points } of this.edges) {
      if (element.dataset['active'] !== 'true') continue;
      const { x, y } = pointAlong(points, fraction);
      mark.setAttribute('transform', `translate(${x} ${y})`);
    }
  }
}

customElements.define('flow-topology', FlowTopology);
