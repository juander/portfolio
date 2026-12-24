import { describe as group, expect, it } from 'vitest';
import { servedBy, simulate } from './engine';
import { drawingOf, fitOf, places, slots, wiringOf } from './board';
import {
  BUDGET,
  CONNECTIONS,
  POOL,
  REPLICAS,
  SEATS,
  TEAM_HOURS,
  costOf,
  decode,
  encode,
  hoursOf,
  isComplete,
  isValid,
  panelOf,
  piecesOf,
  place,
  prices,
  reportOf,
  rewind,
  rooms,
  sceneOf,
  waysOf,
  whatIf,
  type Choices,
  type Outcome,
  type PieceId,
  type Report,
  type RoomId,
} from './model';

/** Toda forma válida de chegar até depois da sala `count`. */
const pathsTo = (count: number): Choices[] =>
  rooms.slice(0, count).reduce<Choices[]>((paths, { id }) => paths.flatMap((path) => waysOf(path, id)), [{}]);

interface Played {
  choices: Choices;
  pieces: PieceId[];
  report: Report;
}
const nights: Played[] = pathsTo(rooms.length).map((choices) => ({
  choices,
  pieces: piecesOf(choices),
  report: reportOf(choices),
}));
const byCode = new Map(nights.map((night) => [encode(night.choices), night]));
const share = (outcome: Outcome, among = nights) =>
  among.filter(({ report }) => report.outcome === outcome).length / among.length;

/** Atalho para escrever uma noite: as peças caem na sala delas. */
const night = (...pieces: PieceId[]): Choices =>
  Object.fromEntries(rooms.map((room) => [room.id, room.pieces.filter((piece) => pieces.includes(piece))]));

group('todas as noites possíveis', () => {
  it('são milhares, completas e dentro do dinheiro', () => {
    expect(nights.length).toBeGreaterThan(10_000);
    expect(nights.every(({ choices }) => isComplete(choices) && costOf(choices) <= BUDGET)).toBe(true);
  });

  it('os três desfechos são alcançáveis, nenhum abaixo de 10%', () => {
    for (const outcome of ['held', 'degraded', 'fell'] as const)
      expect(share(outcome), outcome).toBeGreaterThanOrEqual(0.1);
  });

  it('os números fecham: nada negativo, nada além dos assentos', () => {
    const broken = nights.filter(
      ({ report }) =>
        report.sold < 0 ||
        report.sold + report.locked > SEATS + 1 ||
        [report.refused, report.duplicated, report.undue, report.refunded].some((v) => !(v >= 0)) ||
        report.minutes.some(
          ({ vitals }) => vitals.cpu > 1 || vitals.database > 1 || vitals.errors > 1 || vitals.errors < 0,
        ),
    );
    expect(broken).toEqual([]);
  });

  it('toda noite paga algum preço, mesmo a que aguenta', () => {
    const free = nights.filter(
      ({ report }) => report.cost + report.refused + report.undue + report.duplicated + report.locked === 0,
    );
    expect(free).toEqual([]);
    expect(nights.every(({ report }) => report.causes.length > 0)).toBe(true);
  });

  it('nenhuma noite é a melhor em tudo', () => {
    const best = {
      sold: Math.max(...nights.map(({ report }) => report.sold)),
      refused: Math.min(...nights.map(({ report }) => report.refused)),
      undue: Math.min(...nights.map(({ report }) => report.undue)),
      cost: Math.min(...nights.map(({ report }) => report.cost)),
    };
    expect(
      nights.some(
        ({ report }) =>
          report.sold === best.sold &&
          report.refused === best.refused &&
          report.undue === best.undue &&
          report.cost === best.cost,
      ),
    ).toBe(false);
  });

  it('toda falha aponta uma escolha feita, com hora', () => {
    for (const { choices, report } of nights) {
      if (report.outcome !== 'held' && !report.gaveWay) throw new Error(`sem causa: ${encode(choices)}`);
      if (report.outcome === 'held' && report.gaveWay) throw new Error(`culpa à toa: ${encode(choices)}`);
      for (const { room, piece, id } of report.causes) {
        const chosen = choices[room] ?? [];
        const right = piece ? chosen.includes(piece) : chosen.length === 0;
        if (!right) throw new Error(`${id} aponta ${piece} em ${encode(choices)}`);
      }
    }
  });

  it('as frases que comparam dizem a verdade: veio mais do que cabia', () => {
    const compared = [
      'cpu',
      'connections',
      'scaled',
      'pool',
      'copy',
      'contention',
      'provider',
      'unrehearsed',
    ];
    const wrong = nights.flatMap(({ report }) =>
      report.causes.filter(
        ({ id, values: [came, fits] }) => compared.includes(id) && !(came > fits && fits > 0),
      ),
    );
    expect(wrong).toEqual([]);
  });

  it('só culpa o provedor lento por conexões quando a compra espera por ele', () => {
    const wrong = nights.filter(({ choices, report }) => {
      const pieces = piecesOf(choices);
      const apart = pieces.includes('queue') || pieces.includes('breaker');
      return apart && report.causes.some(({ during }) => during === 'slow');
    });
    expect(wrong.map(({ choices }) => encode(choices))).toEqual([]);
  });

  it('a réplica de leitura além do teto responde por ela mesma, e só para quem a escolheu', () => {
    const overloaded = nights.filter(({ report }) => report.causes.some(({ id }) => id === 'copy'));
    expect(overloaded.length).toBeGreaterThan(100);
    expect(overloaded.every(({ pieces }) => pieces.includes('copy'))).toBe(true);
  });
});

