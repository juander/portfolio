import type { Lang } from '../lib/lang';
import { closingCopy } from './closing-copy';
import type { OpeningEvent } from './closing-model';
import { piecesOf, type Cause, type Choices, type Minute, type Report } from './model';
import { count, percent, type NightText } from './text';

/** O que a tela das 20h diz de cada evento. Puro: texto e painel saem do mesmo minuto. */

export interface Said {
  head: string;
  body: string;
}

/** O que o painel das 20h mostra: a legenda usa a mesma conta. */
export const errorsOf = ({ vitals }: Pick<Minute, 'vitals'>): string => percent(vitals.errors);

/** Vendidos no painel das 20h: arredonda como o relatório, para os dois mostrarem o mesmo total no fim. */
export const soldOf = ({ sold }: Pick<Minute, 'sold'>, lang: Lang): string => count(Math.round(sold), lang);

export function sayEvent(
  event: OpeningEvent,
  minute: Minute,
  choices: Choices,
  report: Report,
  regretted: (cause: Cause) => boolean,
  full: NightText,
): Said {
  const ev = closingCopy[full.lang].opening.events;
  const has = (piece: (typeof pieces)[number]) => pieces.includes(piece);
  const pieces = piecesOf(choices);
  const errors = errorsOf(minute);
  const failing = errors === '0%' ? null : errors;
  // Quem não atende ninguém não absorve, não recusa e não divide nada: a frase diz só isso.
  const off = minute.served === 0;
  const bought = Math.round(minute.buying * 100);
  switch (event.kind) {
    case 'unrehearsed':
      return { head: ev.unrehearsed.head, body: ev.unrehearsed.body(report.hours) };
    case 'warmup':
      return event.severity === 'fail'
        ? { head: ev.warmupFail.head, body: ev.warmupFail.body(errors) }
        : { head: ev.warmupOk.head, body: off ? ev.off : ev.warmupOk.body(failing) };
    case 'slow': {
      const { head } = ev.slow;
      if (off) return { head, body: ev.off };
      if (has('queue')) return { head, body: ev.slow.queue(failing) };
      if (has('breaker')) return { head, body: ev.slow.breaker(bought, failing) };
      const calls = has('retry') ? 'storm' : 'held';
      if (minute.strain === 'threads') return { head, body: ev.slow.threads[calls](errors) };
      return { head, body: ev.slow[calls](bought, percent(1 - minute.map)) };
    }
    case 'expired':
      return { head: ev.expired.head, body: off ? ev.off : ev.expired.body(has('copy'), failing) };
    case 'split':
      return {
        head: ev.split.head,
        body: off ? ev.off : ev.split[has('both') ? 'both' : has('quota') ? 'quota' : 'refuse'],
      };
    case 'lost':
      if (!has('replicas')) return ev.lostAlone;
      return {
        head: ev.lostReplicas.head,
        body: off ? ev.off : ev.lostReplicas.body(has('machines') ? 19 : 9, failing),
      };
    case 'collapse': {
      const { gaveWay } = report;
      return {
        head: ev.collapseHead,
        body: gaveWay
          ? full.causes[gaveWay.id](gaveWay, regretted(gaveWay))
          : full.outcomes[report.outcome].text(report),
      };
    }
  }
}

/** Abaixo disto, o que se vendeu depois da queda não muda a frase: a venda parou mesmo. */
const STOPPED = 200;

/** A frase do fim, com o total que está na tela. */
export function sayEnd(report: Report, collapseMinute: number | null, full: NightText): string {
  const { ended } = closingCopy[full.lang].opening;
  if (report.outcome !== 'fell' || collapseMinute === null) return ended.through(report);
  const after = report.sold - (report.minutes[collapseMinute]?.sold ?? 0);
  return after < STOPPED ? ended.stopped(report) : ended.limping(report);
}
