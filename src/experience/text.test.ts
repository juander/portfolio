import { describe as group, expect, it } from 'vitest';
import type { Lang } from '../lib/lang';
import { slots, wiringOf } from './board';
import {
  decode,
  encode,
  panelOf,
  regretOf,
  reportOf,
  rooms,
  waysOf,
  whatIf,
  type Choices,
  type PieceId,
} from './model';
import { stagesOf } from './play';
import { describe, explain, midSentence, percent, type NightText } from './text';
import { text } from './texts';

const langs: Lang[] = ['pt', 'en'];
const pathsAt = rooms.map((_, index) =>
  rooms.slice(0, index).reduce<Choices[]>((paths, { id }) => paths.flatMap((path) => waysOf(path, id)), [{}]),
);
const allPaths = rooms.reduce<Choices[]>((paths, { id }) => paths.flatMap((path) => waysOf(path, id)), [{}]);
const allReports = allPaths.map((choices) => ({ choices, report: reportOf(choices) }));

const wordsIn = (sentence: string) => sentence.split(/\s+/).filter(Boolean).length;
const isBroken = (sentence: string) =>
  !sentence.trim() || /undefined|NaN|null|Infinity|\[object/.test(sentence);

/** Todas as frases fixas de um idioma, com o caminho até elas. */
const phrases = (value: unknown, path = ''): [string, string][] =>
  typeof value === 'string'
    ? [[path, value]]
    : value && typeof value === 'object'
      ? Object.entries(value).flatMap(([key, inner]) => phrases(inner, `${path}.${key}`))
      : [];
const shapeOf = (value: unknown, path = ''): string[] =>
  value && typeof value === 'object'
    ? Object.entries(value).flatMap(([key, inner]) => shapeOf(inner, `${path}.${key}`))
    : [`${path}:${value === null ? 'null' : 'texto'}`];

group('texto da noite', () => {
  it('às 16h30 só culpa o provedor pelo mapa quando o mapa estava de pé antes dele', () => {
    for (const path of pathsAt[2]!) {
      const failing = panelOf('database', path, 'after').strain !== null;
      const { situation } = describe('payment', path, text.pt);
      expect(situation.includes('já falhava'), encode(path)).toBe(failing);
      if (failing) expect(situation).not.toContain('parou de abrir');
    }
  });

  it('texto e motor concordam nas 14h e nas 15h (achados 5 e 11)', () => {
    for (const lang of langs) {
      const words = text[lang];
      // Achado 5A: cache sem réplica de leitura nunca cita a réplica de leitura.
      const cacheOnly = explain('database', { machine: ['replicas'], database: ['cache'] }, words);
      const cacheCost = cacheOnly.notes.find(({ piece }) => piece === 'cache')?.cost ?? '';
      expect(cacheCost).not.toMatch(/réplica de leitura|read replica/i);
      // Achado 5B: 14h=[] não culpa o banco ocioso.
      const choked = describe('database', { machine: [] }, words);
      expect(choked.situation).not.toMatch(/consultas também esperam|queries are waiting/i);
      // Achado 11: máquina única que passa na carga mas cai na queda não diz "nada falhou".
      for (const piece of ['bigger', 'cdn'] as const) {
        const res = explain('machine', { machine: [piece] }, words).results.join(' ');
        expect(res).not.toMatch(/nada falhou|nothing failed/i);
      }
      // Achado 11: uma máquina no teto usa singular.
      const singleCpu = explain('machine', { machine: [] }, words).results[0] ?? '';
      expect(singleCpu).toMatch(lang === 'pt' ? /A máquina chegou/ : /The machine hit its/);
    }
  });

  it('os dois idiomas têm as mesmas frases', () => {
    expect(shapeOf(text.en).sort()).toEqual(shapeOf(text.pt).sort());
  });

  it.each(langs)('nada vazio, sem travessão nem seta em %s', (lang) => {
    for (const [path, sentence] of phrases(text[lang])) {
      expect(isBroken(sentence), path).toBe(false);
      expect(sentence, path).not.toMatch(/[—–→]/);
    }
  });

  it.each(langs)('em %s, toda sala começa com até 40 palavras, em qualquer caminho', (lang) => {
    rooms.forEach(({ id }, index) => {
      for (const path of pathsAt[index]!) {
        const { situation, misleading, message } = describe(id, path, text[lang]);
        if ([situation, misleading, message].some(isBroken)) throw new Error(`${id} em ${encode(path)}`);
        if (wordsIn(situation) > 40) throw new Error(`${wordsIn(situation)} palavras: ${situation}`);
      }
    });
  });

  it.each(langs)('em %s, todo teste de carga diz o resultado, o ganho e o custo', (lang) => {
    rooms.slice(0, 5).forEach(({ id }, index) => {
      for (const path of pathsAt[index + 1]!) {
        const { results, notes } = explain(id, path, text[lang]);
        const said = [...results, ...notes.flatMap((note) => Object.values(note))];
        if (said.some(isBroken)) throw new Error(`${id} em ${encode(path)}: ${said.join(' | ')}`);
        if (notes.length !== path[id]?.length) throw new Error(`peça sem texto em ${encode(path)}`);
      }
    });
  });

  it.each(langs)(
    'em %s, todo desfecho e toda causa têm frase, e toda causa aparece em alguma noite',
    (lang) => {
      const words: NightText = text[lang];
      const seen = new Set<string>();
      for (const { choices, report } of allReports) {
        const { outcome, causes, gaveWay } = report;
        if (isBroken(words.outcomes[outcome].text(report)) || isBroken(words.report.soldOut(report)))
          throw new Error(outcome);
        for (const cause of gaveWay ? [...causes, gaveWay] : causes) {
          seen.add(cause.id);
          for (const sentence of [true, false].map((blamed) => words.causes[cause.id](cause, blamed)))
            if (isBroken(sentence) || /[—–→]/.test(sentence))
              throw new Error(`${cause.id} em ${encode(choices)}: ${sentence}`);
        }
      }
      expect([...seen].sort()).toEqual(Object.keys(words.causes).sort());
    },
  );

  it.each(langs)('em %s, a frase da conta que ninguém fez', (lang) => {
    const choices: Choices = {
      machine: ['replicas'],
      database: [],
      payment: ['breaker'],
      charge: ['key'],
      network: ['refuse'],
      door: ['open'],
    };
    const cause = reportOf(choices).causes.find(({ id }) => id === 'connections');
    expect(cause && text[lang].causes.connections(cause, regretOf(choices)(cause))).toBe(
      {
        pt: 'Às 15h o limite de conexões ficou em 150; às 20h06, as dez réplicas pediram 200 conexões e o banco aceitava 150.',
        en: 'At 3 pm the connection limit stayed at 150; at 8:06 pm, the ten replicas asked for 200 connections and the database took 150.',
      }[lang],
    );
  });

  it.each(langs)('em %s, todo encaixe e toda ligação que não ajudam dizem por quê', (lang) => {
    const words = text[lang];
    for (const { id, pieces } of rooms) {
      for (const slot of slots[id])
        for (const piece of slot.idle)
          expect(words.idle[slot.id]?.[piece], `${slot.id} ${piece}`).toBeTruthy();
      for (const piece of pieces)
        if (wiringOf(piece, {})) {
          expect(words.idleWires[piece], piece).toBeTruthy();
          expect(words.wire[piece], piece).toBeTruthy();
        }
    }
  });

  it.each(langs)('em %s, o que mudaria vira frase', (lang) => {
    const choices = decode(
      encode({ machine: [], database: [], payment: [], charge: [], network: ['refuse'], door: ['open'] }),
    );
    const options = whatIf({ ...choices, machine: ['replicas'] as PieceId[] });
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) expect(isBroken(text[lang].whatIf(option))).toBe(false);
  });

  it.each(langs)(
    'em %s, vereditos das 18h e 19h falam de dinheiro ou assentos primeiro e nunca contradizem o ledger',
    (lang) => {
      const words = text[lang];
      // 18h (charge): todas as combinações possíveis.
      for (const path of pathsAt[4]!) {
        const panel = panelOf('charge', path, 'after');
        const { results } = explain('charge', path, words);
        const verdict = results[0] ?? '';
        const ledger = panel.ledger!;
        expect(verdict, encode(path)).not.toMatch(/nada falhou|nothing failed/i);
        if (ledger.twice >= 1) expect(verdict, encode(path)).toMatch(/dobro|duas vezes|twice/i);
        if (ledger.late >= 1)
          expect(verdict, encode(path)).toMatch(/sem ingresso|without (?:getting )?a ticket/i);
        if (ledger.twice === 0 && ledger.late === 0 && ledger.refunded >= 1)
          expect(verdict, encode(path)).toMatch(/estornad|refunded/i);
        if (ledger.twice === 0 && ledger.late === 0 && ledger.locked >= 1)
          expect(verdict, encode(path)).toMatch(/presos|locked/i);
      }
      // 19h (network): todas as combinações possíveis.
      for (const path of pathsAt[5]!) {
        const panel = panelOf('network', path, 'after');
        const { results } = explain('network', path, words);
        const verdict = results[0] ?? '';
        const ledger = panel.ledger!;
        expect(verdict, encode(path)).not.toMatch(/nada falhou|nothing failed/i);
        if (ledger.duplicated >= 1) expect(verdict, encode(path)).toMatch(/duas pessoas|two people/i);
        // Só o que a queda da linha causou é cobrado desta sala.
        if (ledger.duplicated === 0 && ledger.cut >= 50)
          expect(verdict, encode(path)).toMatch(/sem comprar|could not buy/i);
      }
    },
  );
});