group('não existe jogada pronta', () => {
  it('pelo menos três arquiteturas bem diferentes aguentam', () => {
    const different = [
      night('replicas', 'cache', 'breaker', 'key', 'refuse', 'machines'),
      night('cdn', 'connections', 'queue', 'key', 'refuse', 'waiting'),
      night('bigger', 'cache', 'breaker', 'saga', 'both', 'waiting'),
      night('replicas', 'cdn', 'copy', 'saga', 'quota', 'open'),
    ];
    for (const choices of different) expect(reportOf(choices).outcome, encode(choices)).toBe('held');
    different.forEach((a, i) =>
      different.slice(i + 1).forEach((b) => {
        const common = piecesOf(a).filter((piece) => piecesOf(b).includes(piece));
        expect(common.length, common.join()).toBeLessThanOrEqual(3);
      }),
    );
  });

  it('nenhuma peça sozinha garante a noite', () => {
    for (const { pieces } of rooms)
      for (const piece of pieces)
        expect(
          share(
            'held',
            nights.filter((n) => n.pieces.includes(piece)),
          ),
          piece,
        ).toBeLessThan(0.35);
  });

  it('a mais barata, a mais cara e a primeira de cada sala não aguentam', () => {
    const pick = (better: (a: PieceId, b: PieceId) => boolean): Choices =>
      rooms.reduce<Choices>((choices, { id, pieces }) => {
        const options = pieces.filter((piece) => typeof place(choices, id, piece) !== 'string');
        const chosen = options.reduce((a, b) => (better(b, a) ? b : a));
        return place(choices, id, chosen) as Choices;
      }, {});
    for (const choices of [
      pick((a, b) => prices[a].cost < prices[b].cost),
      pick((a, b) => prices[a].cost > prices[b].cost),
      pick(() => false),
    ])
      expect(reportOf(choices).outcome, piecesOf(choices).join()).not.toBe('held');
  });

  it('não fazer nada derruba a noite', () => {
    expect(reportOf(night('refuse', 'open')).outcome).toBe('fell');
  });

  it('nenhuma peça é melhor que outra da mesma sala em tudo, em todo contexto', () => {
    const scores = ({ report }: Played) => [
      report.sold,
      -report.refused,
      -report.undue - report.duplicated,
      -report.downMinutes,
      -report.cost,
      -report.hours,
    ];
    for (const { id, pieces } of rooms)
      for (const a of pieces)
        for (const b of pieces) {
          if (a === b) continue;
          const wins = nights.some((played) => {
            const chosen = played.choices[id];
            if (chosen?.length !== 1 || chosen[0] !== b) return false;
            const other = byCode.get(encode({ ...played.choices, [id]: [a] }));
            if (!other) return false;
            const theirs = scores(other);
            // Preço e horas são fixos: a vantagem tem de aparecer no que a noite mostra.
            return scores(played)
              .slice(0, 4)
              .some((score, index) => score > (theirs[index] ?? 0));
          });
          expect(wins, `${b} nunca ganha de ${a}`).toBe(true);
        }
  });

  it('peça demais prejudica: a mesma noite, com mais uma, deixa de aguentar', () => {
    const lean = night('replicas', 'cache', 'queue', 'key', 'refuse', 'waiting');
    expect(reportOf(lean).outcome).toBe('held');
    const worse = nights.filter(({ pieces, report }) => {
      if (report.outcome === 'held' || report.gaveWay?.id !== 'unrehearsed') return false;
      return pieces.some((extra) => {
        const without = byCode.get(encode(night(...pieces.filter((piece) => piece !== extra))));
        return without?.report.outcome === 'held';
      });
    });
    expect(worse.length).toBeGreaterThan(50);
    expect(worse.every(({ choices }) => hoursOf(choices) > TEAM_HOURS)).toBe(true);
  });
});

