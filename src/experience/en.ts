import { BUDGET, EXPIRY, MINUTES_PER_HOUR, PAY_SLOW, REPLICAS, SEATS, STORM } from './model';
import type { Outcome, Report, WhatIf } from './model';
import { enPlay, timesOver } from './en-play';
import {
  changeOf,
  clock,
  count,
  money,
  percent,
  plural,
  shortOf,
  timeOf,
  told,
  type NightText,
} from './text';

const c = (value: number) => count(value, 'en');
const on = (minute: number) => clock(minute, 'en');
const minutes = (value: number) => (value === 1 ? '1 minute' : `${value} minutes`);
const people = (value: number) => `${c(value)} ${plural(value, 'person', 'people')}`;
const upper = (phrase: string) => phrase.charAt(0).toUpperCase() + phrase.slice(1);
/** The map only goes down too when it depends on what got stuck. */
const withMap = (map: number) =>
  map < 0.95 ? `${percent(1 - map)} of the map failed with it` : 'purchases failed with the map still up';
const ENDS: Record<Outcome, string> = { held: 'held', degraded: 'degraded', fell: 'gone down' };

/** The outcome in one sentence, with nothing but what the night showed. */
const tally = (report: Report): string => {
  const { downMinutes, sold, undue, duplicated, refunded, locked, minutes: steps } = report;
  const back = steps.at(-1)?.map ?? 0;
  const site = !downMinutes
    ? 'The site never went down.'
    : `The site was down for ${minutes(downMinutes)}${back >= 0.5 ? ' and came back' : ' and ended the night that way'}.`;
  const rest =
    undue >= 1
      ? `, with ${c(undue)} wrong ${plural(undue, 'charge', 'charges')} to sort out`
      : duplicated >= 1 && !refunded
        ? `, with ${c(duplicated)} ${plural(duplicated, 'seat', 'seats')} sold to two owners`
        : locked >= 1
          ? `, with ${c(locked)} seats locked by people who never paid`
          : refunded >= 1
            ? `, with ${people(refunded)} refunded and left without a seat`
            : '';
  return `${site} ${c(sold)} of ${c(SEATS)} tickets sold${rest}.`;
};

const change = ({ room, pieces, before }: Pick<WhatIf, 'room' | 'pieces' | 'before'>): string => {
  const { added, removed, kept } = changeOf({ pieces, before });
  const names = (list: readonly (keyof typeof enPlay.pieces)[]) =>
    list.map((piece) => `“${enPlay.pieces[piece].name}”`).join(' and ');
  const time = timeOf(room, 'en');
  if (added.length && removed.length) return `with ${names(added)} instead of ${names(removed)} at ${time}`;
  if (added.length) return `with ${names(added)}${kept.length ? ' as well' : ''} at ${time}`;
  return `without ${names(removed)}${kept.length ? `, just with ${names(kept)},` : ''} at ${time}`;
};

export { enPlay };

