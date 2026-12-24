import { FORECAST, PAY_SLOW, POOL, STORM, WARMUP } from './model';
import { clock, count, money, percent, seconds, type PlayText } from './text';

const c = (value: number) => count(value, 'en');
const on = (minute: number) => clock(minute, 'en');
/** How many times over the demand asks for the database CPU. */
export const timesOver = (demand: number) =>
  demand < 1.15
    ? 'more CPU than it has'
    : `${demand.toLocaleString('en-US', { maximumFractionDigits: 1 })} times its CPU`;
const cap = (conn: { pool: number; limit: number }) => c(Math.min(conn.pool, conn.limit));
const fail = (v: { errors: number }) => `${percent(v.errors)} of requests fail.`;
/** What happens to the map when purchases are stuck waiting for the provider. */
const mapToo = (map: number) =>
  map < 0.95
    ? `The map suffers too: ${percent(1 - map)} of it fails.`
    : 'The map stays up, because it does not go through there.';
const chargeOk = () => 'To the provider, all three charges succeeded. None shows up as an error.';
const regionOk = () => 'Each region answers that it is up.';
const doorOk = () => 'The dashboard still shows the forecast test. The crowd is outside of it.';
const chargeSit = (twice: string, late = 'Another paid and got no seat.') =>
  `One customer was charged twice: ${twice} ${late}`;