it('nenhum texto da noite separa metadados com ponto médio', () => {
  const sources = import.meta.glob<string>(['./*.ts', './*.astro', '!./*.test.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const found = Object.entries(sources).flatMap(([file, source]) =>
    source
      .split('\n')
      .filter((line) => line.includes(' · ') && !/^\s*(\/\/|\/?\*)/.test(line))
      .map((line) => `${file}: ${line.trim()}`),
  );
  expect(found).toEqual([]);
});

group('o veredito conta o que aconteceu no teste', () => {
  const noneFailed = /nada falhou|nothing failed/;

  it('não diz que nada falhou quando o teste teve pedidos com erro, em todas as combinações', () => {
    const wrong = new Set<string>();
    rooms.forEach(({ id }, index) => {
      // A queda de máquina troca o veredito na própria sala; as 19h58 não têm teste.
      if (id === 'machine' || id === 'door') return;
      for (const path of pathsAt[index] ?? [])
        for (const choices of waysOf(path, id)) {
          const failed = stagesOf(id, choices).find((stage) => percent(stage.panel.vitals.errors) !== '0%');
          if (!failed) continue;
          for (const lang of langs) {
            const said = explain(id, choices, text[lang]).results.join(' ');
            if (noneFailed.test(said)) wrong.add(`${lang} ${id} ${choices[id]?.join('+')}: ${said}`);
          }
        }
    });
    expect([...wrong]).toEqual([]);
  });

  it('diz que passou no teste e falhou quando o cache expirou, com o mesmo número do trecho', () => {
    let seen = 0;
    for (const path of pathsAt[1] ?? [])
      for (const choices of waysOf(path, 'database')) {
        const stages = stagesOf('database', choices);
        const expired = stages.find((stage) => stage.event === 'expired')?.panel;
        if (!expired || stages[0]?.panel.strain || percent(expired.vitals.errors) === '0%') continue;
        seen += 1;
        const [pt, en] = langs.map((lang) => explain('database', choices, text[lang]).results[0]);
        expect(pt).toMatch(/Passou no teste.*falhou quando o cache expirou/);
        expect(en).toMatch(/Passed the test.*failed when the cache expired/);
        expect(pt).toContain(percent(expired.vitals.errors));
      }
    expect(seen).toBeGreaterThan(0);
  });
});

group('nomes de peça no meio da frase', () => {
  it('só a inicial comum vira minúscula: CDN e Redis ficam como são', () => {
    for (const lang of langs)
      for (const { name } of Object.values(text[lang].pieces)) {
        const inside = midSentence(name);
        expect(inside.toLowerCase()).toBe(name.toLowerCase());
        expect(inside.slice(1)).toBe(name.slice(1));
        for (const proper of ['CDN', 'Redis']) if (name.includes(proper)) expect(inside).toContain(proper);
      }
    expect(midSentence('Cache com Redis')).toBe('cache com Redis');
    expect(midSentence('CDN')).toBe('CDN');
    expect(midSentence('Redis cache')).toBe('Redis cache');
  });
});
