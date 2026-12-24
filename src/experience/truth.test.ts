import { describe as group, expect, it } from 'vitest';
import type { Lang } from '../lib/lang';
import { timelineOf } from './closing-model';
import { errorsOf, sayEnd, sayEvent, soldOf } from './closing-words';
import {
  EXPIRY,
  SEATS,
  bestPair,
  encode,
  panelOf,
  piecesOf,
  regretOf,
  reportOf,
  rooms,
  waysOf,
  whatIf,
  type Cause,
  type Choices,
  type PieceId,
  type Report,
  type Tally,
} from './model';
import { clock, count, describe, explain, timeOf } from './text';
import { text } from './texts';

/*
 * O que a pessoa lê tem de bater com os números da mesma tela, em todas as noites possíveis e nos dois idiomas.
 * Cada grupo leva o número do achado da revisão de engenharia que o originou.
 */

const langs: Lang[] = ['pt', 'en'];
const pathsTo = (count_: number): Choices[] =>
  rooms
    .slice(0, count_)
    .reduce<Choices[]>((paths, { id }) => paths.flatMap((path) => waysOf(path, id)), [{}]);
const nights = pathsTo(rooms.length).map((choices) => ({
  choices,
  code: encode(choices),
  pieces: piecesOf(choices),
  report: reportOf(choices),
}));
type Night = (typeof nights)[number];
const tallies = new Map<string, Tally>(nights.map(({ code, report }) => [code, report]));
const tally = (choices: Choices): Tally => tallies.get(encode(choices))!;
/** Pergunta uma vez só, por noite, se cada escolha culpada tinha troca melhor. */
const regrets = new Map<string, (cause: Cause) => boolean>(
  nights.map(({ choices, code }) => {
    const ask = regretOf(choices, tally);
    const known = new Map<string, boolean>();
    return [
      code,
      (cause) => {
        const key = `${cause.id} ${cause.piece}`;
        if (!known.has(key)) known.set(key, ask(cause));
        return known.get(key)!;
      },
    ];
  }),
);
const causesOf = ({ causes, gaveWay }: Report) => (gaveWay ? [...causes, gaveWay] : causes);

/** Junta até cinco exemplos do que falhou, em vez de parar no primeiro. */
const failures = (check: (night: Night) => (string | false | null | undefined)[]): string[] => {
  const found: string[] = [];
  for (const night of nights)
    for (const problem of check(night)) {
      if (problem) found.push(`${night.code} ${night.pieces.join('/')}: ${problem}`);
      if (found.length >= 5) return found;
    }
  return found;
};
group('os números da noite', () => {
  it('achado 1: vendidos nunca passam dos assentos nem diminuem, e o fim é o do relatório', () => {
    expect(
      failures(({ report: { minutes, sold } }) => [
        minutes.some((minute) => minute.sold > SEATS + 1e-6) && 'passou de 40.000',
        minutes.some((minute, index) => index > 0 && minute.sold < minutes[index - 1]!.sold - 1e-6) &&
          'diminuiu',
        soldOf(minutes.at(-1)!, 'pt') !== count(sold, 'pt') &&
          `tela ${minutes.at(-1)!.sold}, relatório ${sold}`,
      ]),
    ).toEqual([]);
  });

  it('achado 3: só esgotou quando nada mais voltaria à venda', () => {
    expect(
      failures(({ report: { soldOutAt, fullAt, minutes, sold, locked } }) => {
        if (soldOutAt === null)
          return [sold >= SEATS - 5 && 'vendeu tudo e não disse', fullAt === null && locked < 0 && '?'];
        const then = minutes[soldOutAt]!;
        return [
          sold + locked < SEATS - 60 && `esgotou, e sobraram ${SEATS - sold - locked}`,
          !then && 'minuto fora da noite',
          sold - then.sold > 60 && `vendeu mais ${sold - then.sold} depois de esgotar`,
        ];
      }),
    ).toEqual([]);
  });

  it('achado 9: minuto sem atender ninguém é 100% de erro, e só ele', () => {
    expect(
      failures(({ report: { minutes } }) => [
        minutes.some(({ served, vitals }) => served === 0 && vitals.errors !== 1) && 'fora do ar sem 100%',
        minutes.some(({ served, vitals }) => served > 0.5 && vitals.errors > 0.9) && 'atende e mostra 90%+',
      ]),
    ).toEqual([]);
  });

  it('achado 11: com o provedor lento, a fila nunca cobra mais do que 40 workers conseguem', () => {
    // 40 cobranças de 8 s: 5 por segundo, 300 por minuto. O minuto 3 é o primeiro lento em toda noite.
    expect(
      failures(({ pieces, report: { minutes } }) => {
        if (!pieces.includes('queue')) return [];
        const charged = minutes[4]!.sold - minutes[3]!.sold;
        return [charged > 301 && `${charged} cobranças em um minuto`];
      }),
    ).toEqual([]);
  });

  it('achado 11: a sala das 18h diz o defeito do worker, que cobra sem conferir a reserva', () => {
    const path: Choices = { machine: ['replicas'], database: ['cache'], payment: ['queue'] };
    expect(describe('charge', path, text.pt).situation).toMatch(/worker cobrou sem conferir/);
    expect(describe('charge', path, text.en).situation).toMatch(/worker charged without checking/);
    expect(panelOf('charge', { ...path, charge: [] }, 'after').ledger!.late).toBeGreaterThan(500);
  });

  it('achado 13: cobrança indevida sempre tem causa listada, e a soma das causas é o total', () => {
    expect(
      failures(({ report: { undue, causes } }) => {
        const listed = causes.filter(({ id }) => id === 'twice' || id === 'late');
        const sum = listed.reduce((total, { amount }) => total + amount, 0);
        return [
          undue > 0 && !listed.length && `${undue} sem causa`,
          Math.abs(sum - undue) > 2 && `${sum} listadas de ${undue}`,
        ];
      }),
    ).toEqual([]);
  });
});

