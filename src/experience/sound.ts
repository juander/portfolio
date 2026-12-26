/**
 * Toca a partitura de `score.ts`, sintetizada na hora. Só existe depois de um gesto. Nada do que ele diz falta
 * na tela.
 */
import { CUES, GAP, bedAt, settles, stepSeconds, type Cue, type Mood, type Note } from './score';

const VOLUME = 0.55;
const FADE = 0.3;
/** Quanto o agendador olha à frente, e de quanto em quanto tempo. */
const AHEAD = 0.2;
const EVERY = 55;

export class Sound {
  private readonly input: BiquadFilterNode;
  private readonly bed: GainNode;
  private readonly master: GainNode;
  private readonly noise: AudioBuffer;
  private readonly turns: Partial<Record<Cue, number>> = {};
  private readonly heardAt: Partial<Record<Cue, number>> = {};
  private timer: ReturnType<typeof setInterval> | undefined;
  private next = 0;
  private step = 0;
  private state: Mood = 'calm';
  private on = false;

  /** O contexto nasce no próprio gesto, antes de este módulo chegar: há navegador que só aceita assim. */
  constructor(
    private readonly context: AudioContext,
    private readonly heard: (cue: Cue) => void = () => {},
  ) {
    // Teto contra agudo e um compressor: somados, os toques nunca estouram.
    const input = (this.input = this.filter('lowpass', 3800, 0.5));
    const limit = context.createDynamicsCompressor();
    limit.threshold.value = -10;
    limit.knee.value = 6;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.08;
    this.master = context.createGain();
    this.master.gain.value = 0;
    this.bed = context.createGain();
    this.bed.connect(input);
    input.connect(limit).connect(this.master).connect(context.destination);

    this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  /** `false` quando o navegador recusa: quem chama não pode dizer que há som. */
  async toggle(on: boolean): Promise<boolean> {
    this.on = on;
    clearInterval(this.timer);
    if (on) {
      try {
        await this.context.resume();
      } catch {
        this.on = false;
        return false;
      }
      if (!this.on || (this.context.state as AudioContextState) === 'closed') return false;
      this.ramp(VOLUME, FADE);
      clearInterval(this.timer);
      this.next = this.context.currentTime + 0.05;
      this.timer = setInterval(() => this.schedule(), EVERY);
      return true;
    }
    this.ramp(0, FADE);
    await new Promise((done) => setTimeout(done, (FADE + 0.1) * 1000));
    if (this.on === on && (this.context.state as AudioContextState) !== 'closed') {
      await this.context.suspend().catch(() => null);
    }
    return true;
  }

  mood(mood: Mood): void {
    if (mood === this.state) return;
    this.state = mood;
    // Cada humor começa a sua frase do começo.
    this.step = 0;
  }

  cue(name: Cue, variant = (this.turns[name] = (this.turns[name] ?? -1) + 1)): void {
    // Contexto parado por fora (uma ligação no telefone): nada se acumula para sair junto na volta.
    if (!this.on || this.context.state !== 'running') return;
    const now = this.context.currentTime + 0.005;
    if (now - (this.heardAt[name] ?? -Infinity) < (GAP[name] ?? 0)) return;
    this.heardAt[name] = now;
    if (name === 'outage') this.duck(now);
    for (const note of CUES[name](variant)) this.play(note, now, this.input);
    this.heard(name);
  }

  dispose(): void {
    this.on = false;
    clearInterval(this.timer);
  }

  private schedule(): void {
    // Aba lenta ou acordando: não toca de uma vez o que ficou para trás.
    this.next = Math.max(this.next, this.context.currentTime);
    while (this.next < this.context.currentTime + AHEAD) {
      for (const note of bedAt(this.state, this.step)) this.play(note, this.next, this.bed);
      this.next += stepSeconds(this.state);
      this.step += 1;
      if (settles(this.state, this.step)) this.mood('calm');
    }
  }

  /** O fundo recua para a falha ser ouvida, e volta devagar. */
  private duck(now: number): void {
    const { gain } = this.bed;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(0.28, now + 0.08);
    gain.setTargetAtTime(1, now + 0.85, 0.45);
  }

  private ramp(value: number, seconds: number): void {
    const { gain } = this.master;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(value, now + seconds);
  }

  private play(note: Note, start: number, out: AudioNode): void {
    const { context } = this;
    const at = start + (note.at ?? 0);
    const end = at + note.a + note.d;
    const level = context.createGain();
    level.gain.setValueAtTime(0.0001, at);
    level.gain.linearRampToValueAtTime(note.g, at + note.a);
    level.gain.exponentialRampToValueAtTime(0.0001, end);
    level.connect(out);
    const shape = note.n ? this.filter('bandpass', note.f, note.lp) : this.filter('lowpass', note.lp, 0.5);
    shape.connect(level);

    if (note.n) {
      const source = context.createBufferSource();
      source.buffer = this.noise;
      if (note.to) this.glide(shape.frequency, note.f, note.to, at, end);
      source.connect(shape);
      source.start(at, Math.random() * 0.3);
      source.stop(end + 0.03);
      return;
    }
    const voice = (ratio: number, type: OscillatorType, to: AudioNode) => {
      const source = context.createOscillator();
      source.type = type;
      source.frequency.setValueAtTime(note.f * ratio, at);
      if (note.to) this.glide(source.frequency, note.f * ratio, note.to * ratio, at, end);
      source.connect(to);
      source.start(at);
      source.stop(end + 0.03);
    };
    voice(1, note.wave ?? 'sine', shape);
    if (note.o) {
      const overtone = context.createGain();
      overtone.gain.value = note.o;
      overtone.connect(shape);
      voice(2, 'triangle', overtone);
    }
  }

  private glide(param: AudioParam, from: number, to: number, at: number, end: number): void {
    param.setValueAtTime(from, at);
    param.exponentialRampToValueAtTime(to, end);
  }

  private filter(type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
    const node = this.context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  }
}
