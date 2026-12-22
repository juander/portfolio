import type { Lang } from '../../lib/lang';

interface TopologyText {
  choose: string;
  publishes: string;
  receives: string;
  idle: string;
  silent: string;
  written: string;
}

export const text: Record<Lang, TopologyText> = {
  pt: {
    choose: 'Escolha um evento',
    publishes: 'publica',
    receives: 'recebe',
    idle: 'troca eventos, mas não este',
    silent: 'não troca eventos',
    written: 'As partes do sistema e os eventos, em texto',
  },
  en: {
    choose: 'Choose an event',
    publishes: 'publishes',
    receives: 'receives',
    idle: 'exchanges events, but not this one',
    silent: 'does not exchange events',
    written: 'The parts of the system and the events, as text',
  },
};