group('achado 4: o que o provedor lento prende', () => {
  const slow = (database: PieceId[], payment: PieceId[] = []) =>
    panelOf('payment', { machine: ['replicas'], database, payment }, 'before');

  it('é um problema em toda montagem das 14h e das 15h', () => {
    for (const path of pathsTo(2)) {
      const panel = panelOf('payment', path, 'before');
      expect(panel.buying, encode(path)).toBeLessThan(0.8);
    }
  });

  it('quem lê o mapa do cache ou da réplica não disputa a conexão do banco principal', () => {
    // Sem os dois, a compra em espera leva o mapa junto. Com um deles, o mapa cai menos do que a compra.
    const [bare, cache, copy] = [slow([]), slow(['cache']), slow(['copy'])];
    expect(bare.map - bare.buying).toBeLessThan(cache.map - cache.buying);
    expect(Math.min(cache.map, copy.map)).toBeGreaterThan(bare.map + 0.1);
    expect(cache.map - cache.buying).toBeGreaterThan(0.1);
    expect(copy.map - copy.buying).toBeGreaterThan(0.1);
  });

  it('o limite que cedeu está mesmo no teto', () => {
    expect(
      failures(({ report: { minutes } }) =>
        minutes.map(({ strain, served, vitals: { threads, connections }, minute }) => {
          if (served === 0) return false;
          if (strain === 'threads') return threads.used < threads.limit * 0.98 && `threads às ${minute}`;
          if (strain === 'held' || strain === 'storm')
            return (
              connections.used < Math.min(connections.pool, connections.limit) * 0.98 &&
              `conexões às ${minute}: ${connections.used}`
            );
          return false;
        }),
      ),
    ).toEqual([]);
  });
});

group('achado 5: a partição só responde pelo que causou', () => {
  it('o prejuízo da sala é a diferença para o mesmo teste com a linha inteira', () => {
    for (const path of pathsTo(5)) {
      const { cut, refused, duplicated } = panelOf('network', path, 'after').ledger!;
      expect(cut, encode(path)).toBeLessThanOrEqual(refused + 0.5);
      if (path.network?.includes('both')) expect(cut, encode(path)).toBeLessThan(1);
      else expect(duplicated, encode(path)).toBe(0);
    }
  });

  it('a recusa cobrada da região nunca passa do total de recusas', () => {
    expect(
      failures(({ report }) =>
        report.causes.map(
          ({ id, amount }) =>
            (id === 'isolated' || id === 'quota') &&
            amount > report.refused + 1 &&
            `${id}: ${amount} de ${report.refused}`,
        ),
      ),
    ).toEqual([]);
  });
});

