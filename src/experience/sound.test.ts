import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sound } from './sound';
import type { Cue } from './score';

/** Um contexto de áudio de mentira: só conta o que foi agendado. */
function fake() {
  let started = 0;
  const param = () => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
    cancelScheduledValues: () => {},
  });
  const node = () => {
    const self = {
      connect: (to: unknown) => to,
      start: () => (started += 1),
      stop: () => {},
      type: '',
      buffer: null,
      gain: param(),
      frequency: param(),
      Q: param(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    };
    return self;
  };
  const context = {
    currentTime: 0,
    state: 'running',
    sampleRate: 100,
    destination: {},
    createGain: node,
    createBiquadFilter: node,
    createOscillator: node,
    createBufferSource: node,
    createDynamicsCompressor: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
    resume: async () => {},
    suspend: async () => {},
  };
  return { context, started: () => started };
}

const make = () => {
  const audio = fake();
  const heard: Cue[] = [];
  const sound = new Sound(audio.context as unknown as AudioContext, (cue) => heard.push(cue));
  return { ...audio, heard, sound };
};

describe('tocador', () => {
  afterEach(() => vi.useRealTimers());

  it('desligado, não agenda nada', async () => {
    vi.useFakeTimers();
    const { sound, started, heard, context } = make();
    sound.cue('click');
    await vi.advanceTimersByTimeAsync(500);
    expect(started()).toBe(0);
    await sound.toggle(true);
    const off = sound.toggle(false);
    await vi.advanceTimersByTimeAsync(1000);
    await off;
    context.currentTime = 9;
    await vi.advanceTimersByTimeAsync(500);
    sound.cue('click');
    expect(started()).toBe(0);
    expect(heard).toEqual([]);
  });

  it('o mesmo gesto em rajada soa uma vez só', async () => {
    vi.useFakeTimers();
    const { sound, heard, context } = make();
    await sound.toggle(true);
    for (const at of [0, 0.01, 0.05, 0.2]) {
      context.currentTime = at;
      sound.cue('drag');
    }
    expect(heard).toEqual(['drag', 'drag']);
    sound.dispose();
  });

  it('descartado, o fundo para', async () => {
    vi.useFakeTimers();
    const { sound, started, context } = make();
    await sound.toggle(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(started()).toBeGreaterThan(0);
    sound.dispose();
    const before = started();
    context.currentTime = 30;
    await vi.advanceTimersByTimeAsync(500);
    expect(started()).toBe(before);
  });
});