export const enPlay: PlayText = {
  lang: 'en',
  sender: 'Promoter',
  ui: {
    look: 'See the pieces',
    hint: 'Drag a piece onto the drawing. Or pick the piece, then the place.',
    held: (piece, places) =>
      `${piece}: ${places === 1 ? 'the place is open' : `pick one of the ${places} open places`} on the drawing.`,
    placed: (piece, left, hours) => `${piece}: in place. ${left} and ${hours} left.`,
    swapped: (piece, other) => `${piece} took the place of ${other}.`,
    removed: (piece) => `${piece}: off the drawing. The money and the hours are back.`,
    missed: (piece) => `${piece} went back to the tray. Drop it on one of the open places.`,
    unwired: 'That connection leads nowhere. Try another one.',
    take: 'Remove',
    price: (cost, hours) => `${cost ? money(cost, 'en') : 'No cost'}, ${hours} h`,
    hours: (value) => `${value} h`,
    at: (node) => `Place: ${node}`,
    amid: (from, to) => `Place between ${from} and ${to}`,
    copies: (number, name) => `${name}, ${number} machines`,
    perSecond: (value) => `${value} per second`,
    queued: (value) => `${value} in line`,
    cpu: (share) => `${share} of the CPU`,
    connections: (used, limit) => `${used} of ${limit} connections`,
    threads: (used, limit) => `${used} of ${limit} slots taken`,
    testing: (value) => `Load test: ${value} requests per second.`,
    lost: {
      warnOne: 'The test is about to shut this machine down.',
      warnMany: 'The test is about to shut one machine down.',
      head: 'Shut down by the test',
      tag: 'stopped',
      downAll: (queue, errors) => `Everything stopped: ${queue} in line, ${errors} errors.`,
      downDynamic: (queue, errors) => `Map and checkout stopped: ${queue} in line, ${errors} errors.`,
      absorbed: (others, cpu) => `The other ${others} absorb it, at ${cpu} CPU.`,
      back: 'The machine is back.',
      whyOne:
        'Every machine stops someday, from a fault or an update. The test shut yours down, and there was no other to take over.',
      whyMany:
        'Every machine stops someday, from a fault or an update. The test shut one down, and the others kept serving.',
    },
    expired: 'Now the whole cache expires at once.',
    skip: 'Go to the result',
    goOn: 'Got it, continue',
    was: (value) => `before, ${value}`,
    sound: { on: 'Turn sound on', off: 'Turn sound off' },
  },
  labels: {
    load: 'Arriving',
    queue: 'In the queue',
    cpu: 'Machine CPU',
    database: 'Database CPU',
    connections: 'Database connections',
    mean: 'Average response',
    p99: 'The 1% that waits most (p99)',
    errors: 'Failed requests',
    perSecond: 'per second',
    waiting: 'waiting',
    of: (used, limit) => `${used} of ${limit}`,
    ledger: {
      sold: 'Tickets sold',
      refused: 'Refused attempts',
      cut: 'Refused with seats left',
      twice: 'Charged twice',
      late: 'Paid and got no ticket',
      refunded: 'Refunded automatically',
      duplicated: 'Seats with two owners',
      locked: 'Seats locked away',
      longestWait: 'Longest wait for confirmation',
    },
    money: 'Money',
    hours: 'Team hours',
    over: (hours) => `${hours} h more than the team has. It goes live unrehearsed.`,
    pieces: 'Pieces',
    before: 'Before',
    after: 'After the test',
    gain: 'What got better',
    cost: 'What it cost',
    best: 'Where it would be the best choice',
    name: 'This is called',
    test: 'Run the load test',
    redo: 'Redo',
    next: 'Move on',
    open: 'Open sales',
  },
  rooms: {
    machine: {
      title: 'One machine for everything',
      situation: {
        start: 'The presale is live and the only machine is at 95%. More people arrive in minutes.',
      },
      message:
        'The fan club is already complaining it is slow, and the radio spot airs at 2:30. We cannot hold it.',
      misleading: {
        start: ({ vitals }) =>
          `The average is ${seconds(vitals.mean, 'en')} and looks acceptable. One in every hundred waits ${seconds(vitals.p99, 'en')} or more.`,
      },
      nothing: {
        name: 'Move on without touching it',
        best: 'When the peak has passed and changing things now is riskier than waiting.',
      },
    },
    database: {
      title: 'The queue moved',
      situation: {
        many: 'Ten idle machines, yet requests fail. In the database, almost everything is people viewing the map.',
        single:
          'Machine and database are idle, yet the queue grows. In the database, almost everything is the seat map.',
        small:
          'The machine is at its limit, but queries are waiting for something too. Mostly people viewing the map.',
        choked:
          'The machine is past its ceiling and drops most requests before the database. Nothing here helps.',
      },
      message: 'The sponsor wants the live seat map on the big screen at 5 pm. Will it load fast by then?',
      misleading: {
        many: ({ vitals }) => `Machine CPU at ${percent(vitals.cpu)}. By that number, everything is fine.`,
        single: ({ vitals }) =>
          `Machine at ${percent(vitals.cpu)}, database at ${percent(vitals.database)}. Nobody looks busy.`,
        small: ({ vitals }) =>
          `The database is at ${percent(vitals.database)}. It looks like the machine is the only problem.`,
        choked: ({ vitals }) =>
          `The database is at ${percent(vitals.database)}, idle: traffic cannot even reach it.`,
      },
      nothing: {
        name: 'Move on without touching it',
        best: 'When there are few reads and connections to spare.',
      },
    },
    payment: {
      title: 'The payment provider got slow',
      situation: {
        dragged:
          'The payment provider went from 0.3 s to 8 s. Purchases are rare, and the seat map stopped loading.',
        apart: 'The payment provider went from 0.3 s to 8 s. The map loads, but most purchases fail.',
        worse:
          'The provider went from 0.3 s to 8 s. The map was already failing, and now each purchase holds a connection.',
        calm: 'The provider went from 0.3 s to 8 s. The map loads, but many people give up halfway through.',
      },
      message: 'The provider says it will be back to normal “soon”. Meanwhile, please do not stop selling.',
      misleading: {
        dragged: () => 'The first alarm is on the map, which charges nobody.',
        apart: ({ vitals }) =>
          `Only ${percent(vitals.errors)} of requests fail. Purchases are few and get lost in the total.`,
        worse: () => 'The map alarm is the old one. It looks like the same problem.',
        calm: ({ vitals }) =>
          `The average is ${seconds(vitals.mean, 'en')}. Buyers wait ${seconds(PAY_SLOW, 'en')}.`,
      },
      nothing: {
        name: 'Wait for the provider',
        best: 'When few purchases happen at once and there are connections to spare: one less piece to maintain.',
      },
    },
    charge: {
      title: 'Charged twice, or for nothing',
      situation: {
        queue: chargeSit(
          'the queue redelivered.',
          'Another lost the hold; the worker charged without checking.',
        ),
        breaker: chargeSit('cut at 2 s, yet it went through.'),
        retry: chargeSit('the retry was not needed.'),
        direct: chargeSit('they clicked again.', 'Another closed the page, and the charge went through.'),
      },
      message:
        'Screenshots of card statements are going around. Legal wants to know if this happens again at 8 pm.',
      misleading: { queue: chargeOk, breaker: chargeOk, retry: chargeOk, direct: chargeOk },
      nothing: {
        name: 'Handle them one by one',
        best: 'When there are a few a day and someone can call each person.',
      },
    },
    network: {
      title: 'Two regions, one line',
      situation: {
        plain:
          'The line between regions went down. The main database is on one side; three in ten purchases come from the other.',
        saga: 'The line between regions went down. The main database is on one side; three in ten purchases come from the other.',
      },
      message: 'The isolated region is the city hosting the show. If they cannot buy, it makes the news.',
      misleading: { plain: regionOk, saga: regionOk },
      nothing: null,
    },
    door: {
      title: 'Three times more people',
      situation: {
        many: 'The page is not open yet and the crowd is already here. Two minutes to go.',
        single: 'The crowd is already here. Without a load balancer, a new machine gets no traffic.',
      },
      message: 'We are live, with a countdown on screen. It opens at 8 pm sharp, right?',
      misleading: { many: doorOk, single: doorOk },
      nothing: null,
    },
  },
  pieces: {
    bigger: {
      name: 'Bigger machine',
      promise: 'Almost four times the power, same code.',
      gain: 'The CPU had room right away, and nobody touched the code.',
      cost: () =>
        'The swap restarted the machine and the site went down for a few minutes. There is still only one: if it stops, everything stops.',
      concept: 'Vertical scaling',
      best: 'Predictable load, far from the ceiling, in a system that cannot be split yet.',
    },
    replicas: {
      name: 'Ten replicas and a load balancer',
      promise: 'The load is shared, and one of them can go down.',
      gain: 'With ten serving, losing one costs 10% of the capacity.',
      cost: () =>
        `Sessions lived in memory: whoever was logged in got kicked out, and sessions moved to the database. Each replica can also open ${POOL} connections.`,
      concept: 'Horizontal scaling',
      best: 'Traffic above what one machine can take, or when stopping is not an option.',
    },
    cdn: {
      name: 'CDN',
      promise: 'Images and the page are served close to the audience.',
      gain: 'Half of the requests never reach the machine.',
      cost: () =>
        'The map and the purchase change every second and cannot be stored there. They still arrive in full.',
      concept: 'Edge caching',
      best: 'Many visits and few writes: news, storefront, promo page.',
    },
    cache: {
      name: 'Redis cache',
      promise: 'The map is served from memory.',
      gain: ({ has }) =>
        `Out of every 20 map reads, 19 never reach the database.${has('replicas') ? ' User sessions moved out of it too.' : ''}`,
      cost: ({ has, expired }) =>
        `The map sometimes shows a seat that was just taken. And what was stored together expires together: at that moment, ${expired.reads} reads per second came back at once${expired.errors ? ` and ${expired.errors} of requests failed` : has('copy') ? ', and the read replica held' : ', pushing the database close to its limit'}.`,
      concept: 'Cache stampede, when everything expires at once',
      best: 'Highly repeated reads, where data from seconds ago does no harm. The sale stays in the database.',
    },
    copy: {
      name: 'Read replica',
      promise: 'A second database, just for the map.',
      gain: 'Reads on one side, sales on the other. The map uses no main database connection.',
      cost: () =>
        'The copy lags behind. It is one more database to pay for and watch, and it has a ceiling too.',
      concept: 'Replication lag',
      best: 'Varied, heavy queries, such as reports and search, that a cache rarely hits.',
    },
    connections: {
      name: 'More connections',
      promise: 'The database takes 500, and each machine opens up to 50.',
      gain: 'The limit went up right away, with nothing to buy.',
      cost: () =>
        'The limit went up, not the capacity. Each connection takes memory and competes for the same 16 database cores.',
      concept: 'Contention',
      best: 'One or two machines waiting for a connection while the database sits idle.',
    },
    pooler: {
      name: 'Shared connections',
      promise: 'All machines share the same 100.',
      gain: 'Nobody is turned away at the database door. New arrivals wait their turn.',
      cost: () =>
        'The database has the same work to do, just in order. And it is one more piece that can stop.',
      concept: 'Connection pooler',
      best: 'Many machines, short queries and a database that still has room.',
    },
    retry: {
      name: 'Try again',
      promise: 'Gives up after 2 s and tries up to three times.',
      gain: 'It recovers charges that fail for no reason, about 3 in every 100.',
      cost: ({ has }) =>
        has('breaker')
          ? 'All three layers try three times each. The circuit breaker protects the provider, yet they keep retrying its error on the application.'
          : `The library, the service and the entry point each try three times. One purchase becomes up to ${STORM} calls to someone who was already slow.`,
      concept: 'Retry storm',
      best: 'Rare, short failures, with a single layer retrying and a limit to stop at.',
    },
    breaker: {
      name: 'Stop calling who does not answer',
      promise: 'After a few failures it does not even try. It checks now and then.',
      gain: 'A purchase no longer holds a connection, or a slot in the application, waiting for the provider.',
      cost: ({ has }) =>
        has('queue')
          ? 'Until the provider is back, the worker stops too. Nobody is refused, but confirmation is delayed.'
          : 'Until the provider is back, almost every purchase is refused on the spot.',
      concept: 'Circuit breaker',
      best: 'A dependency that fails for minutes, and a system that can live without it.',
    },
    queue: {
      name: 'Queue and worker',
      promise: 'The purchase joins a queue, and the charge happens later.',
      gain: 'The purchase releases the connection right away. The peak becomes a wait.',
      cost: () =>
        'The answer is now “processing”. The same message can arrive twice, and the worker charges without checking whether the hold still stands.',
      concept: 'Asynchronous processing, with at-least-once delivery',
      best: 'What can finish later with nobody staring at the screen: invoice, email, report.',
    },
    key: {
      name: 'One key per purchase',
      promise: 'Repeating the charge does not charge again.',
      gain: 'The key is saved first and travels with the charge. If it repeats, the provider returns the first answer.',
      cost: () =>
        'The provider has to accept the key, and ours have to be stored. It does not help whoever paid late: that charge was only made once.',
      concept: 'Idempotency',
      best: 'Anything that can repeat: queue, webhook, double click, timeout.',
    },
    saga: {
      name: 'Automatic refund',
      promise: 'Paid and got no seat, the money goes back by itself.',
      gain: 'Nobody is left with a charge and no ticket.',
      cost: ({ has }) =>
        has('key')
          ? 'They get the money back, not the seat. And the refund itself can fail and has to be followed up.'
          : 'They get the money back, not the seat. And whoever was charged twice stays that way: to the refund, the purchase worked.',
      concept: 'Saga, with a compensating action',
      best: 'Steps in different systems, with no rollback that reaches them all.',
    },
    forever: {
      name: 'Hold with no expiry',
      promise: 'Whoever reserved keeps the seat.',
      gain: 'A late payment finds the seat still there.',
      cost: () =>
        'In a rush, many open extra tabs or drop out. Those seats stay locked, and later buyers hear sold out.',
      concept: 'Lock with no expiry',
      best: 'Few people, seats to spare and someone to call whoever disappeared.',
    },
    refuse: {
      name: 'Refuse on the isolated side',
      promise: 'If it cannot reach the main database, it does not sell.',
      gain: 'No seat got two owners.',
      cost: () => 'Three in every ten buyers were told no, with seats left.',
      concept: 'Consistency during the partition, the C in CAP',
      best: 'When undoing costs more than losing the sale: numbered seat, hospital bed, balance.',
    },
    both: {
      name: 'Sell on both sides',
      promise: 'Each region sells with the map it has.',
      gain: 'The broken line refused nobody.',
      cost: ({ has }) =>
        has('saga')
          ? 'Both sides sold some of the same seats. The 6 pm refund returns the money, but someone is left without a seat.'
          : 'Both sides sold some of the same seats. When the line is back, someone reconciles them one by one.',
      concept: 'Availability during the partition, the A in CAP',
      best: 'When losing the sale costs more than apologizing: general admission, shopping cart.',
    },
    quota: {
      name: 'Split the seats beforehand',
      promise: 'Each region sells only its own share.',
      gain: 'Both sell without talking, and no seat repeats.',
      cost: () =>
        'The split is a guess: 40% of the seats for a region that brings 30% of the purchases. One sells out, the other has seats left.',
      concept: 'Escrow: splitting the stock to decide without talking',
      best: 'Stock that can be divided, and demand per region already known.',
    },
    open: {
      name: 'Open to everyone',
      promise: 'Everybody gets in at 8 pm.',
      gain: 'Nobody waits outside.',
      cost: () =>
        'It is three times the load you tested. Whoever gets an error refreshes the page and adds to it.',
      concept: 'Thundering herd',
      best: 'A system already tested with room above the highest peak.',
    },
    waiting: {
      name: 'Waiting room',
      promise: `${c(FORECAST)} requests per second get in. The rest see their place in line.`,
      gain: 'The load is back to what you tested.',
      cost: () =>
        'The wait is visible, some drop out outside, and selling out takes longer. It also took 3 team hours.',
      concept: 'Admission control',
      best: 'Many people, little stock and a set time.',
    },
    machines: {
      name: 'Add ten more machines',
      promise: `Twice the machines, ready at ${on(WARMUP)}.`,
      gain: 'The machines get room once the new ones join.',
      cost: ({ has }) =>
        has('pooler')
          ? `The first ${WARMUP} minutes go without them. The database gets no new connections, and no new capacity either.`
          : `The first ${WARMUP} minutes go without them. And each one arrives asking the same database for connections.`,
      concept: 'Autoscaling',
      best: 'A peak that grows gradually and a limit that really is in the machines.',
    },
  },
  nodes: {
    crowd: 'Audience',
    gate: 'Waiting room',
    cdn: 'CDN',
    balancer: 'Load balancer',
    app: 'Application',
    cache: 'Cache',
    pooler: 'Shared connections',
    database: 'Main database',
    copy: 'Read replica',
    queue: 'Queue',
    worker: 'Worker',
    breaker: 'Circuit breaker',
    payment: 'Payment provider',
    keys: 'Purchase keys',
    saga: 'Refund',
    'far-app': 'Second region',
    'far-seats': 'Second region seats',
  },
  refusals: {
    full: 'Two pieces fit here. Take one out to swap.',
    money: 'It does not fit in the money left.',
    balancer: 'Without a load balancer, a new machine gets no traffic.',
  },
  idle: {
    front: {
      replicas: 'A load balancer with one machine behind it just passes the queue along.',
      breaker: 'At the entrance, it would switch off the whole site because of payment.',
      queue: 'At the entrance, the queue holds people. The purchase would still wait for the provider.',
      retry: 'At the entrance, trying again repeats the whole purchase, not just the charge.',
      key: 'Here it stops the double click. The charge also repeats later, between the system and the provider.',
    },
    app: {
      cdn: 'Inside the application, the request has already arrived. A CDN sits earlier, close to the audience.',
      waiting: 'By this point the crowd is already in.',
    },
    read: { copy: 'It copies from the main database, so it sits next to it.' },
    door: { cache: 'Sales come through here too, and a sale is never decided from a copy.' },
    side: { pooler: 'Beside the database, nobody goes through it.' },
    charge: { saga: 'Before the charge there is nothing to undo yet.' },
    seat: { key: 'Here it protects the hold. What repeats is the charge.' },
    gate: { machines: 'A machine at the entrance serves nobody.' },
  },
  idleWires: {
    queue: 'Without the queue in between, the purchase waits for the worker as it waited for the provider.',
    key: 'The provider does not read our table: it gets the key along with the charge. Connect whoever charges.',
    saga: 'Telling the application returns nothing. The money is with the provider.',
  },
  wire: {
    queue: 'Pull from the application to the queue, and from the worker to the provider.',
    key: 'Pull from whoever makes the charge to the keys.',
    saga: 'Pull from the database, where the hold expired, to the refund. From there, to the provider.',
  },
  results: {
    fine: ({ vitals }) =>
      `Passed. The 1% that waits most takes ${seconds(vitals.p99, 'en')}, and nothing failed.`,
    spared: () => 'The map and the rest of the site are working.',
    expiredLater: ({ vitals }) =>
      `Passed the test, but failed when the cache expired: ${percent(vitals.errors)} of requests.`,
    cpu: ({ vitals, machines }) =>
      `${machines === 1 ? 'The machine hit its' : 'The machines hit their'} ceiling. ${fail(vitals)}`,
    down: () => 'The machine stopped, and there is no other.',
    'refused-connections': ({ vitals }) =>
      `The machines asked for ${c(vitals.connections.asked)} connections and the database takes ${c(vitals.connections.limit)}. ${fail(vitals)}`,
    pool: ({ vitals }) =>
      `All ${cap(vitals.connections)} pool connections are in use and the rest wait, with the database at ${percent(vitals.database)}. ${fail(vitals)}`,
    reads: ({ vitals, demand }) =>
      `The map still comes from the database and asks for ${timesOver(demand.main)}. ${fail(vitals)}`,
    expired: ({ vitals }) => `The cache expired and the database took everything at once. ${fail(vitals)}`,
    copy: ({ vitals }) => `The read replica hit its own ceiling. ${fail(vitals)}`,
    contention: ({ vitals }) =>
      `${c(vitals.connections.used)} active connections are competing for the same CPU, at ${percent(vitals.database)}. ${fail(vitals)}`,
    held: ({ vitals, map }) =>
      `Each purchase holds a connection for ${PAY_SLOW} s, and there are only ${cap(vitals.connections)}. ${mapToo(map)}`,
    storm: ({ map }) =>
      `Each purchase became up to ${STORM} calls, and all of them hold a connection. ${mapToo(map)}`,
    threads: ({ vitals, demand }) =>
      `The application holds ${c(vitals.threads.limit)} requests at once, and waiting purchases ask for ${c(demand.threads)} slots. Not even the map escapes: ${fail(vitals)}`,
  },
  purchases: (share, queued) => {
    const passed = Math.round(share * 100);
    if (queued)
      return passed === 100
        ? 'Every purchase joins the queue.'
        : `Out of every 100 purchases, ${passed} join the queue.`;
    return passed > 1
      ? `Out of every 100 purchases, ${passed} go through.`
      : `Out of every 100 purchases, ${passed ? 'only 1 goes' : 'none go'} through.`;
  },
  outage: {
    one: 'The test shut the machine down on purpose, and the site went dark.',
    oneFine: ({ vitals }) =>
      `Handled the load (p99 of ${seconds(vitals.p99, 'en')}), yet the test shut the machine down and the site went dark.`,
    many: 'The test shut one machine down on purpose, and the other nine absorbed it.',
  },
  ledger: (ledger, room) =>
    room === 'charge'
      ? `In a 20-minute test, ${c(ledger.twice)} were charged twice and ${c(ledger.late)} paid without getting a ticket.${ledger.refunded >= 1 ? ` ${c(ledger.refunded)} were refunded automatically.` : ''}${ledger.locked >= 1 ? ` ${c(ledger.locked)} seats stayed locked.` : ''}`
      : `In a 20-minute test, ${c(ledger.sold)} tickets sold and ${c(ledger.duplicated)} seats with two owners.${
          ledger.refused - ledger.cut >= 1
            ? ` With the line up, ${c(ledger.refused - ledger.cut)} attempts would already fail for other limits.`
            : ''
        }`,
  ledgerVerdict: (ledger, room) => {
    if (room === 'charge') {
      if (ledger.twice >= 1 && ledger.late >= 1)
        return `Undue charges remain: ${c(ledger.twice)} charged twice and ${c(ledger.late)} without a ticket.`;
      if (ledger.twice >= 1) return `${c(ledger.twice)} customers were still charged twice.`;
      if (ledger.late >= 1) return `${c(ledger.late)} people still paid without getting a ticket.`;
      if (ledger.refunded >= 1)
        return `No undue charge stood, yet ${c(ledger.refunded)} people paid and were refunded without a ticket.`;
      if (ledger.locked >= 1)
        return `No undue charges, yet ${c(ledger.locked)} seats stayed locked and unsold.`;
      return 'No undue charges and no locked seats.';
    }
    if (ledger.duplicated >= 1) return `${c(ledger.duplicated)} seats were sold to two people.`;
    if (ledger.cut >= 1)
      return `No duplicated seats, yet ${c(ledger.cut)} attempts could not buy with seats left.`;
    return `${c(ledger.sold)} tickets sold with no duplicated seats.`;
  },
};