group('achado 6: as três opções das 19h58 são defensáveis', () => {
  const rank = { fell: 0, degraded: 1, held: 2 };
  const swap = (from: PieceId, to: PieceId, among = nights) =>
    among
      .filter(({ choices }) => choices.door?.[0] === from)
      .flatMap(({ choices }) => {
        const other = tallies.get(encode({ ...choices, door: [to] }));
        return other ? [rank[other.outcome] - rank[tally(choices).outcome]] : [];
      });

  it('cada uma é a única que chega ao melhor final em alguma noite', () => {
    const only: Record<string, number> = { open: 0, waiting: 0, machines: 0 };
    for (const { choices } of nights.filter(({ choices }) => choices.door?.[0] === 'open')) {
      const ends = (['open', 'waiting', 'machines'] as const).flatMap((piece) => {
        const result = tallies.get(encode({ ...choices, door: [piece] }));
        return result ? [{ piece, score: rank[result.outcome] }] : [];
      });
      const top = Math.max(...ends.map(({ score }) => score));
      const winners = ends.filter(({ score }) => score === top);
      if (winners.length === 1) only[winners[0]!.piece]! += 1;
    }
    for (const [piece, times] of Object.entries(only)) expect(times, piece).toBeGreaterThan(20);
  });

  it('mais máquinas nunca pioram o final de quem resolveu as conexões, e pioram o de quem não resolveu', () => {
    // Quem resolveu: o pooler reaproveita poucas, ou o cache tira a leitura e a compra não espera o provedor.
    const solved = nights.filter(
      ({ pieces }) =>
        pieces.includes('replicas') &&
        (pieces.includes('cache') || pieces.includes('copy')) &&
        pieces.includes('pooler') &&
        (pieces.includes('breaker') || pieces.includes('queue')),
    );
    const helped = swap('open', 'machines', solved);
    expect(Math.min(...helped)).toBeGreaterThanOrEqual(0);
    expect(helped.filter((step) => step > 0).length).toBeGreaterThan(20);
    const unsolved = nights.filter(
      ({ pieces }) => pieces.includes('replicas') && !pieces.includes('pooler') && !pieces.includes('cache'),
    );
    expect(swap('open', 'machines', unsolved).filter((step) => step < 0).length).toBeGreaterThan(20);
  });

  it('a sala de espera custa: em algumas noites piora o final, e em muitas vende menos', () => {
    expect(swap('open', 'waiting').filter((step) => step < 0).length).toBeGreaterThan(20);
    const less = nights.filter(({ choices, report }) => {
      if (choices.door?.[0] !== 'waiting') return false;
      const open = tallies.get(encode({ ...choices, door: ['open'] }));
      return open && open.sold > report.sold;
    });
    expect(less.length).toBeGreaterThan(500);
  });
});

group('achados 8 e 12: culpa e troca', () => {
  it('só culpa escolha que tem troca melhor: mesmo final ou acima, com algum número melhor', () => {
    const rank = { fell: 0, degraded: 1, held: 2 };
    expect(
      failures(({ choices, code, report }) => {
        const now = tally(choices);
        const ways = new Map<string, { other: Choices; result: Tally }[]>();
        return causesOf(report).map((cause) => {
          if (!regrets.get(code)!(cause)) return false;
          if (!ways.has(cause.room))
            ways.set(
              cause.room,
              waysOf(choices, cause.room).map((other) => ({ other, result: tally(other) })),
            );
          const others = ways
            .get(cause.room)!
            .filter(({ other, result }) => {
              const chosen = other[cause.room] ?? [];
              // Se a sala errou pelo que faltou, manter a peça e acrescentar outra também é troca.
              if (['cpu', 'alone', 'reads', 'connections', 'pool', 'twice', 'late'].includes(cause.id))
                return result !== now;
              return cause.piece ? !chosen.includes(cause.piece) : chosen.length > 0;
            })
            .map(({ result }) => result);
          const better = others.some(
            (other) =>
              rank[other.outcome] > rank[now.outcome] ||
              (other.outcome === now.outcome &&
                (other.sold > now.sold || other.harmed < now.harmed || other.downMinutes < now.downMinutes)),
          );
          return !better && `culpa ${cause.id} às ${timeOf(cause.room, 'pt')}`;
        });
      }),
    ).toEqual([]);
  }, 60_000);

  it.each(langs)('em %s, o que não tem troca melhor é contado como fato, sem hora de sala', (lang) => {
    const blaming = rooms.map(({ id }) => ` ${timeOf(id, lang)} `);
    expect(
      failures(({ code, report }) =>
        causesOf(report).map((cause) => {
          if (regrets.get(code)!(cause)) return false;
          const said = text[lang].causes[cause.id](cause, false);
          return blaming.some((time) => said.includes(time)) && said;
        }),
      ),
    ).toEqual([]);
  });

  it.each(langs)('em %s, a troca nomeia o que entra ou sai, e o que fica', (lang) => {
    const { pieces: names, whatIf: say } = text[lang];
    for (let index = 0; index < nights.length; index += 97)
      for (const swap of whatIf(nights[index]!.choices, tally)) {
        const said = say(swap);
        const changed = [...swap.pieces, ...swap.before].filter(
          (piece) => swap.pieces.includes(piece) !== swap.before.includes(piece),
        );
        for (const piece of changed) expect(said).toContain(`“${names[piece].name}”`);
        const onlyRemoved = swap.pieces.every((piece) => swap.before.includes(piece));
        if (onlyRemoved && swap.pieces.length)
          expect(said).toMatch(lang === 'pt' ? /sem .* só com /i : /without .* just with /i);
        expect(said).not.toMatch(/“”|undefined/);
      }
  });

  it('sem troca única, o par existe, melhora a noite e é dito', () => {
    let pairs = 0;
    for (let index = 0; index < nights.length; index += 61) {
      const { choices, report } = nights[index]!;
      if (report.outcome === 'held' || whatIf(choices, tally).length) continue;
      const pair = bestPair(choices, tally);
      if (!pair) continue;
      pairs += 1;
      const [one, two] = pair.swaps;
      const swapped = { ...choices, [one.room]: one.pieces, [two.room]: two.pieces };
      expect(reportOf(swapped).outcome).toBe(pair.outcome);
      expect(pair.outcome).not.toBe(report.outcome);
      for (const lang of langs) expect(text[lang].pair(pair)).not.toMatch(/undefined|“”/);
    }
    expect(pairs).toBeGreaterThan(5);
  });
});

