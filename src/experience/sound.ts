/**
 * O som do túnel, sintetizado na hora: um zumbido grave, ar passando e um eco longo. Só existe depois de um
 * gesto. Nada do que ele diz falta na tela.
 */

const VOLUME = 0.16;
/** Entradas e saídas graduais, em segundos. */
const FADE = 1.6;

export class Sound {
  private readonly master: GainNode;
  private readonly room: GainNode;
  private readonly air: GainNode;
  private readonly breath: BiquadFilterNode;
  private readonly voices: OscillatorNode[];
  private readonly noise: AudioBuffer;
  private on = false;

  /** O contexto nasce no próprio gesto, antes de este módulo chegar: há navegador que só aceita assim. */
  constructor(private readonly context: AudioContext) {
    const master = (this.master = this.gain(0));
    const room = (this.room = this.gain(1));
    const air = (this.air = this.gain(0.05));
    const breath = (this.breath = this.filter('bandpass', 320, 0.7));
    this.noise = this.hiss(4);
    const hum = this.gain(0.5);
    const echo = context.createConvolver();
    echo.buffer = this.cave(3.6);
    const wet = this.gain(0.7);
    const ceiling = this.filter('lowpass', 1400, 0.3);
    room.connect(ceiling);
    room.connect(echo).connect(wet).connect(ceiling);
    ceiling.connect(master).connect(context.destination);

    const dark = this.filter('lowpass', 150, 0.6);
    // Fundamental, quinta e oitava, um pouco fora do lugar: o batimento lento é o que soa como túnel.
    this.voices = [55, 55.35, 82.6, 110.2].map((frequency, i) => {
      const voice = context.createOscillator();
      voice.type = i < 2 ? 'sawtooth' : 'sine';
      voice.frequency.value = frequency;
      const level = this.gain(i < 2 ? 0.34 : 0.16);
      voice.connect(level).connect(dark);
      voice.start();
      return voice;
    });
    dark.connect(hum).connect(room);

    const wind = context.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    wind.connect(breath).connect(air).connect(room);
    wind.start();
  }

  /** Liga ou desliga aos poucos. Desligado, o contexto dorme e não gasta processador. */
  async toggle(on: boolean): Promise<boolean> {
    this.on = on;
    if (this.context.state === 'closed') return false;
    if (on) {
      try {
        await this.context.resume();
      } catch {
        this.on = false;
        return false;
      }
    }
    if (this.on !== on || (this.context.state as AudioContextState) === 'closed') return false;
    this.slide(this.master.gain, on ? VOLUME : 0, on ? FADE : 0.35);
    if (on) return true;
    await new Promise((done) => setTimeout(done, 420));
    if (!this.on && this.context.state === 'running') {
      try {
        await this.context.suspend();
      } catch {
        // Contexto pode ter sido fechado durante o fade.
      }
    }
    return true;
  }

  /** A fila adensa o ar; quando algo cede, o zumbido desafina de leve. */
  mood(crowding: number, strained: boolean): void {
    this.slide(this.air.gain, 0.05 + 0.16 * crowding, 1.2);
    this.slide(this.breath.frequency, 320 + 260 * crowding, 1.2);
    this.voices.forEach((voice, i) => this.slide(voice.detune, strained ? (i % 2 ? -38 : 14) : 0, 1.8));
  }

  /** Uma peça encaixada: um toque curto e grave. */
  knock(strength = 1): void {
    const { context } = this;
    const now = context.currentTime;
    const body = context.createOscillator();
    const level = this.gain(0);
    body.frequency.setValueAtTime(118, now);
    body.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(0.9 * strength, now + 0.006);
    level.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    body.connect(level).connect(this.room);
    body.start(now);
    body.stop(now + 0.4);
  }

  /** Encaixe que não ajuda: dois pulsos curtos descendentes. */
  idle(): void {
    const { context } = this;
    const now = context.currentTime;
    for (const [offset, freq] of [
      [0, 140],
      [0.09, 98],
    ] as const) {
      const body = context.createOscillator();
      const level = this.gain(0);
      body.frequency.setValueAtTime(freq, now + offset);
      body.frequency.exponentialRampToValueAtTime(freq * 0.72, now + offset + 0.07);
      level.gain.setValueAtTime(0, now + offset);
      level.gain.linearRampToValueAtTime(0.35, now + offset + 0.005);
      level.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09);
      body.connect(level).connect(this.room);
      body.start(now + offset);
      body.stop(now + offset + 0.11);
    }
  }

  /** A câmera avança: o ar passa e se afasta. */
  rush(seconds: number): void {
    const { context } = this;
    const now = context.currentTime;
    const gust = context.createBufferSource();
    gust.buffer = this.noise;
    const shape = this.filter('bandpass', 180, 0.8);
    const level = this.gain(0);
    shape.frequency.setValueAtTime(180, now);
    shape.frequency.linearRampToValueAtTime(620, now + seconds * 0.55);
    shape.frequency.linearRampToValueAtTime(160, now + seconds * 1.6);
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(0.34, now + seconds * 0.5);
    level.gain.linearRampToValueAtTime(0, now + seconds * 1.7);
    gust.connect(shape).connect(level).connect(this.room);
    gust.start(now);
    gust.stop(now + seconds * 1.8);
  }

  /** A falha tira o som, que volta devagar. */
  cut(hold = 1.5): void {
    const { gain } = this.room;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, 0.02);
    gain.setTargetAtTime(1, now + hold, 0.7);
  }

  private slide(param: AudioParam, value: number, seconds: number): void {
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, seconds / 3);
  }

  private gain(value: number): GainNode {
    const node = this.context.createGain();
    node.gain.value = value;
    return node;
  }

  private filter(type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
    const node = this.context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  }

  private hiss(seconds: number): AudioBuffer {
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(1, seconds * sampleRate, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Resposta de um túnel comprido: ruído que se apaga devagar e perde o agudo no caminho. */
  private cave(seconds: number): AudioBuffer {
    const { sampleRate } = this.context;
    const length = seconds * sampleRate;
    const buffer = this.context.createBuffer(2, length, sampleRate);
    for (const channel of [0, 1]) {
      const data = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        const smooth = 0.28 - 0.24 * t;
        last += (Math.random() * 2 - 1 - last) * smooth;
        data[i] = last * (1 - t) ** 3;
      }
    }
    return buffer;
  }
}