group('uma sala pesa na outra', () => {
  const visible = (id: RoomId, choices: Choices) =>
    JSON.stringify([sceneOf(id, choices), panelOf(id, choices, 'before')]);
  const pairs: [RoomId, RoomId][] = [
    ['machine', 'database'],
    ['machine', 'door'],
    ['database', 'payment'],
    ['payment', 'charge'],
    ['charge', 'network'],
  ];
  it.each(pairs)('a escolha em %s muda o que se vê em %s, sem contar o dinheiro', (from, to) => {
    const index = rooms.findIndex(({ id }) => id === from);
    const start = night('replicas', 'cache');
    const seen = waysOf(rewind(start, from), from).map((path) => {
      const full = rooms
        .slice(index + 1)
        .reduce<Choices>(
          (choices, { id }) => (id === to ? choices : { ...choices, [id]: start[id] ?? [] }),
          path,
        );
      return (
        JSON.stringify({ ...JSON.parse(visible(to, full))[0], money: 0, hours: 0 }) +
        JSON.stringify(JSON.parse(visible(to, full))[1])
      );
    });
    expect(new Set(seen).size).toBeGreaterThan(1);
  });

  it('resolver as 14h com réplicas cria o problema das 15h', () => {
    const { connections, errors } = panelOf('database', { machine: ['replicas'] }, 'before').vitals;
    expect(connections.asked).toBe(REPLICAS * POOL);
    expect(connections.limit).toBe(CONNECTIONS);
    expect(errors).toBeGreaterThan(0.1);
    expect(panelOf('machine', { machine: ['replicas'] }, 'after').vitals.errors).toBe(0);
  });

  it('às 14h a média parece boa e o p99 não', () => {
    const { mean, p99 } = panelOf('machine', {}, 'before').vitals;
    expect(mean).toBeLessThan(1);
    expect(p99).toBeGreaterThan(4 * mean);
  });

  it('máquina nova sem balanceador não é oferecida', () => {
    const refusalOf = (machine: PieceId[]) =>
      sceneOf('door', { ...night('refuse'), machine }).options.find(({ piece }) => piece === 'machines')
        ?.refusal;
    expect(refusalOf(['bigger'])).toBe('balancer');
    expect(refusalOf(['replicas'])).toBeNull();
  });
});