const OFF = { pt: /fora do ar|saiu do ar|já não atendia/, en: /went down|serving nobody/ };
const FINE = {
  pt: /que aguentou|absorveram|[Oo] site (segue|seguiu) no ar/,
  en: /and it held|absorbed|site (stays|stayed) up/,
};
/** Um número no singular errado: "1 minutos", "1 pessoas". */
const ONE =
  /(^|[^\d.,])1 (minutos|pessoas|assentos|lugares|compradores|minutes|people|seats|buyers|cobranças)/;

group('nenhum texto contradiz um número na mesma tela', () => {
  it.each(langs)('em %s, o desfecho diz os números da noite (achado 7)', (lang) => {
    const words = text[lang];
    expect(
      failures(({ report }) => {
        const said = words.outcomes[report.outcome].text(report);
        const { downMinutes, sold } = report;
        return [
          !said.includes(count(sold, lang)) && `sem o total: ${said}`,
          downMinutes > 0 && !new RegExp(`\\b${downMinutes} min`).test(said) && `sem os minutos: ${said}`,
          downMinutes === 0 && !/não saiu do ar|never went down/.test(said) && said,
          downMinutes > 0 && /não saiu do ar|never went down/.test(said) && said,
          ONE.test(said) && said,
        ];
      }),
    ).toEqual([]);
  });

  it.each(langs)('em %s, o minuto em que esgotou é o mesmo na tela e no relatório (achado 3)', (lang) => {
    const words = text[lang];
    expect(
      failures(({ report }) => {
        const said = words.report.soldOut(report);
        const { soldOutAt, locked } = report;
        const claims = /esgotou às|sold out at/i.test(said);
        const number = (shown: string) => Number(shown.replace(/\D/g, ''));
        const missing = said.match(/faltaram ([\d.]+)|([\d,]+) short/);
        const gap = missing && number(missing[1] ?? missing[2]!);
        const shown = number(count(report.sold, lang)) + (locked >= 1 ? number(count(locked, lang)) : 0);
        return [
          soldOutAt !== null && !said.includes(clock(soldOutAt, lang)) && said,
          claims !== (soldOutAt !== null && locked < 1) && said,
          gap !== null && (gap === 0 || shown + gap !== SEATS) && `${shown} e ${gap}: ${said}`,
          ONE.test(said) && said,
        ];
      }),
    ).toEqual([]);
  });

  it.each(langs)('em %s, cada evento das 20h diz a taxa de erro daquele minuto (achado 9)', (lang) => {
    const words = text[lang];
    expect(
      failures(({ choices, code, report }) => {
        const timeline = timelineOf(choices, report);
        return timeline.steps.flatMap(({ event, minute }) => {
          if (!event || event.kind === 'collapse') return [];
          const { body } = sayEvent(event, minute, choices, report, regrets.get(code)!, words);
          const errors = errorsOf(minute);
          const at = `${event.kind} às ${minute.minute} (${errors}): ${body}`;
          const quoted = [...body.matchAll(/(\d+)% (?:dos pedidos|of requests|de erro|errors)/g)];
          return [
            quoted.some(([, share]) => `${share}%` !== errors) && at,
            event.kind !== 'unrehearsed' && FINE[lang].test(body) && minute.served < 0.5 && at,
            /que aguentou|absorveram|and it held|absorbed/.test(body) && errors !== '0%' && at,
            /mapa segue no ar|map stays up/.test(body) && minute.map < 0.99 && at,
            minute.served === 0 && !OFF[lang].test(body) && !/parou|stopped|falham|fail/.test(body) && at,
            ONE.test(body) && at,
          ];
        });
      }),
    ).toEqual([]);
  });

  it.each(langs)('em %s, a frase final só diz que a venda parou quando parou (achado 2)', (lang) => {
    const words = text[lang];
    expect(
      failures(({ choices, report }) => {
        const { collapseMinute, steps, totalSeconds } = timelineOf(choices, report);
        const said = sayEnd(report, collapseMinute, words);
        const after = collapseMinute === null ? 0 : report.sold - steps[collapseMinute]!.minute.sold;
        const stopped = /venda parou|Sales stopped/.test(said);
        return [
          !said.includes(count(report.sold, lang)) && said,
          stopped && after >= 200 && `${said} Vendeu mais ${after}`,
          collapseMinute !== null && after >= 200 && !/aos trancos|limped/.test(said) && said,
          steps.length !== report.minutes.length && 'a noite acabou antes do fim',
          (totalSeconds < 35 || totalSeconds > 45) && `${totalSeconds} s`,
          ONE.test(said) && said,
        ];
      }),
    ).toEqual([]);
  });

  it.each(langs)(
    'em %s, a causa mostra a demanda acima da capacidade e o minuto dela (achado 10)',
    (lang) => {
      const words = text[lang];
      const needsMore = ['cpu', 'connections', 'scaled', 'pool', 'copy', 'contention', 'provider', 'threads'];
      expect(
        failures(({ code, report }) =>
          causesOf(report).flatMap((cause) => {
            const said = words.causes[cause.id](cause, regrets.get(code)!(cause));
            const [came = 0, fits = 0] = cause.values;
            const map = report.minutes[cause.minute]!.map;
            return [
              needsMore.includes(cause.id) && !(came > fits) && `${cause.id} ${came} de ${fits}: ${said}`,
              /mapa no ar|map still up/.test(said) && map < 0.94 && `mapa em ${map}: ${said}`,
              cause.id === 'late' && /worker/.test(said) && came <= EXPIRY && `esperou ${came} min: ${said}`,
              ONE.test(said) && said,
              /banco principal|voltaram ao banco|went back to the database/.test(said) && cause.aside && said,
            ];
          }),
        ),
      ).toEqual([]);
    },
  );

  it.each(langs)('em %s, toda porcentagem do resultado das salas está no painel', (lang) => {
    const words = text[lang];
    const wrong = new Set<string>();
    rooms.slice(0, 5).forEach(({ id }, index) => {
      for (const path of pathsTo(index + 1)) {
        const { results } = explain(id, path, words);
        const said = results.join(' ');
        const refused = panelOf(id, path, 'after').vitals.errors;
        if (/nada falhou|nothing failed/i.test(said) && refused >= 0.005)
          wrong.add(`${encode(path)} ${said}`);
        if (ONE.test(said)) wrong.add(`${encode(path)} ${said}`);
      }
    });
    expect([...wrong].slice(0, 5)).toEqual([]);
  });
});

