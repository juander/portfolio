import { describe, expect, it } from 'vitest';
import { contentFor, type Content } from '../../content';
import { COMPACT_WIDTH, WIDTH, quote, sourceLines } from './source';

const LANGS = ['pt', 'en'] as const;

describe.each(LANGS)('código da abertura em %s', (lang) => {
  const content = contentFor(lang);

  it.each([WIDTH, COMPACT_WIDTH])('em %i colunas, traz o que o conteúdo diz', (width) => {
    const source = sourceLines(content, lang, width).join('\n');
    for (const value of [
      content.site.role,
      ...content.experiences.map(({ role }) => role),
      ...content.projects.map(({ name }) => name),
      ...content.patterns,
      ...content.tradeoffs.flatMap(({ choice, gains, pays }) => [choice, gains, pays]),
    ]) {
      expect(source).toContain(quote(value));
    }
  });

  it('muda quando o conteúdo muda: nada sobre a pessoa está escrito no gerador', () => {
    const other: Content = {
      ...content,
      site: { ...content.site, role: 'Cargo X' },
      experiences: [{ ...content.experiences[0]!, role: 'Papel Y', period: '1999' }],
      projects: [{ ...content.projects[0]!, name: 'Projeto Z' }],
      patterns: ['Padrão W'],
      tradeoffs: [{ choice: 'A', gains: 'B', pays: 'C' }],
    };
    const source = sourceLines(other, lang, WIDTH).join('\n');
    for (const value of ['Cargo X', 'Papel Y', '1999', 'Projeto Z', 'Padrão W', "['A', 'B', 'C']"]) {
      expect(source).toContain(value);
    }
    for (const { name } of content.projects) expect(source).not.toContain(name);
  });

  it('não nomeia empregador nem cliente, e não usa o que o guia de voz veta', () => {
    const source = sourceLines(content, lang, WIDTH).join('\n');
    for (const { organization } of content.experiences) expect(source).not.toContain(organization);
    expect(source).not.toMatch(/UFPE|Recife|Prefeitura|Agnaris|apaixonad|passionate/i);
  });

  it('só cita padrão e escolha que a página já conta', () => {
    for (const pattern of content.patterns) expect(content.workIntro).toContain(pattern);
    const page = JSON.stringify([content.workIntro, content.projects]);
    for (const { choice } of content.tradeoffs) expect(page).toContain(choice);
  });

  it.each([WIDTH, COMPACT_WIDTH])('em %i colunas, nenhuma linha passa da largura', (width) => {
    // Um cargo maior que a tela quebra sozinho no editor.
    const roles = content.experiences.map(({ role }) => `  ${quote(role)},`);
    for (const line of sourceLines(content, lang, width)) {
      if (!roles.includes(line)) expect(line.length, line).toBeLessThanOrEqual(width);
    }
  });
});
