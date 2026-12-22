import { Flow, type Gate } from '../../lib/flow';

export const MIN_WIDTH = 50;
export const MAX_WIDTH = 150;

/**
 * Avanço de cada glifo da Anybody (peso 800) nas larguras 50, 100 e 150, em em. Vem do próprio arquivo
 * da fonte, que interpola em linha reta entre esses pontos. Com a tabela, servidor e navegador chegam ao
 * mesmo desenho sem medir nada na tela.
 */
export const ADVANCES: Record<string, readonly [number, number, number]> = {
  J: [0.335, 0.7, 1.0655],
  P: [0.3375, 0.676, 1.015],
  a: [0.348, 0.7, 1.053],
  e: [0.3415, 0.698, 1.055],
  n: [0.3365, 0.687, 1.0375],
  s: [0.345, 0.69, 1.036],
  u: [0.3395, 0.686, 1.0335],
};

export interface Letter {
  glyph: string;
  word: string;
  row: number;
  /** Largura de repouso (eixo wdth). */
  rest: number;
}

export interface Arrangement {
  letters: Letter[];
  /** Comprimento de cada linha, em em. É o que nunca muda. */
  lineLength: number;
  rows: number;
}

export interface Placed {
  width: number;
  x: number;
  advance: number;
}

const REST: [string, string, number][] = [
  ['J', 'Juan', 98],
  ['u', 'Juan', 52],
  ['a', 'Juan', 118],
  ['n', 'Juan', 74],
  ['P', 'Paes', 76],
  ['a', 'Paes', 76],
  ['e', 'Paes', 112],
  ['s', 'Paes', 92],
];

const arrange = (rows: number, lineLength: number): Arrangement => ({
  rows,
  lineLength,
  letters: REST.map(([glyph, word, rest]) => ({
    glyph,
    word,
    rest,
    row: rows > 1 && word === 'Paes' ? 1 : 0,
  })),
});

export const WIDE = arrange(1, 4.05);
export const STACKED = arrange(2, 2.2);

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function advanceOf(glyph: string, width: number): number {
  const points = ADVANCES[glyph];
  if (!points) throw new Error(`Sem métrica para "${glyph}"`);
  const [narrow, normal, wide] = points;
  return width <= 100
    ? narrow + ((normal - narrow) * (width - 50)) / 50
    : normal + ((wide - normal) * (width - 100)) / 50;
}

/** Larguras que respeitam os alvos e somam exatamente a linha: um mesmo ajuste é aplicado a todas. */
export function fitLine(glyphs: readonly string[], targets: readonly number[], length: number): number[] {
  const widthsAt = (shift: number) => targets.map((target) => clamp(target + shift, MIN_WIDTH, MAX_WIDTH));
  const totalAt = (shift: number) =>
    widthsAt(shift).reduce((sum, width, i) => sum + advanceOf(glyphs[i] as string, width), 0);

  let low = MIN_WIDTH - Math.max(...targets);
  let high = MAX_WIDTH - Math.min(...targets);
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (totalAt(middle) < length) low = middle;
    else high = middle;
  }
  return widthsAt((low + high) / 2);
}

/** `focus` é a posição da atenção em número de letras (2 = centro da terceira); `null` é o repouso. */
export function targetsFor({ letters }: Arrangement, focus: number | null): number[] {
  if (focus === null) return letters.map(({ rest }) => rest);
  const row = letters[clamp(Math.round(focus), 0, letters.length - 1)]?.row;
  return letters.map((letter, index) => {
    if (letter.row !== row) return letter.rest;
    const distance = Math.abs(index - focus);
    // A primeira letra nunca é o gargalo: a fila dela ficaria fora da tela.
    const floor = letter.rest * 0.3 + (index === 0 ? 12 : 0);
    return floor + 82 * Math.exp(-1.5 * distance * distance) - 3 * distance;
  });
}

export function place({ letters, lineLength, rows }: Arrangement, targets: readonly number[]): Placed[] {
  const placed: Placed[] = [];
  for (let row = 0; row < rows; row++) {
    const members = letters.flatMap((letter, index) => (letter.row === row ? [index] : []));
    const glyphs = members.map((index) => (letters[index] as Letter).glyph);
    const widths = fitLine(
      glyphs,
      members.map((index) => targets[index] as number),
      lineLength,
    );
    let x = 0;
    widths.forEach((width, i) => {
      const advance = advanceOf(glyphs[i] as string, width);
      placed.push({ width, x, advance });
      x += advance;
    });
  }
  return placed;
}

export function bottleneckOf(widths: readonly number[]): number {
  return widths.indexOf(Math.min(...widths));
}

export function whereItJams({ letters }: Arrangement, index: number): string {
  const { glyph, word } = letters[index] as Letter;
  const repeated = letters.filter((letter) => letter.glyph === glyph).length > 1;
  return `no “${glyph}”${repeated ? ` de ${word}` : ''}`;
}

/* Marcas */

/** Folga de cada lado da linha, para as marcas entrarem e saírem fora da tela. */
const MARGIN = 0.6;
export const MARK_SIZE = 0.0165;
export const MARK_PITCH = 0.0262;
export const LANES = 22;
/**
 * Marcas por segundo para cada unidade de largura. Quem limita é sempre a letra mais estreita; as outras
 * têm folga, para a fila chegar em poucos segundos à letra que a frase aponta.
 */
const JAMMED_RATE = 0.75;
const FREE_RATE = 2.6;

const rowSpan = (arrangement: Arrangement) => arrangement.lineLength + 2 * MARGIN;

export function gatesFor(arrangement: Arrangement, placed: readonly Placed[]): Gate[] {
  const jam = bottleneckOf(placed.map(({ width }) => width));
  return placed.map(({ x, width }, index) => ({
    at: x + (arrangement.letters[index] as Letter).row * rowSpan(arrangement) - MARK_SIZE,
    rate: (width * (index === jam ? JAMMED_RATE : FREE_RATE)) / arrangement.rows,
  }));
}

/** Posição de uma marca no desenho: a linha contínua do fluxo é cortada nas linhas do nome. */
export function locate(arrangement: Arrangement, position: number): { x: number; row: number } {
  const row = clamp(Math.floor((position + MARGIN) / rowSpan(arrangement)), 0, arrangement.rows - 1);
  return { x: position - row * rowSpan(arrangement), row };
}

/** Marcas já acomodadas nas filas, como se o fluxo estivesse correndo há algum tempo. */
export function settledMarks(arrangement: Arrangement, placed: readonly Placed[]): Flow {
  const gates = gatesFor(arrangement, placed);
  const flow = new Flow(
    {
      lanes: LANES,
      marksPerLane: arrangement.rows > 1 ? 14 : 20,
      speed: 1.25,
      pitch: MARK_PITCH,
      start: -MARGIN,
      end: rowSpan(arrangement) * arrangement.rows - MARGIN,
    },
    gates,
  );
  flow.advance(gates, 20);
  return flow;
}

/* Medidas verticais da linha, em em, a partir da altura das maiúsculas (0,675) e das minúsculas (0,595). */
export const ROW_HEIGHT = 0.695;
export const ROW_STEP = 0.79;
const BAND_TOP = 0.104;

export const heightOf = ({ rows }: Arrangement): number => ROW_HEIGHT + (rows - 1) * ROW_STEP;
export const markTop = (lane: number, row: number): number => BAND_TOP + lane * MARK_PITCH + row * ROW_STEP;
