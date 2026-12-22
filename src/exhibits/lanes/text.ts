import type { Lang } from '../../lib/lang';
import { schedule, summarize } from './model';

interface LanesText {
  heavy: string;
  short: string;
  reserved: string;
  slider: string;
  slots: (reserved: number) => string;
  result: (shortWait: number, heavyEnd: number) => string;
}

export const text: Record<Lang, LanesText> = {
  pt: {
    heavy: 'tarefa pesada',
    short: 'tarefa curta',
    reserved: 'vaga só para curtas',
    slider: 'Vagas só para tarefas curtas',
    slots: (reserved) =>
      ['Uma fila só, por ordem de chegada.', 'Uma vaga só para as curtas.'][reserved] ??
      `${reserved} vagas só para as curtas.`,
    result: (shortWait, heavyEnd) =>
      `As curtas esperam ${shortWait} s em média, e a última pesada termina em ${heavyEnd} s.`,
  },
  en: {
    heavy: 'heavy task',
    short: 'short task',
    reserved: 'slot for short tasks only',
    slider: 'Slots for short tasks only',
    slots: (reserved) =>
      ['A single queue, first come, first served.', 'One slot for short tasks only.'][reserved] ??
      `${reserved} slots for short tasks only.`,
    result: (shortWait, heavyEnd) =>
      `Short tasks wait ${shortWait} s on average, and the last heavy one finishes at ${heavyEnd} s.`,
  },
};

export function describe(reserved: number, lang: Lang): string {
  const { shortWait, heavyEnd } = summarize(schedule(reserved));
  const { slots, result } = text[lang];
  return `${slots(reserved)} ${result(shortWait, heavyEnd)}`;
}
