import type { Lang } from '../../lib/lang';
import { PARTS } from './model';

interface StranglerText {
  facade: string;
  legacy: string;
  services: string;
  slider: string;
  none: string;
  all: string;
  some: (migrated: number, legacy: number) => string;
}

export const text: Record<Lang, StranglerText> = {
  pt: {
    facade: 'Fachada',
    legacy: 'Legado',
    services: 'Serviços novos',
    slider: 'Partes migradas',
    none: `Nada migrado. O legado atende as ${PARTS} partes.`,
    all: `As ${PARTS} partes migradas. O legado pode ser desligado.`,
    some: (migrated, legacy) =>
      `${migrated} de ${PARTS} partes ${migrated === 1 ? 'migrada' : 'migradas'}. O legado ainda atende ${legacy}.`,
  },
  en: {
    facade: 'Facade',
    legacy: 'Legacy',
    services: 'New services',
    slider: 'Migrated parts',
    none: `Nothing migrated. The legacy system serves all ${PARTS} parts.`,
    all: `All ${PARTS} parts migrated. The legacy system can be shut down.`,
    some: (migrated, legacy) =>
      `${migrated} of ${PARTS} parts migrated. The legacy system still serves ${legacy}.`,
  },
};

export function describe(migrated: number, lang: Lang): string {
  if (migrated === 0) return text[lang].none;
  if (migrated === PARTS) return text[lang].all;
  return text[lang].some(migrated, PARTS - migrated);
}
