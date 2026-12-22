/*
 * O código atrás da cortina: um `juan.astro` que descreve o portfólio. Nada aqui é escrito à mão
 * sobre a pessoa: cargo, experiência, projetos, padrões e escolhas vêm de `src/content`.
 */
import type { Content } from '../../content';
import type { Lang } from '../../lib/lang';

export const fileName = 'juan.astro';

/** Caracteres por linha: o editor do desktop e o de um celular de 360px. */
export const WIDTH = 80;
export const COMPACT_WIDTH = 36;

const NAMES: Record<
  Lang,
  Record<'title' | 'focus' | 'work' | 'projects' | 'patterns' | 'tradeoffs', string>
> = {
  pt: {
    title: 'meu portfólio',
    focus: 'foco',
    work: 'experiencia',
    projects: 'projetos',
    patterns: 'padroes',
    tradeoffs: 'trocas',
  },
  en: {
    title: 'my portfolio',
    focus: 'focus',
    work: 'experience',
    projects: 'projects',
    patterns: 'patterns',
    tradeoffs: 'tradeoffs',
  },
};
const COLUMNS: Record<Lang, string> = {
  pt: 'escolha, ganha, paga',
  en: 'choice, gains, pays',
};

export const quote = (value: string): string => (value.includes("'") ? `"${value}"` : `'${value}'`);

const constant = (name: string, value: string, width: number): string[] => {
  const line = `const ${name} = ${value};`;
  return line.length <= width ? [line] : [`const ${name} =`, `  ${value};`];
};

/** `const nome = [...]`, com tantos itens por linha quantos couberem. */
function list(name: string, items: readonly string[], width: number): string[] {
  const quoted = items.map(quote);
  const inline = `const ${name} = [${quoted.join(', ')}];`;
  if (inline.length <= width) return [inline];
  const rows: string[] = [];
  for (const item of quoted) {
    const row = rows.at(-1);
    if (row !== undefined && row.length + item.length + 2 <= width) rows[rows.length - 1] = `${row} ${item},`;
    else rows.push(`  ${item},`);
  }
  return [`const ${name} = [`, ...rows, '];'];
}

/** Anos do período: "2024–2025" ou só o do começo, quando o cargo continua. */
const years = (period: string): string => [...new Set(period.match(/\d{4}/g))].join('–');

export function sourceLines(content: Content, lang: Lang, width: number): string[] {
  const names = NAMES[lang];
  const compact = width <= COMPACT_WIDTH;
  const { site, experiences, projects, patterns, tradeoffs } = content;

  // No celular os anos saem: cada linha conta, e as datas estão logo abaixo na página.
  const work = experiences.flatMap(({ role, period }) => {
    if (compact) return [`  ${quote(role)},`];
    const line = `  ${quote(role)}, // ${years(period)}`;
    if (line.length <= width) return [line];
    return [`  // ${years(period)}`, `  ${quote(role)},`];
  });

  const choices = tradeoffs.flatMap(({ choice, gains, pays }) => {
    const line = `  [${[choice, gains, pays].map(quote).join(', ')}],`;
    if (line.length <= width) return [line];
    return [`  [${quote(choice)},`, `    ${quote(gains)},`, `    ${quote(pays)}],`];
  });

  /** No celular o colchete fecha na própria linha do último item, quando cabe. */
  const close = (rows: string[]): string[] => {
    const [last = '', end] = rows.slice(-2);
    const joined = `${last.replace(/,$/, '')}];`;
    const fits = compact && rows.length > 2 && end === '];' && joined.length <= width;
    return fits ? [...rows.slice(0, -2), joined] : rows;
  };

  return [
    '---',
    ...(compact ? [] : [`// ${fileName}: ${names.title}`]),
    ...constant(names.focus, quote(site.role), width),
    ...close([`const ${names.work} = [`, ...work, '];']),
    ...close(
      list(
        names.projects,
        projects.map(({ name }) => name),
        width,
      ),
    ),
    ...close(list(names.patterns, patterns, width)),
    ...close([
      compact ? `const ${names.tradeoffs} = [` : `const ${names.tradeoffs} = [ // ${COLUMNS[lang]}`,
      ...choices,
      '];',
    ]),
    '---',
    ...(compact
      ? [`<Portfolio {${names.projects}} />`]
      : [`<Portfolio {${names.focus}} {${names.work}} {${names.projects}} />`]),
  ];
}
