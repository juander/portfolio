import type { Lang } from '../../lib/lang';
import { DEMAND, evaluate, stations, type LineState, type Station, type StationId } from './model';

interface BenchText {
  /** Nome da etapa, forma usada como sujeito ("a revisão") e como lugar ("na revisão"). */
  stations: Record<StationId, { label: string; named: string; at: string }>;
  capacity: [before: string, after: string];
  jam: string;
  reinforce: string;
  reset: string;
  start: (throughput: number, at: string) => string;
  better: (before: number, after: number, named: string) => string;
  same: (throughput: number, at: string, queue: number) => string;
}

export const text: Record<Lang, BenchText> = {
  pt: {
    stations: {
      pedido: { label: 'Pedido', named: 'o pedido', at: 'no pedido' },
      regra: { label: 'Regra de negócio', named: 'a regra de negócio', at: 'na regra de negócio' },
      codigo: { label: 'Código', named: 'o código', at: 'no código' },
      revisao: { label: 'Revisão', named: 'a revisão', at: 'na revisão' },
      producao: { label: 'Produção', named: 'a produção', at: 'na produção' },
    },
    capacity: ['até', 'por semana'],
    jam: 'gargalo',
    reinforce: 'Reforçar',
    reset: 'Recomeçar',
    start: (throughput, at) =>
      `Entram ${DEMAND} pedidos por semana e saem\u00a0${throughput}. O trabalho para ${at}.`,
    better: (before, after, named) =>
      `A vazão subiu de ${before} para ${after} por semana. Agora quem limita é ${named}.`,
    same: (throughput, at, queue) =>
      `A vazão continua em ${throughput} por semana. A fila ${at} segue crescendo ${queue} por semana.`,
  },
  en: {
    stations: {
      pedido: { label: 'Request', named: 'the request', at: 'at the request' },
      regra: { label: 'Business rule', named: 'the business rule', at: 'at the business rule' },
      codigo: { label: 'Code', named: 'the code', at: 'at the code' },
      revisao: { label: 'Review', named: 'the review', at: 'at the review' },
      producao: { label: 'Production', named: 'production', at: 'at production' },
    },
    capacity: ['up to', 'per week'],
    jam: 'bottleneck',
    reinforce: 'Reinforce',
    reset: 'Start over',
    start: (throughput, at) =>
      `${DEMAND} requests come in per week and\u00a0${throughput} go out. Work stops ${at}.`,
    better: (before, after, named) =>
      `Throughput rose from ${before} to ${after} per week. Now the limit is ${named}.`,
    same: (throughput, at, queue) =>
      `Throughput stays at ${throughput} per week. The queue ${at} keeps growing by ${queue} per week.`,
  },
};

export function describe(state: LineState, lang: Lang): string {
  const words = text[lang];
  const before = evaluate(null);
  const { named, at } = words.stations[(stations[state.bottleneck] as Station).id];
  const queue = state.growth[state.bottleneck] ?? 0;
  if (state.reinforced === null) return words.start(state.throughput, at);
  if (state.throughput > before.throughput) return words.better(before.throughput, state.throughput, named);
  return words.same(state.throughput, at, queue);
}
