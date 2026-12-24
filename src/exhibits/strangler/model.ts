/** Um sistema em oito partes, cada uma atendendo um grupo de pessoas. Números ilustrativos. */
export const PARTS = 8;
export const PEOPLE = 10;
/** A parte nova que traz um defeito escondido: a terceira, para o visitante não repetir o mesmo clique à toa. */
export const DEFECT = 2;

/**
 * `old` e `new` atendem. `broken` é a parte nova com defeito no ar; `returned`, ela de volta ao antigo.
 * `stopped` e `halted` estão paradas, do lado novo ou do antigo, porque o sistema inteiro parou.
 */
export type Part = 'old' | 'new' | 'broken' | 'returned' | 'stopped' | 'halted';

export type Stage =
  'start' | 'switching' | 'down' | 'returning' | 'back' | 'moved' | 'failed' | 'returned' | 'done';

export interface Frame {
  stage: Stage;
  parts: readonly Part[];
}

const all = (part: Part): Part[] => Array.from({ length: PARTS }, () => part);

export const idle: Frame = { stage: 'start', parts: all('old') };

/** Troca tudo de uma vez: o sistema para na troca e o defeito não o deixa voltar. */
export function swap(): Frame[] {
  const parts = all('stopped');
  parts[DEFECT] = 'broken';
  return [
    { stage: 'switching', parts: all('stopped') },
    { stage: 'down', parts },
  ];
}

/** Desfazer a troca inteira também para tudo. */
export function rollback(): Frame[] {
  return [
    { stage: 'returning', parts: all('halted') },
    { stage: 'back', parts: all('old') },
  ];
}

/** Um passo atrás da facade: passa a próxima parte ou devolve a que falhou. No fim, recomeça. */
export function step({ stage, parts }: Frame): Frame {
  if (stage === 'done') return idle;
  const next = [...parts];
  if (stage === 'failed') {
    next[DEFECT] = 'returned';
    return { stage: 'returned', parts: next };
  }
  const index = next.indexOf('old');
  next[index] = index === DEFECT ? 'broken' : 'new';
  if (index === DEFECT) return { stage: 'failed', parts: next };
  return { stage: next.includes('old') || !next.includes('returned') ? 'moved' : 'done', parts: next };
}

const unattended: readonly Part[] = ['broken', 'stopped', 'halted'];

/** Pessoas sem atendimento neste instante. */
export const unserved = ({ parts }: Frame): number =>
  parts.filter((part) => unattended.includes(part)).length * PEOPLE;
