import { describe as group, expect, it } from 'vitest';
import { BOOST, MAX_CAPACITY, describe, evaluate, stations } from './model';

const base = evaluate(null);
const others = stations.map((_, index) => index).filter((index) => index !== base.bottleneck);

group('bancada do gargalo', () => {
  it('começa travada na regra de negócio', () => {
    expect(stations[base.bottleneck]?.id).toBe('regra');
    expect(base.throughput).toBe(stations[base.bottleneck]?.capacity);
  });

  it.each(others)('reforçar a etapa %i, fora do gargalo, não muda a vazão nem o gargalo', (index) => {
    const after = evaluate(index);
    expect(after.throughput).toBe(base.throughput);
    expect(after.bottleneck).toBe(base.bottleneck);
    expect(after.growth[base.bottleneck]).toBeGreaterThanOrEqual(base.growth[base.bottleneck]!);
    expect(describe(after)).toContain(`continua em ${base.throughput}`);
  });

  it('reforçar o gargalo aumenta a vazão e muda o gargalo de lugar', () => {
    const after = evaluate(base.bottleneck);
    expect(after.throughput).toBeGreaterThan(base.throughput);
    expect(after.bottleneck).not.toBe(base.bottleneck);
    expect(describe(after)).toBe('A vazão subiu de 4 para 6 por semana. Agora quem limita é a revisão.');
  });

  it('a fila antes da regra piora quando só o pedido é reforçado', () => {
    expect(describe(evaluate(0))).toContain('só cresceu mais rápido: 5 por semana, antes eram 3');
  });

  it('nenhuma etapa passa da largura reservada', () => {
    expect(Math.max(...stations.map(({ capacity }) => capacity + BOOST))).toBe(MAX_CAPACITY);
  });
});
