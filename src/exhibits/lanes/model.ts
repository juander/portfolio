/** Fila com vagas limitadas: as tarefas pesadas chegaram primeiro e as curtas, logo depois. Tempos em segundos. */
export const SLOTS = 4;
export const MAX_RESERVED = SLOTS - 1;

export type Kind = 'heavy' | 'short';

const DURATION: Record<Kind, number> = { heavy: 20, short: 4 };
export const QUEUE: readonly Kind[] = [
  ...Array.from({ length: 8 }, () => 'heavy' as const),
  ...Array.from({ length: 12 }, () => 'short' as const),
];

export interface Run {
  kind: Kind;
  slot: number;
  start: number;
  end: number;
}

/**
 * Quem começa quando. As últimas `reserved` vagas só aceitam tarefa curta; as outras pegam a primeira da fila.
 * O resultado segue a ordem de `QUEUE`.
 */
export function schedule(reserved: number): Run[] {
  const freeAt = Array.from({ length: SLOTS }, () => 0);
  const runs: Run[] = [];
  const waiting = QUEUE.map((kind, index) => ({ kind, index }));
  while (waiting.length > 0) {
    const options = freeAt.flatMap((start, slot) => {
      const next = waiting.findIndex(({ kind }) => slot < SLOTS - reserved || kind === 'short');
      return next < 0 ? [] : [{ start, slot, next }];
    });
    const { start, slot, next } = options.reduce((best, option) =>
      option.start < best.start ? option : best,
    );
    const [{ kind, index }] = waiting.splice(next, 1) as [{ kind: Kind; index: number }];
    const end = start + DURATION[kind];
    freeAt[slot] = end;
    runs[index] = { kind, slot, start, end };
  }
  return runs;
}

export interface Summary {
  /** Espera média das curtas, arredondada. */
  shortWait: number;
  /** Quando termina a última pesada. */
  heavyEnd: number;
}

export function summarize(runs: readonly Run[]): Summary {
  const shorts = runs.filter(({ kind }) => kind === 'short');
  const heavies = runs.filter(({ kind }) => kind === 'heavy');
  return {
    shortWait: Math.round(shorts.reduce((sum, { start }) => sum + start, 0) / shorts.length),
    heavyEnd: Math.max(...heavies.map(({ end }) => end)),
  };
}

/** Fim do pior caso: a escala do desenho não muda com a escolha, para as durações serem comparáveis. */
export const HORIZON = Math.max(
  ...Array.from({ length: SLOTS }, (_, reserved) => Math.max(...schedule(reserved).map(({ end }) => end))),
);
