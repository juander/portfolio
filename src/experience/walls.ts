import type { Far } from '../components/tunnel';
import { drawTunnel } from '../components/tunnel-draw';
import { fitCanvas } from '../lib/dom';

/** As paredes do túnel e a câmera. Em repouso, a boca é a moldura da sala; em viagem, toma a tela toda. */

/** Tudo em fração da tela, para sobreviver à mudança de tamanho. */
export interface Pose {
  /** Onde as paredes começam. */
  mouth: Far;
  /** Onde terminam: uma parede com texto ou o ponto de fuga. Em fração da boca. */
  far: Far;
  /** Marcas nas paredes, de 0 a 1. Na sala elas saem: os pedidos passam pela arquitetura. */
  marks: number;
  /** Força das linhas, de 0 a 1. */
  lines: number;
}

const FULL: Far = { left: 0, top: 0, width: 1, height: 1 };
/** Quadros atravessados de uma parada à outra. */
const FRAMES = 5;
const PER_PIXEL = 1 / 4200;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: Far, b: Far, t: number): Far => ({
  left: mix(a.left, b.left, t),
  top: mix(a.top, b.top, t),
  width: mix(a.width, b.width, t),
  height: mix(a.height, b.height, t),
});
/** Sai e chega devagar, sem passar do ponto. */
const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

export class Walls {
  private context: CanvasRenderingContext2D | null = null;
  private size = { width: 0, height: 0 };
  private time = 0;
  private advance = 0;
  private from: Pose;
  private elapsed = 1;
  private duration = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private pose: Pose,
  ) {
    this.from = pose;
  }

  resize(width: number, height: number): void {
    this.size = { width, height };
    this.context = fitCanvas(this.canvas, width, height);
    this.draw(this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 1);
  }

  /** Muda a parada sem viagem. */
  settle(pose: Pose): void {
    this.from = this.pose = pose;
    this.elapsed = this.duration;
    this.draw(1);
  }

  /** O destino mudou de lugar no meio da viagem (a página assentou). */
  aim(pose: Pose): void {
    this.pose = pose;
  }

  travel(pose: Pose, seconds: number): void {
    this.from = this.pose;
    this.pose = pose;
    this.elapsed = 0;
    this.duration = seconds;
  }

  tick(dt: number): void {
    const travelling = this.elapsed < this.duration;
    if (!travelling && !this.pose.marks) return;
    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    this.time += dt;
    const t = this.elapsed / this.duration;
    this.draw(t);
    // Os quadros cabem um no outro: um passo inteiro termina no mesmo desenho em que começou.
    if (travelling && t === 1) this.advance = 0;
  }

  private draw(t: number): void {
    const { context, size, from, pose } = this;
    if (!context) return;
    const eased = smooth(t);
    // Na chegada à sala (marks === 0), a boca fecha antes de o texto ganhar opacidade e as marcas somem na 1ª metade.
    const toRoom = pose.marks === 0;
    const inside = toRoom ? Math.sin(Math.PI * Math.min(1, eased * 1.45)) : Math.sin(Math.PI * eased);
    const mouthT = toRoom ? Math.min(1, eased * 1.35) : eased;
    const mouth = blend(blend(from.mouth, pose.mouth, mouthT), FULL, inside);
    const far = blend(from.far, pose.far, eased);
    const marks = toRoom
      ? Math.max(0, from.marks * (1 - Math.min(1, eased * 2)))
      : Math.max(mix(from.marks, pose.marks, eased), inside * 0.8);
    this.advance = t < 1 ? eased * FRAMES : 0;
    const width = mouth.width * size.width;
    const height = mouth.height * size.height;
    context.save();
    context.clearRect(0, 0, size.width, size.height);
    context.translate(mouth.left * size.width, mouth.top * size.height);
    context.beginPath();
    context.rect(0, 0, width, height);
    context.clip();
    const count = Math.round(Math.min(240, Math.max(90, size.width * size.height * PER_PIXEL)) * marks);
    drawTunnel(context, width, height, this.time, this.advance, count, far);
    context.restore();
    this.canvas.style.opacity = String(Math.max(mix(from.lines, pose.lines, eased), inside));
  }
}
