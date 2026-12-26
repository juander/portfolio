import { describe, expect, it } from 'vitest';
import { panelOf } from './model';
import { CUES, MOODS, bedAt, moodOf, nightCue, settles, stageCue, stepSeconds, verdictCue } from './score';
import { roomOf, rooms, type Choices, type PieceId, type RoomId } from './rules';

const ends = (note: { at?: number; a: number; d: number }) => (note.at ?? 0) + note.a + note.d;

describe('partitura da sala', () => {
  it('nenhum som sustenta: não há zumbido contínuo', () => {
    const notes = [
      ...Object.values(CUES).flatMap((cue) => cue(0)),
      ...MOODS.flatMap((mood) => Array.from({ length: 64 }, (_, i) => bedAt(mood, i)).flat()),
    ];
    for (const note of notes) {
      expect(ends(note)).toBeLessThan(1.3);
      expect(note.g).toBeGreaterThan(0);
      expect(note.g).toBeLessThanOrEqual(0.25);
    }
  });

  it('o fundo calmo respira e a carga alta anda mais depressa', () => {
    const steps = Array.from({ length: 64 }, (_, i) => bedAt('calm', i));
    expect(steps.filter((step) => !step.length).length).toBeGreaterThan(16);
    expect(stepSeconds('busy')).toBeLessThan(stepSeconds('calm'));
    expect(stepSeconds('outage')).toBeGreaterThan(stepSeconds('calm'));
  });

  it('todo efeito soa e encaixar sobe a cada peça', () => {
    for (const cue of Object.values(CUES)) expect(cue(0).length).toBeGreaterThan(0);
    const top = (variant: number) =>
      Math.max(
        ...CUES.fit(variant)
          .filter((note) => !note.n)
          .map((note) => note.f),
      );
    expect(top(1)).toBeGreaterThan(top(0));
  });

  it('só há pressa durante o teste: montar em gargalo continua calmo', () => {
    expect(moodOf(false, 1, 'down')).toBe('calm');
    expect(moodOf(true, 0.2, null)).toBe('calm');
    expect(moodOf(true, 0.9, null)).toBe('busy');
    expect(moodOf(true, 0.2, 'cpu')).toBe('busy');
    expect(moodOf(true, 0.2, 'down')).toBe('outage');
  });

  it('cada evento do teste e das 20h tem o efeito certo', () => {
    const calm = panelOf('machine', { machine: ['replicas'] }, 'after');
    const down = { ...calm, strain: 'down' as const };
    expect(stageCue('drop', down)).toBe('outage');
    expect(stageCue('drop', calm)).toBe('absorbed');
    expect(stageCue('recover', calm)).toBe('recover');
    expect(stageCue('net-split', calm)).not.toBeNull();
    expect(stageCue('charge-audit', calm)).not.toBeNull();
    expect(stageCue('expired', calm)).toBe('absorbed');
    expect(nightCue('lost', 'fail')).toBe('outage');
    expect(nightCue('lost', 'info')).toBe('absorbed');
    expect(nightCue('warmup', 'info')).toBe('recover');
    expect(nightCue('slow', 'warn')).toBe('warn');
    expect(nightCue('collapse', 'fail')).toBe('outage');
  });

  it('o alívio dura uma frase e volta ao calmo', () => {
    expect(settles('recover', 15)).toBe(false);
    expect(settles('recover', 16)).toBe(true);
    expect(settles('outage', 64)).toBe(false);
  });

  it('o som do resultado não desmente o texto', () => {
    // As salas de antes bem resolvidas: senão o gargalo delas aparece no placar desta.
    const before: Choices = {
      machine: ['replicas', 'cdn'],
      database: ['cache', 'pooler'],
      payment: ['queue', 'breaker'],
      charge: ['key', 'saga'],
    };
    const cue = (room: RoomId, picked: PieceId[]) => {
      const choices: Choices = { ...before, [room]: picked };
      return verdictCue(room, choices, panelOf(room, choices, 'after'));
    };
    // Sem réplicas, as 14h terminam com o texto dizendo que o site saiu do ar.
    expect(cue('machine', ['bigger'])).not.toBe('held');
    expect(cue('machine', ['cdn'])).not.toBe('held');
    for (const { id } of rooms) {
      if (id === 'door') continue;
      const inside = [...roomOf(id).pieces];
      const sets = inside.reduce<PieceId[][]>((all, p) => [...all, ...all.map((set) => [...set, p])], [[]]);
      expect(
        sets.map((set) => cue(id, set)),
        id,
      ).toContain('held');
    }
  });
});
