/**
 * A partitura da Sala de guerra, sem Web Audio: o fundo (um relógio e notas de marimba, com silêncio entre
 * elas) e um efeito curto por gesto. Tudo em Ré menor, para o efeito não brigar com o fundo.
 */

import { expiryOf, type Ledger, type Panel } from './model';
import type { TestEvent } from './play';
import type { RoomId, Choices } from './rules';

export const MOODS = ['calm', 'busy', 'outage', 'recover'] as const;
export type Mood = (typeof MOODS)[number];

/** Um toque: nota (ou ruído filtrado, com `n`) que nasce, decai e acaba. */
export interface Note {
  /** Frequência em Hz: da nota, ou do centro do filtro no ruído. */
  f: number;
  /** Frequência em que termina, quando desliza. */
  to?: number;
  /** Atraso, ataque e decaimento, em segundos. */
  at?: number;
  a: number;
  d: number;
  g: number;
  /** Teto do filtro passa-baixas; no ruído, a largura (Q). */
  lp: number;
  wave?: 'triangle';
  /** Volume do segundo harmônico. */
  o?: number;
  n?: true;
}

const D2 = 73.42;
const A2 = 110;
const C3 = 130.81;
const D3 = 146.83;
const F3 = 174.61;
const G3 = 196;
const A3 = 220;
const B3 = 233.08;
const C4 = 261.63;
const D4 = 293.66;
const E4 = 329.63;
const F4 = 349.23;
const G4 = 392;
const A4 = 440;
const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;

/** Uma de várias, em roda. */
const pickOf = (list: number[], i: number): number => list[i % list.length] ?? D4;

const note = (f: number, at: number, a: number, d: number, g: number, lp: number, more?: Partial<Note>) => ({
  f,
  at,
  a,
  d,
  g,
  lp,
  ...more,
});
const air = (f: number, at: number, a: number, d: number, g: number, q: number, to?: number): Note => ({
  f,
  at,
  a,
  d,
  g,
  lp: q,
  n: true,
  ...(to && { to }),
});
/** Uma frase: as mesmas características em notas sucessivas. */
const run = (notes: number[], gap: number, d: number, g: number, lp: number, o = 0.14): Note[] =>
  notes.map((f, i) => note(f, i * gap, 0.012, d, g, lp, { o }));
const wood = (f: number, to: number, at: number, d: number, g: number, lp: number): Note =>
  note(f, at, 0.006, d, g, lp, { to, wave: 'triangle' });

