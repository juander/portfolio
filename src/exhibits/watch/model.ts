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

/** Antes de o visitante mexer, uma semana em ordem. */
export const start: readonly Night[] = Array.from({ length: VISIBLE }, () => 'ok');

/** O que a equipe tem na manhã seguinte à última noite. */
export type Morning = 'fine' | 'silent' | 'wait' | 'warned';

export function morning(nights: readonly Night[], watching: boolean): Morning {
  if (nights.at(-1) === 'ok') return 'fine';
  if (!watching) return errorAlert(nights) ? 'warned' : 'silent';
  return warns(watch(nights)) ? 'warned' : 'wait';
}

/**
 * Noites com falha de que ninguém sabe. Um aviso zera a conta; a falha que o vigia esperou e não se
 * repetiu era passageira, e também sai dela.
 */
export function unknown(nights: readonly Night[], watching: boolean): number {
  let count = 0;
  nights.forEach((_, index) => {
    const result = morning(nights.slice(0, index + 1), watching);
    if (result === 'silent' || result === 'wait') count++;
    else if (result === 'warned' || watching) count = 0;
  });
  return count;
}