group('precisão técnica', () => {
  const base: PieceId[] = ['replicas', 'cache', 'queue', 'refuse', 'waiting'];

  it('quem espera segura a conexão: Little, no limite', () => {
    // 36 compras por segundo, 8 s cada: 288 conexões. Com 150, passa pouco mais da metade.
    expect(servedBy(CONNECTIONS, 0, 0, 36 * 8)).toBeCloseTo(CONNECTIONS / (36 * 8));
    expect(servedBy(CONNECTIONS, 0, 0, 36 * 0.3)).toBe(1);
  });

  it('a chave tira a repetição e não o atraso; a Saga tira o atraso e não a repetição', () => {
    const queue: PieceId[] = ['replicas', 'cache', 'queue', 'refuse', 'machines'];
    const [none, key, saga] = [simulate(night(...queue)), night(...queue, 'key'), night(...queue, 'saga')];
    expect(none.twice).toBeGreaterThan(0);
    expect(none.late).toBeGreaterThan(0);
    expect(simulate(key).twice).toBe(0);
    expect(simulate(key).late).toBeGreaterThan(0);
    expect(simulate(saga).twice).toBeGreaterThan(0);
    expect(reportOf(saga).refunded).toBeGreaterThan(0);
    expect(reportOf(saga).undue).toBe(Math.round(simulate(saga).twice));
  });

  it('cache e réplica nunca vendem o mesmo assento duas vezes; só vender dos dois lados faz isso', () => {
    expect(nights.every(({ pieces, report }) => pieces.includes('both') || report.duplicated === 0)).toBe(
      true,
    );
    expect(nights.some(({ report }) => report.duplicated > 0)).toBe(true);
  });

  it('tentar de novo sem quem corte piora o provedor lento', () => {
    const errors = (payment: PieceId[]) =>
      panelOf('payment', { machine: ['replicas'], database: ['cache'], payment }, 'after').vitals.errors;
    expect(errors(['retry'])).toBeGreaterThan(errors([]));
    expect(errors(['retry', 'breaker'])).toBe(0);
  });

  it('com o circuit breaker aberto, a compra direta é recusada; com fila, só espera', () => {
    const direct = simulate(night('replicas', 'cache', 'breaker', 'refuse', 'waiting'));
    expect(direct.losses.breaker?.amount).toBeGreaterThan(1000);
    expect(simulate(night(...base, 'breaker')).losses.breaker).toBeUndefined();
  });

  it('subir máquinas demora e multiplica as conexões pedidas', () => {
    const scaled = reportOf(night('replicas', 'cache', 'queue', 'key', 'refuse', 'machines'));
    const cause = scaled.causes.find(({ id }) => id === 'scaled');
    expect(cause?.values).toEqual([2 * REPLICAS * POOL, CONNECTIONS]);
    expect(cause?.minute).toBeGreaterThan(0);
  });

  it('mais conexões ajuda uma máquina só e atrapalha dez', () => {
    const errors = (machine: PieceId, database: PieceId[]) =>
      panelOf('database', { machine: [machine], database }, 'after').vitals.errors;
    expect(errors('bigger', ['connections'])).toBeLessThan(errors('bigger', []));
    expect(errors('replicas', ['connections'])).toBeGreaterThan(errors('replicas', []));
  });

  it('achado 2: com uma máquina, o pooler nunca abre mais conexões do que sem ele', () => {
    for (const machine of [[], ['bigger'], ['cdn']] as PieceId[][]) {
      const without = panelOf('database', { machine, database: [] }, 'after').vitals.connections;
      const withPooler = panelOf('database', { machine, database: ['pooler'] }, 'after').vitals.connections;
      expect(withPooler.pool).toBeLessThanOrEqual(without.pool);
      expect(withPooler.used).toBeLessThanOrEqual(without.used);
    }
  });

  it('achado 3: reserva sem prazo cobra às 20h com assentos presos e compradores recusados', () => {
    const open = reportOf(night('replicas', 'cache', 'queue', 'key', 'forever', 'refuse', 'open'));
    expect(open.outcome).not.toBe('held');
    expect(open.locked).toBeGreaterThan(8000);
    expect(open.refused).toBeGreaterThan(1000);
    expect(open.causes.map(({ id }) => id)).toContain('abandoned');
    const heldForever = share(
      'held',
      nights.filter((n) => n.pieces.includes('forever')),
    );
    const heldSaga = share(
      'held',
      nights.filter((n) => n.pieces.includes('saga')),
    );
    expect(heldForever).toBeLessThan(heldSaga);
  });

  it('achado 4: reserva vencida na fila devolve o assento antes de o worker cobrar atrasado', () => {
    const noSaga = reportOf(night('replicas', 'cache', 'queue', 'key', 'refuse', 'machines'));
    const withSaga = reportOf(night('replicas', 'cache', 'queue', 'key', 'saga', 'refuse', 'machines'));
    expect(noSaga.undue).toBeGreaterThan(500);
    expect(noSaga.sold).toBeGreaterThan(35_000);
    expect(withSaga.undue).toBe(0);
    expect(withSaga.refunded).toBeGreaterThan(500);
  });

  it('achado 6: painel distingue conexões usadas, tamanho do pool e limite do banco', () => {
    const one = panelOf('machine', {}, 'before').vitals.connections;
    expect(one.pool).toBe(POOL);
    expect(one.limit).toBe(CONNECTIONS);
    expect(one.used).toBeLessThanOrEqual(one.pool);
    const ten = panelOf('machine', { machine: ['replicas'] }, 'after').vitals.connections;
    expect(ten.pool).toBe(REPLICAS * POOL);
    expect(ten.limit).toBe(CONNECTIONS);
  });

  it('achado 7: mais conexões só cria disputa quando há muitas conexões ativas', () => {
    const cached = panelOf('database', { machine: ['replicas'], database: ['cache'] }, 'after').vitals;
    const cachedWide = panelOf(
      'database',
      { machine: ['replicas'], database: ['cache', 'connections'] },
      'after',
    ).vitals;
    expect(cachedWide.database).toBeCloseTo(cached.database, 2);
    const busy = panelOf('database', { machine: ['replicas'], database: ['connections'] }, 'after');
    expect(busy.strain).toBe('contention');
  });

  it('achado 8: sala de espera cobra horas às 19h58 e mantém refresh em caso de erro', () => {
    expect(prices.waiting.hours).toBeGreaterThan(0);
    const broken = simulate(night('bigger', 'cache', 'refuse', 'waiting'));
    expect(Math.max(...broken.minutes.map(({ rps }) => rps))).toBeGreaterThan(2000);
  });

  it('achado 9: cota registra recusas quando uma região esgota; dois lados vendem separados na partição', () => {
    const quota = reportOf(night('replicas', 'cache', 'queue', 'key', 'quota', 'waiting'));
    expect(quota.refused).toBeGreaterThan(0);
    expect(quota.causes.map(({ id }) => id)).toContain('quota');
    const both = simulate(night('replicas', 'cache', 'queue', 'key', 'both', 'open'));
    expect(both.duplicated).toBeGreaterThan(500);
    expect(both.sold + both.locked).toBeLessThanOrEqual(SEATS + 1);
  });

  it('achado 10: retry com circuit breaker ainda cobra carga na aplicação e repetição sem chave', () => {
    const onlyBreaker = panelOf(
      'payment',
      { machine: ['replicas'], database: ['cache'], payment: ['breaker'] },
      'after',
    ).vitals;
    const withRetry = panelOf(
      'payment',
      { machine: ['replicas'], database: ['cache'], payment: ['retry', 'breaker'] },
      'after',
    ).vitals;
    expect(withRetry.cpu).toBeGreaterThan(onlyBreaker.cpu);
    const noKeyBreaker = simulate(night('replicas', 'cache', 'breaker', 'refuse', 'waiting'));
    const noKeyBoth = simulate(night('replicas', 'cache', 'retry', 'breaker', 'refuse', 'waiting'));
    expect(noKeyBoth.twice).toBeGreaterThan(noKeyBreaker.twice);
  });

  it('painel de montagem (build) indica que não foi medido e não inventa carga', () => {
    const build = panelOf('machine', { machine: ['replicas'] }, 'build');
    expect(build.measured).toBe(false);
    expect(build.machines).toBe(REPLICAS);
    expect(build.strain).toBeNull();
    expect(build.vitals.cpu).toBe(0);
    expect(build.vitals.queue).toBe(0);
    expect(build.vitals.errors).toBe(0);
    expect(build.vitals.connections.used).toBe(0);
    expect(build.vitals.connections.pool).toBe(REPLICAS * POOL);
    expect(build.vitals.connections.limit).toBe(CONNECTIONS);
    expect(panelOf('machine', { machine: ['replicas'] }, 'after').measured).toBe(true);
  });
});