export const CUES = {
  on: () => run([D4, A4], 0.075, 0.28, 0.14, 1700),
  off: () => run([A4, D4], 0.065, 0.16, 0.11, 1300, 0),
  click: (v: number) => {
    const k = 1 + ((v % 3) - 1) * 0.03;
    return [
      air(960 * k, 0, 0.004, 0.018, 0.08, 2.5),
      note(310 * k, 0, 0.004, 0.032, 0.13, 1200, { to: 210 }),
    ];
  },
  copy: () => run([F4, C5], 0.055, 0.1, 0.11, 1800, 0),
  hover: (v: number) => [note(pickOf([A4, C5, G4], v), 0, 0.005, 0.045, 0.11, 1700)],
  pick: () => [wood(D4, G4, 0, 0.075, 0.16, 1400), air(760, 0, 0.006, 0.028, 0.11, 1.6)],
  drag: (v: number) => [air(pickOf([640, 720, 820], v), 0, 0.006, 0.032, 0.2, 1.4)],
  drop: () => [note(E4, 0, 0.006, 0.085, 0.12, 1100, { to: A3 })],
  fit: (v: number) => [
    note(155, 0, 0.005, 0.09, 0.2, 680, { to: 92 }),
    air(1100, 0, 0.004, 0.018, 0.07, 2.2),
    note(pickOf([D4, F4, A4], v), 0.038, 0.008, 0.19, 0.16, 1800, { o: 0.18 }),
  ],
  idle: () => [wood(E4, D4, 0, 0.075, 0.14, 920), wood(C4, A3, 0.09, 0.095, 0.13, 820)],
  blocked: () => [wood(168, 132, 0, 0.065, 0.15, 620), wood(146, 118, 0.06, 0.07, 0.12, 560)],
  remove: () => [wood(G4, C4, 0, 0.095, 0.13, 1200), air(580, 0.01, 0.005, 0.03, 0.045, 1.8)],
  port: () => [note(D5, 0, 0.005, 0.072, 0.12, 1900)],
  wire: (v: number) => [
    air(1350, 0, 0.004, 0.016, 0.075, 3),
    note(pickOf([D4, F4, A4], v), 0.015, 0.006, 0.14, 0.14, 1850, { o: 0.15 }),
  ],
  wired: () => [air(1300, 0, 0.004, 0.018, 0.07, 2.8), ...run([A4, D5], 0.07, 0.22, 0.14, 2000)],
  unwired: () => [wood(235, 185, 0, 0.07, 0.12, 750)],
  hour: () => [
    air(260, 0, 0.16, 0.42, 0.065, 1.4, 560),
    note(D4, 0.18, 0.012, 0.25, 0.11, 1600, { o: 0.1 }),
    note(A4, 0.3, 0.012, 0.25, 0.11, 1600, { o: 0.1 }),
  ],
  ack: () => run([F4, C5], 0.07, 0.16, 0.13, 1800, 0.1),
  test: () => [...run([D3, A3, D4], 0.085, 0.2, 0.15, 1600), air(420, 0.16, 0.04, 0.22, 0.045, 1.6, 760)],
  warn: () => run([A3, A3], 0.15, 0.12, 0.13, 1150, 0),
  absorbed: () => [
    note(130, 0, 0.006, 0.16, 0.19, 540, { to: 74 }),
    note(A3, 0.08, 0.015, 0.28, 0.12, 1350, { o: 0.1 }),
  ],
  outage: () => [note(112, 0, 0.008, 0.34, 0.24, 420, { to: 48 }), wood(B3, A3, 0.06, 0.48, 0.12, 780)],
  recover: () => run([D4, F4, A4], 0.095, 0.4, 0.13, 1800),
  held: () => run([D4, F4, A4, E5], 0.085, 0.7, 0.12, 1950),
  degraded: () => run([D4, G4, A4], 0.1, 0.65, 0.115, 1400, 0.1),
  fell: () => run([A3, F3, D3], 0.135, 0.68, 0.14, 850, 0.06),
} satisfies Record<string, (variant: number) => Note[]>;

export type Cue = keyof typeof CUES;

export const stepSeconds = (mood: Mood): number =>
  ({ calm: 0.42, busy: 0.27, outage: 0.56, recover: 0.36 })[mood];

/** O alívio é uma frase só: depois dela o fundo volta ao calmo. */
export const settles = (mood: Mood, step: number): boolean => mood === 'recover' && step >= 16;

/** Intervalo mínimo, em segundos, para o gesto repetido não virar rajada. */
export const GAP: Partial<Record<Cue, number>> = { hover: 0.055, drag: 0.11, on: 0.5 };

/** Uma letra por colcheia do compasso de 16; `.` é silêncio. */
const PITCH: Record<string, number> = { c: C4, D: D4, E: E4, F: F4, G: G4, A: A4, C: C5, e: E5 };
const MELODY: Record<Mood, string[]> = {
  calm: ['D....A....F...E.', 'D....C....A...G.', 'F....A....D...c.', 'G....F....E...D.'],
  busy: ['D.A..F.G..A.E.F.', 'D.C..A.G..F.E.D.'],
  outage: [],
  recover: ['D.F.A.e.D.A.C.A.'],
};
const BASS = [D3, F3, G3, A2];

