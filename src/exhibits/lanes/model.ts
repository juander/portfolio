/** Fila com vagas limitadas: as tarefas longas chegaram primeiro, depois algumas curtas e, por último, a sua. */
export const SLOTS = 4;
export const MAX_RESERVED = 2;

export type Kind = 'heavy' | 'short';

/** Segundos. */
export const DURATION: Record<Kind, number> = { heavy: 30, short: 4 };
export const QUEUE: readonly Kind[] = [
  ...Array.from({ length: 8 }, () => 'heavy' as const),
  ...Array.from({ length: 4 }, () => 'short' as const),
];
export const YOURS = QUEUE.length - 1;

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
  /** Quanto a sua tarefa esperou. */
  yourWait: number;
  /** Quando termina a última longa. */
  heavyEnd: number;
}

export const summarize = (runs: readonly Run[]): Summary => ({
  yourWait: runs[YOURS]?.start ?? 0,
  heavyEnd: Math.max(...runs.filter(({ kind }) => kind === 'heavy').map(({ end }) => end)),
});

/** Fim do pior caso: a escala do desenho não muda com a escolha, para as durações serem comparáveis. */
export const HORIZON = Math.max(
  ...Array.from({ length: MAX_RESERVED + 1 }, (_, reserved) =>
    Math.max(...schedule(reserved).map(({ end }) => end)),
  ),
);