group('montar', () => {
  it('a rival troca de lugar, a terceira não cabe e o dinheiro trava', () => {
    expect(place({ machine: ['bigger'] }, 'machine', 'replicas')).toEqual({ machine: ['replicas'] });
    expect(place({ machine: [], database: ['cache', 'copy'] }, 'database', 'pooler')).toBe('full');
    const broke = night('replicas', 'cdn', 'cache', 'copy', 'queue', 'refuse');
    expect(place(broke, 'door', 'waiting')).toBe('money');
    expect(place(broke, 'door', 'open')).not.toBe('money');
  });

  it('seja qual for o caminho, sempre dá para seguir', () => {
    rooms.forEach(({ id }, index) => {
      for (const path of pathsTo(index)) expect(waysOf(path, id).length).toBeGreaterThan(0);
    });
  });

  it('toda peça tem um encaixe que resolve, e nenhum encaixe se contradiz', () => {
    for (const { id, pieces } of rooms) {
      for (const piece of pieces)
        expect(slots[id].filter((slot) => fitOf(id, piece, slot.id) === 'fits')).toHaveLength(1);
      for (const slot of slots[id]) {
        expect(slot.fits.some((piece) => slot.idle.includes(piece))).toBe(false);
        expect([...slot.fits, ...slot.idle].every((piece) => pieces.includes(piece))).toBe(true);
      }
    }
  });

  it('o desenho só liga nós que existem, cada um no seu lugar', () => {
    const spots = Object.values(places).map(({ column, row }) => `${column},${row}`);
    expect(new Set(spots).size).toBe(spots.length);
    for (const { choices, pieces } of nights) {
      const { nodes, links } = drawingOf(choices);
      const ids = new Set(nodes.map(({ id }) => id));
      if (ids.size !== nodes.length) throw new Error(`nó repetido em ${encode(choices)}`);
      if (!links.every(({ from, to }) => ids.has(from) && ids.has(to)))
        throw new Error(`ligação solta em ${encode(choices)}`);
      const drawn = new Set([...nodes, ...links].flatMap(({ traits }) => traits));
      const missing = pieces.filter((piece) => !drawn.has(piece));
      if (missing.length) throw new Error(`${missing.join()} sem desenho em ${encode(choices)}`);
    }
  });

  it('a ligação puxada existe no desenho', () => {
    for (const queue of [[], ['queue']] as PieceId[][])
      for (const piece of ['queue', 'key', 'saga'] as const) {
        const choices = night('replicas', ...queue, piece);
        const { nodes, links } = drawingOf(choices);
        const wiring = wiringOf(piece, choices);
        for (const [from, to] of wiring?.pull ?? [])
          expect(
            links.some((link) => link.from === from && link.to === to),
            `${from} ${to}`,
          ).toBe(true);
        for (const wire of wiring?.idle ?? [])
          for (const end of wire) expect(nodes.some(({ id }) => id === end)).toBe(true);
      }
  });
});