/** Os toques do fundo num passo: relógio, melodia e, de vez em quando, um grave que logo se apaga. */
export function bedAt(mood: Mood, step: number): Note[] {
  const beat = step % 16;
  const bar = Math.floor(step / 16);
  if (mood === 'outage') {
    const notes: Note[] = [];
    if (beat % 4 === 0) notes.push(note(beat % 8 ? A2 : D2, 0, 0.035, 0.72, 0.09, 360));
    if (beat === 2 || beat === 10) notes.push(note(beat === 2 ? B3 : A3, 0, 0.03, 0.85, 0.068, 640));
    return notes;
  }
  const notes: Note[] = [];
  const busy = mood === 'busy';
  const strong = beat % 4 === 0;
  if (busy) notes.push(air(strong ? 860 : 680, 0, 0.004, 0.02, beat % 2 ? 0.018 : 0.034, 4.5));
  else if (mood === 'calm' && beat % 2 === 0)
    notes.push(air(strong ? 740 : 620, 0, 0.004, 0.022, strong ? 0.055 : 0.032, 3.5));
  const phrases = MELODY[mood];
  const pitch = PITCH[phrases[bar % phrases.length]?.[beat] ?? '.'];
  if (pitch) {
    const [attack, decay, gain, lp, o] = busy
      ? [0.01, 0.36, strong ? 0.095 : 0.072, 1750, 0.18]
      : mood === 'calm'
        ? [0.014, 0.68, 0.108, 1380, 0.15]
        : [0.016, 0.72, 0.086, 1850, 0.16];
    notes.push(note(pitch, 0, attack, decay, gain, lp, { o }));
  }
  if (busy && strong) notes.push(note(pickOf([D3, A2, C3, A2], beat / 4), 0, 0.018, 0.42, 0.075, 550));
  if (mood === 'calm' && beat === 0) notes.push(note(pickOf(BASS, bar), 0, 0.03, 0.95, 0.075, 600));
  if (mood === 'recover' && beat % 8 === 0) notes.push(note(beat ? F3 : D3, 0, 0.025, 1, 0.068, 700));
  return notes;
}

/** A pressa é do teste e das 20h: montar uma sala que começa em gargalo continua calmo. */
export function moodOf(running: boolean, crowding: number, strain: string | null): Mood {
  if (!running) return 'calm';
  if (strain === 'down') return 'outage';
  return strain || crowding > 0.75 ? 'busy' : 'calm';
}

/** O placar acusa alguém lesado: cobrado em dobro, sem ingresso, assento preso, recusado ou repetido. */
const wronged = (ledger: Ledger | null): boolean =>
  !!ledger && ledger.twice + ledger.late + ledger.locked + ledger.cut + ledger.duplicated > 0;

/** O efeito de um trecho do teste de carga. */
export function stageCue(
  event: TestEvent | null,
  { strain, vitals, ledger }: Pick<Panel, 'strain' | 'vitals' | 'ledger'>,
): Cue | null {
  switch (event) {
    case null:
    case 'lost':
      return null;
    case 'drop':
      return strain === 'down' ? 'outage' : 'absorbed';
    case 'recover':
      return 'recover';
    case 'warn':
    case 'expire-warn':
    case 'db-strain':
      return 'warn';
    case 'charge-audit':
      return wronged(ledger) ? 'warn' : 'absorbed';
    case 'net-split':
      return strain || wronged(ledger) ? 'outage' : 'absorbed';
    case 'expired':
      return strain || vitals.errors > 0 ? 'outage' : 'absorbed';
    case 'pay-breaker':
    case 'pay-queue':
      return 'absorbed';
    default:
      return strain ? 'outage' : 'warn';
  }
}

/** O som do resultado não pode desmentir o texto: só soa "aguentou" quando nada falhou na sala. */
export function verdictCue(room: RoomId, choices: Choices, panel: Panel): 'held' | 'degraded' | 'fell' {
  if (panel.strain === 'down') return 'fell';
  const exposed = room === 'machine' && !(choices.machine ?? []).includes('replicas');
  const expired = room === 'database' ? expiryOf(choices) : null;
  const stale = !!expired && (expired.strain !== null || expired.vitals.errors > 0);
  return panel.strain || exposed || stale || wronged(panel.ledger) ? 'degraded' : 'held';
}

/** O efeito de um acontecimento das 20h. */
export function nightCue(kind: string, severity: 'info' | 'warn' | 'fail'): Cue {
  if (severity === 'fail') return 'outage';
  if (severity === 'warn') return 'warn';
  return kind === 'lost' ? 'absorbed' : 'recover';
}
