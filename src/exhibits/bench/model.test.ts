import { describe as group, expect, it } from 'vitest';
import type { Lang } from '../../lib/lang';
import {
  DEMAND,
  MAX_CAPACITY,
  TOKENS,
  combinations,
  decisions,
  effectOf,
  evaluate,
  neighbours,
  stations,
  toggle,
  type DecisionId,
} from './model';
import { closing, describe, text } from './text';

const base = evaluate([]);
const all = combinations.map((spent) => evaluate(spent));
const jamsOf = (...spent: DecisionId[]) => evaluate(spent).jams.map((index) => stations[index]?.id);
const throughputOf = (...spent: DecisionId[]) => evaluate(spent).throughput;
const nameOf = (spent: readonly DecisionId[]) => spent.join(' + ') || 'nada';

group('bancada do gargalo', () => {
  it('são 42 combinações de até três fichas, e a ordem em que se gasta não muda a linha', () => {
    expect(combinations).toHaveLength(42);
    expect(evaluate(['ia', 'conversar']).capacities).toEqual(evaluate(['conversar', 'ia']).capacities);
  });

  it('começa travada na regra de negócio', () => {
    expect(jamsOf()).toEqual(['regra']);
    expect(base.throughput).toBe(4);
  });

  it('o gargalo pode cair, sozinho, em qualquer uma das cinco etapas', () => {
    const alone = new Set(all.filter(({ jams }) => jams.length === 1).map(({ jams }) => jams[0]));
    expect([...alone].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it('três caminhos diferentes empatam no melhor resultado e, juntos, usam todas as decisões', () => {
    const best = all.filter(({ throughput }) => throughput === 6);
    expect(Math.max(...all.map(({ throughput }) => throughput))).toBe(6);
    expect(best).toHaveLength(3);
    for (const { spent } of best) {
      expect(spent).toHaveLength(TOKENS);
      expect(spent).toContain('conversar');
    }
    expect(new Set(best.flatMap(({ spent }) => spent)).size).toBe(decisions.length);
  });

  it('algumas combinações deixam a linha pior do que estava', () => {
    expect(Math.min(...all.map(({ throughput }) => throughput))).toBe(3);
  });

  it('sem conversar com quem opera, nada passa da vazão inicial', () => {
    for (const { spent, throughput } of all)
      if (!spent.includes('conversar'))
        expect(throughput, nameOf(spent)).toBeLessThanOrEqual(base.throughput);
  });

  it.each(decisions.map(({ id }) => id))(
    '%s ajuda em algum caminho, custa algo e atrapalha em outro',
    (id) => {
      expect(Math.max(...effectOf(id))).toBeGreaterThan(0);
      expect(Math.min(...effectOf(id))).toBeLessThan(0);
      const changes = all
        .filter(({ spent }) => spent.includes(id))
        .map(({ spent, throughput }) => throughput - evaluate(toggle(spent, id)).throughput);
      expect(Math.max(...changes)).toBeGreaterThan(0);
      expect(Math.min(...changes)).toBeLessThanOrEqual(0);
    },
  );

  it('gerar código com IA não aumenta a entrega e, com a regra clara, afoga a revisão', () => {
    expect(throughputOf('ia')).toBe(base.throughput);
    expect(throughputOf('conversar', 'ia')).toBeLessThan(throughputOf('conversar'));
    expect(jamsOf('conversar', 'ia')).toEqual(['revisao']);
  });

  it('contratar antes de entender a regra atrasa; depois, não', () => {
    expect(throughputOf('contratar')).toBeLessThan(base.throughput);
    expect(throughputOf('conversar', 'contratar')).toBe(throughputOf('conversar'));
  });

  it('nunca há mais de duas etapas travando juntas', () => {
    expect(Math.max(...all.map(({ jams }) => jams.length))).toBe(2);
  });

  it('a fila do começo aparece antes da regra: entra mais do que ela dá conta', () => {
    expect(DEMAND).toBeGreaterThan(stations[0]!.capacity);
    expect(base.growth).toEqual([DEMAND - base.throughput, 0, 0, 0, 0]);
  });

  it('nenhuma etapa passa da largura reservada', () => {
    expect(Math.max(...all.flatMap(({ capacities }) => capacities))).toBe(MAX_CAPACITY);
  });

  it('gastar põe a decisão no fim; repetir devolve a ficha; sem ficha, nada muda', () => {
    expect(toggle(['ia'], 'prs')).toEqual(['ia', 'prs']);
    expect(toggle(['ia', 'prs'], 'ia')).toEqual(['prs']);
    expect(toggle(['ia', 'prs', 'deploy'], 'testes')).toEqual(['ia', 'prs', 'deploy']);
  });
});

group('frase da bancada', () => {
  it('conta causa, efeito e onde o trabalho para', () => {
    expect(describe(base, evaluate(['contratar']), 'pt')).toBe(
      'Há mais gente no código, mas quem sabia a regra parou para explicar. A vazão caiu de 4 para 3 e ainda trava na regra de negócio.',
    );
    expect(describe(evaluate(['conversar']), evaluate(['conversar', 'ia']), 'pt')).toBe(
      'O código quase dobrou, mas a revisão afogou. A vazão caiu de 5 para 4 e agora trava na revisão.',
    );
  });

  it('conta como a decisão aliviou o gargalo que existia, mesmo que ele não fosse o alvo dela', () => {
    expect(describe(evaluate(['conversar', 'ia']), evaluate(['conversar', 'ia', 'testes']), 'pt')).toContain(
      'pegam antes o que o revisor pegava',
    );
  });

  it.each(['pt', 'en'] as Lang[])('cita a vazão e exatamente os gargalos da linha, em %s', (lang) => {
    for (const spent of combinations) {
      const before = evaluate(spent);
      for (const next of neighbours(spent)) {
        const after = evaluate(next);
        const phrase = describe(before, after, lang);
        const where = phrase.split(/trava|para na|stalls|stops at/).at(-1)!;
        expect(phrase).toContain(String(after.throughput));
        stations.forEach(({ id }, index) => {
          expect(
            where.includes(text[lang].stations[id].at.split(' ').slice(1).join(' ')),
            `${phrase} | ${id}`,
          ).toBe(after.jams.includes(index));
        });
      }
    }
  });

  it('o fecho compara com o começo sem dizer se é o melhor caminho', () => {
    expect(closing(evaluate(['conversar', 'ia', 'testes']), 'pt')).toContain('de 4 para 6');
    expect(closing(evaluate(['ia', 'prs', 'testes']), 'pt')).toContain('4 por semana, como no começo');
    expect(closing(evaluate(['contratar', 'ia', 'testes']), 'pt')).toContain('de 4 para 3');
  });
});