export const en: NightText = {
  ...enPlay,
  opening: {
    lines: [
      `It is 2 pm. At 8 pm a show goes on sale, and the system is yours.`,
      `One machine, one database, ${money(BUDGET, 'en')} and two people.`,
    ],
    rules: 'Read the dashboard, choose, and test.',
    notice: 'Illustrative numbers.',
    withSound: 'Enter with sound',
    silent: 'Enter in silence',
  },
  outcomes: {
    held: { title: 'It held', text: tally },
    degraded: { title: 'It degraded', text: tally },
    fell: { title: 'It went down', text: tally },
  },
  report: {
    title: 'Report of the night',
    sold: 'Tickets sold',
    refused: 'Attempts refused with seats left',
    duplicated: 'Seats sold twice',
    undue: 'Wrong charges',
    refunded: 'Refunded automatically',
    locked: 'Seats locked in a hold',
    cost: 'Cost of the night',
    hours: 'Build hours',
    down: 'Downtime',
    soldOut: ({ soldOutAt, fullAt, locked, sold }) => {
      if (soldOutAt !== null)
        return locked >= 1
          ? `No free seat since ${on(soldOutAt)}: ${c(locked)} locked in a hold`
          : `Sold out at ${on(soldOutAt)}`;
      if (fullAt === null) return 'Did not sell out';
      return `No free seat at ${on(fullAt)}; ${c(shortOf({ sold, locked }))} short, from unpaid holds`;
    },
    longestWait: 'Longest wait for confirmation',
    minutes: (value) => (value === 1 ? '1 minute' : `${value} minutes`),
    gaveWay: 'Where it gave way',
    chain: 'Where it came from',
    whatIf: {
      held: 'What was holding the night up',
      lost: 'One swap that would have changed the night',
      none: 'What would have changed the night',
    },
    noSwap: 'No single swap would change the outcome.',
    noPair: 'Not even two swaps would change the outcome: the path changes from the start.',
    back: (time) => `Back to ${time}`,
    copy: 'Copy the link to this night',
    copied: 'Link copied',
    again: 'Start over',
    related: 'The same problem, in a real case',
    notice: 'Illustrative model, with numbers made up to fit in a few minutes.',
  },
  during: {
    expired: ', when the cache expired',
    slow: ', with the provider slow',
  },
  causes: {
    cpu: ({ piece, minute, values: [came, fits] }, regretted) =>
      told(
        regretted,
        {
          bigger: 'At 2 pm you chose the bigger machine',
          replicas: 'At 2 pm you added ten replicas',
          cdn: 'At 2 pm the CDN took half of the load, and one machine was left',
        }[piece as string] ?? 'At 2 pm you kept the same machine',
        `at ${on(minute)}, ${c(came)} requests per second reached the application and ${c(fits)} fit`,
      ),
    alone: ({ minute }, regretted) =>
      told(
        regretted,
        'At 2 pm everything stayed on a single machine',
        `at ${on(minute)} the only machine stopped, and the site went three minutes without it`,
      ),
    connections: ({ minute, during, values: [asked, limit] }, regretted) =>
      told(
        regretted,
        `At 3 pm the connection limit stayed at ${c(limit)}`,
        `at ${on(minute)}${during ? en.during[during] : ''}, the ten replicas asked for ${c(asked)} connections and the database took ${c(limit)}`,
      ),
    scaled: ({ minute, during, values: [asked, limit] }, regretted) =>
      told(
        regretted,
        'At 7:58 pm you added ten more machines',
        `at ${on(minute)}${during ? en.during[during] : ''}, all ${REPLICAS * 2} asked for ${c(asked)} connections and the database took ${c(limit)}`,
      ),
    pool: ({ minute, values: [came, limit] }, regretted) =>
      told(
        regretted,
        `At 3 pm the application was left with ${c(limit)} connections`,
        `at ${on(minute)}, ${c(came)} requests per second were competing for ${c(limit)} connections`,
      ),
    reads: ({ piece, minute, values: [reads, demand] }, regretted) =>
      told(
        regretted,
        piece
          ? 'At 3 pm you took care of the connections, and the map kept coming from the database'
          : 'At 3 pm the map kept coming from the database',
        `at ${on(minute)}, ${c(reads)} reads per second asked the database for ${timesOver(demand)}`,
      ),
    expired: ({ minute, aside, values: [reads, fits] }, regretted) =>
      told(
        regretted,
        'At 3 pm you added the cache',
        `at ${on(minute)} the whole cache expired, ${c(reads)} reads per second went to the ${aside ? 'read replica' : 'database'} at once${reads > fits ? `, and ${c(fits)} fit` : ', and the connections could not keep up'}`,
      ),
    copy: ({ minute, values: [reads, fits] }, regretted) =>
      told(
        regretted,
        'At 3 pm the map moved to the read replica',
        `at ${on(minute)}, ${c(reads)} reads per second arrived, and the read replica can take ${c(fits)}`,
      ),
    contention: ({ minute, values: [active] }, regretted) =>
      told(
        regretted,
        'At 3 pm you let the database open up to 500 connections',
        `at ${on(minute)}, ${c(active)} active connections were competing for the 16 database cores`,
      ),
    held: ({ minute, map, values: [, limit] }, regretted) =>
      told(
        regretted,
        'At 4:30 pm the purchase kept waiting for the provider',
        `at ${on(minute)}, each ${PAY_SLOW} s wait held one of the ${c(limit)} connections, and ${withMap(map)}`,
      ),
    storm: ({ minute, map }, regretted) =>
      told(
        regretted,
        'At 4:30 pm you chose to try again',
        `at ${on(minute)}, each purchase became up to ${STORM} calls to a provider that was already slow, and ${withMap(map)}`,
      ),
    threads: ({ piece, minute, map, values: [wanted, limit] }, regretted) =>
      told(
        regretted,
        piece === 'retry'
          ? 'At 4:30 pm you chose to try again'
          : 'At 4:30 pm the purchase kept waiting for the provider',
        `at ${on(minute)}, the application could hold ${c(limit)} requests at once, waiting purchases asked for ${c(wanted)} slots, and ${withMap(map)}`,
      ),
    'gave-up': ({ minute, amount }, regretted) =>
      told(
        regretted,
        'At 4:30 pm the purchase kept waiting for the provider',
        `from ${on(minute)} on, with an ${PAY_SLOW} s wait, ${c(amount)} buyers closed the page before the answer`,
      ),
    breaker: ({ minute, amount }, regretted) =>
      told(
        regretted,
        'At 4:30 pm you decided to stop calling the slow provider',
        `from ${on(minute)} on, ${c(amount)} purchase attempts were refused on the spot`,
      ),
    flicker: ({ amount }) =>
      `Out of every 100 charges, 3 fail for no reason, and ${c(amount)} were lost that way. A single retry, with a limit, recovers most of them.`,
    provider: ({ minute, values: [came, fits] }, regretted) =>
      told(
        regretted,
        'At 7:58 pm the whole crowd was let in',
        `at ${on(minute)}, ${c(came)} purchases per second arrived and the provider charges ${c(fits)}`,
      ),
    isolated: ({ minute, amount }, regretted) =>
      told(
        regretted,
        'At 7 pm you decided to refuse on the isolated side',
        `at ${on(minute)} the line went down again, and ${c(amount)} attempts were told no with seats left`,
      ),
    unrehearsed: ({ room, piece, minute, values: [hours, team] }, regretted) =>
      told(
        regretted,
        `At ${timeOf(room, 'en')} the build went past the team’s ${team} hours${piece ? `, with “${en.pieces[piece].name}”` : ''}`,
        `at ${on(minute)}, with ${hours} hours of build for ${team} of team, an error nobody had rehearsed stopped sales for ${(hours - team) * MINUTES_PER_HOUR} minutes`,
      ),
    processing: ({ values: [wait], amount }, regretted) =>
      told(
        regretted,
        'At 4:30 pm the charge moved to the queue',
        `up to ${c(amount)} purchases sat in “processing” at once${wait > 0 ? `, some for ${minutes(wait)}` : ''}`,
      ),
    throttled: ({ minute, values: [missing, dropped] }, regretted) =>
      told(
        regretted,
        'At 7:58 pm you added the waiting room',
        missing >= 200
          ? `at ${on(minute)}, with people still in the waiting room, there were ${c(missing)} seats left to sell`
          : `${c(dropped)} buyers gave up in the waiting room`,
      ),
    twice: ({ piece, amount }, regretted) =>
      told(
        regretted,
        piece
          ? 'At 6 pm you handled the late payment, and the repeated charge was left open'
          : 'At 6 pm the repeated charge was left open',
        `${c(amount)} ${plural(amount, 'person was', 'people were')} charged twice`,
      ),
    late: ({ piece, amount, values: [wait, impatient] }, regretted) =>
      told(
        regretted,
        piece
          ? 'At 6 pm the key solved the repetition, not the delay'
          : 'At 6 pm nobody handled late payments',
        wait > EXPIRY
          ? `the queue reached ${minutes(wait)}, the hold expired at ${EXPIRY}, and the worker charged ${people(amount)} without checking: they got no ticket`
          : `${people(amount)} paid ${impatient ? 'with the hold expired or the page already closed' : 'after the hold had expired'}, and got no ticket`,
      ),
    refunded: ({ amount }, regretted) =>
      told(
        regretted,
        'At 6 pm you added the automatic refund',
        `the refund returned the money of ${people(amount)}, who got no seat`,
      ),
    abandoned: ({ amount, values: [refused] }, regretted) =>
      told(
        regretted,
        'At 6 pm the hold lost its expiry',
        `${c(amount)} seats ended the night locked by people who never paid${refused >= 100 ? `, and ${c(refused)} buyers were told there were no seats` : ''}`,
      ),
    overlap: ({ minute, amount }, regretted) =>
      told(
        regretted,
        'At 7 pm you let both sides sell',
        `at ${on(minute)} the line went down again, and ${c(amount)} ${plural(amount, 'seat', 'seats')} got two owners`,
      ),
    quota: ({ amount, values: [left] }, regretted) =>
      told(
        regretted,
        'At 7 pm you split the seats between the regions',
        left >= 100
          ? `one region sold out its share, ${c(amount)} attempts were told no, and the other had ${c(left)} seats left`
          : `one region sold out its share early, and ${c(amount)} attempts were told no while seats remained in the other`,
      ),
  },
  whatIf: ({ room, pieces, before, outcome }) =>
    `${upper(change({ room, pieces, before }))}, it would have ${ENDS[outcome]}.`,
  pair: ({ swaps: [one, two], outcome }) =>
    `${upper(change(one))}, and ${change(two)}, it would have ${ENDS[outcome]}.`,
};