group('o que mudaria', () => {
  it('se não aguentou, a troca melhora; se aguentou, mostra o que segurava', () => {
    const rank = { fell: 0, degraded: 1, held: 2 };
    for (let index = 0; index < nights.length; index += 401) {
      const { choices, report } = nights[index]!;
      for (const option of whatIf(choices)) {
        const swapped = { ...choices, [option.room]: option.pieces };
        expect(isValid(swapped)).toBe(true);
        expect(reportOf(swapped).outcome).toBe(option.outcome);
        const step = rank[option.outcome] - rank[report.outcome];
        expect(report.outcome === 'held' ? -step : step).toBeGreaterThan(0);
      }
    }
  });
});

group('link', () => {
  it('ida e volta em todas as noites, curto e sem repetir', () => {
    for (const { choices } of nights) {
      const code = encode(choices);
      if (code.length > 8) throw new Error(`longo: ${code}`);
      if (JSON.stringify(decode(code)) !== JSON.stringify(choices)) throw new Error(`não voltou: ${code}`);
    }
    expect(byCode.size).toBe(nights.length);
  });

  it('guarda também a noite pela metade', () => {
    for (const choices of [{}, { machine: [] }, { machine: ['cdn'], database: ['pooler'] }] as Choices[])
      expect(decode(encode(choices))).toEqual(choices);
  });

  it('lixo vira null, sem exceção', () => {
    const good = encode(nights[1234]!.choices);
    const junk = [
      '',
      '1',
      '0',
      'abc',
      '#n=1',
      '1zzzzzz',
      '1zzzzzzzzzz',
      '1-1',
      '1 0b',
      good.toUpperCase() + '!',
    ];
    for (const text of [...junk, `2${good.slice(1)}`, `${good}0`, good.slice(0, -1)])
      expect(decode(text), text).toBeNull();
  });

  it('um caractere trocado quase nunca passa, e o que passa ainda é uma noite possível', () => {
    const good = encode(nights[1234]!.choices);
    let accepted = 0;
    let tried = 0;
    for (let index = 1; index < good.length; index += 1)
      for (const letter of '0123456789abcdefghijklmnopqrstuvwxyz') {
        if (letter === good[index]) continue;
        const choices = decode(good.slice(0, index) + letter + good.slice(index + 1));
        tried += 1;
        if (!choices) continue;
        accepted += 1;
        expect(isValid(choices)).toBe(true);
      }
    expect(accepted / tried).toBeLessThan(0.1);
  });
});