group('achados 14 e 15: detalhes de texto', () => {
  it('a chave é gravada antes, vai com a cobrança, e o provedor precisa aceitá-la', () => {
    const { pt, en } = text;
    const said = (words: typeof pt) =>
      [words.pieces.key.gain, words.pieces.key.cost({ has: () => false } as never)].join(' ');
    expect(said(pt)).toMatch(/gravada antes e vai junto com a cobrança.*provedor precisa aceitar/);
    expect(said(en)).toMatch(/saved first and travels with the charge.*provider has to accept/);
  });

  it('a partição das 20h é às 20h06, para quem recusa e para quem deixa vender', () => {
    expect(
      failures(({ report }) =>
        report.causes.map(
          ({ id, minute }) => (id === 'isolated' || id === 'overlap') && minute !== 6 && `${id} às ${minute}`,
        ),
      ),
    ).toEqual([]);
  });

  it('com réplica de leitura, o cache vencido vai à réplica, não ao banco', () => {
    const said = failures(({ choices, pieces, report }) => {
      if (!pieces.includes('cache')) return [];
      const { event, minute } = timelineOf(choices, report).steps[5]!;
      if (event?.kind !== 'expired' || minute.served === 0) return [];
      return langs.map((lang) => {
        const { body } = sayEvent(event, minute, choices, report, () => false, text[lang]);
        return /réplica de leitura|read replica/.test(body) !== pieces.includes('copy') && body;
      });
    });
    expect(said).toEqual([]);
  });
});
