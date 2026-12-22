import type { Lang } from '../../lib/lang';
import { ARRIVALS, type Arrival, type State } from './model';

interface OverflowText {
  local: string;
  cloud: string;
  waiting: string;
  send: Record<Arrival, string>;
  down: string;
  enough: string;
  shared: (local: number, cloud: number) => string;
  tripped: string;
  skipped: string;
  left: (waiting: number) => string;
}

export const text: Record<Lang, OverflowText> = {
  pt: {
    local: 'Máquina local',
    cloud: 'Nuvem',
    waiting: 'Esperando',
    send: { peak: `Pico: chegam ${ARRIVALS.peak}`, calm: `Calmaria: chegam ${ARRIVALS.calm}` },
    down: 'Nuvem fora do ar',
    enough: 'A máquina local deu conta de tudo.',
    shared: (local, cloud) => `${local} na máquina local e ${cloud} na nuvem.`,
    tripped: 'A nuvem falhou duas vezes e o circuito abriu.',
    skipped: 'Circuito aberto: ninguém perde tempo tentando a nuvem.',
    left: (waiting) =>
      waiting === 0
        ? 'Ninguém espera.'
        : `${waiting} ${waiting === 1 ? 'pedido espera' : 'pedidos esperam'} vaga na máquina local.`,
  },
  en: {
    local: 'Local machine',
    cloud: 'Cloud',
    waiting: 'Waiting',
    send: { peak: `Peak: ${ARRIVALS.peak} arrive`, calm: `Quiet: ${ARRIVALS.calm} arrive` },
    down: 'Cloud is down',
    enough: 'The local machine handled everything.',
    shared: (local, cloud) => `${local} on the local machine and ${cloud} in the cloud.`,
    tripped: 'The cloud failed twice and the circuit opened.',
    skipped: 'Circuit open: nobody wastes time trying the cloud.',
    left: (waiting) =>
      waiting === 0
        ? 'Nobody is waiting.'
        : `${waiting} ${waiting === 1 ? 'request waits' : 'requests wait'} for a local slot.`,
  },
};

export function describe(state: State, lang: Lang): string {
  const { enough, shared, tripped, skipped, left } = text[lang];
  if (state.failed > 0) return `${tripped} ${left(state.waiting)}`;
  if (state.skipped) return `${skipped} ${left(state.waiting)}`;
  if (state.cloud > 0) return `${shared(state.local, state.cloud)} ${left(state.waiting)}`;
  return enough;
}
