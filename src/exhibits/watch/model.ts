/** O que uma rotina automática deixou registrado em uma noite. */
export type Night = 'ok' | 'partial' | 'error' | 'stuck' | 'missing';
export const outcomes: readonly Night[] = ['ok', 'partial', 'error', 'stuck', 'missing'];

export type Verdict = 'fine' | 'wait' | 'repeated' | 'error' | 'stuck' | 'missing';

export const VISIBLE = 7;

/** Uma falha parcial pode ser passageira; a mesma falha em duas noites seguidas, não. */
export function watch(nights: readonly Night[]): Verdict {
  const last = nights.at(-1) ?? 'missing';
  if (last === 'ok') return 'fine';
  if (last === 'partial') return nights.at(-2) === 'partial' ? 'repeated' : 'wait';
  return last;
}

export const warns = (verdict: Verdict): boolean => verdict !== 'fine' && verdict !== 'wait';

/** O alerta comum só existe quando alguém registra um erro. */
export const errorAlert = (nights: readonly Night[]): boolean => nights.at(-1) === 'error';

/** A última noite é o caso que o alerta comum não vê. */
export const sample: readonly Night[] = ['ok', 'ok', 'partial', 'ok', 'ok', 'ok', 'missing'];
