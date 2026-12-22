/**
 * Fluxo de marcas ao longo de uma linha. Cada marca anda numa faixa própria, para antes da próxima
 * passagem até ser liberada e nunca encosta na marca da frente. Ao sair no fim, volta para o início.
 * A unidade de comprimento é de quem chama (em ou px). Sem DOM e sem relógio: o tempo entra por `step`.
 */
export interface FlowConfig {
  lanes: number;
  marksPerLane: number;
  /** Comprimento percorrido por segundo. */
  speed: number;
  /** Distância mínima entre duas marcas da mesma faixa. */
  pitch: number;
  start: number;
  end: number;
}

export interface Gate {
  at: number;
  /** Marcas liberadas por segundo. */
  rate: number;
}

/** Marcas que uma passagem ociosa consegue liberar de uma vez. */
const BURST = 4;
const MAX_STEP = 1 / 30;

/** Salto que visita todas as marcas, de faixa em faixa e sem formar desenho: não tem divisor comum com o total. */
function strideFor(count: number): number {
  const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a);
  let stride = 101;
  while (count > 0 && divisor(stride, count) > 1) stride += 2;
  return stride;
}

export class Flow {
  readonly count: number;
  readonly position: Float64Array;
  /** Índice da próxima passagem de cada marca. */
  readonly next: Uint8Array;
  private readonly laps: Uint32Array;
  private readonly credit: number[] = [];
  private readonly stride: number;
  private seed = 7;

  constructor(
    readonly config: FlowConfig,
    gates: readonly Gate[],
  ) {
    const { lanes, marksPerLane, start, end } = config;
    this.count = lanes * marksPerLane;
    this.stride = strideFor(this.count);
    this.position = new Float64Array(this.count);
    this.next = new Uint8Array(this.count);
    this.laps = new Uint32Array(this.count);
    const gap = (end - start) / marksPerLane;
    for (let mark = 0; mark < this.count; mark++) {
      const order = Math.floor(mark / lanes);
      const position = end - (order + this.random()) * gap;
      this.position[mark] = position;
      this.next[mark] = gates.filter(({ at }) => at < position).length;
    }
  }

  laneOf(mark: number): number {
    return mark % this.config.lanes;
  }

  advance(gates: readonly Gate[], seconds: number): void {
    for (let left = seconds; left > 1e-6; left -= MAX_STEP) this.step(gates, Math.min(left, MAX_STEP));
  }

  private step(gates: readonly Gate[], dt: number): void {
    const { speed, start, end } = this.config;
    gates.forEach((gate, index) => {
      this.credit[index] = Math.min((this.credit[index] ?? 0) + gate.rate * dt, BURST);
    });

    const offset = Math.floor(this.random() * this.count);
    for (let i = 0; i < this.count; i++) {
      const mark = (offset + i * this.stride) % this.count;
      const index = this.next[mark] as number;
      const gate = gates[index];
      const credit = this.credit[index] ?? 0;
      if (gate && credit >= 1 && (this.position[mark] as number) >= gate.at - 1e-6) {
        this.credit[index] = credit - 1;
        this.next[mark] = index + 1;
      }
    }

    for (let mark = 0; mark < this.count; mark++) {
      const gate = gates[this.next[mark] as number];
      const free = this.spaceAhead(mark);
      const target = Math.min((this.position[mark] as number) + speed * dt, gate ? gate.at : Infinity, free);
      if (target >= end) {
        this.laps[mark] = (this.laps[mark] as number) + 1;
        this.next[mark] = 0;
        this.position[mark] = Math.min(start, this.spaceAhead(mark));
      } else {
        this.position[mark] = target;
      }
    }
  }

  /** Até onde a marca pode ir sem encostar na da frente. Quem já deu uma volta a mais está atrás dela. */
  private spaceAhead(mark: number): number {
    const { lanes, pitch } = this.config;
    const leader = mark < lanes ? mark + this.count - lanes : mark - lanes;
    const lapsBehind = (this.laps[mark] as number) - (this.laps[leader] as number);
    const isAhead = mark < lanes ? lapsBehind === 1 : lapsBehind === 0;
    return isAhead ? (this.position[leader] as number) - pitch : Infinity;
  }

  /** Congruente linear: a mesma sequência no servidor e no navegador. */
  private random(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
}
