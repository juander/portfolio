import type { Lang } from '../../lib/lang';
import {
  DEMAND,
  TOKENS,
  effectOf,
  evaluate,
  stations,
  type DecisionId,
  type LineState,
  type Station,
  type StationId,
} from './model';

interface DecisionText {
  label: string;
  /** O que ela promete. O custo só aparece depois do uso. */
  promise: string;
  /** O que ela melhorou, contado depois do uso. */
  gain: string;
  /** Alívio que chega a uma etapa que não era o alvo, dito quando era ela que limitava. */
  relief?: Partial<Record<StationId, string>>;
  /** O que ela tirou de uma etapa, dito quando é essa etapa que passa a limitar. */
  cost: Partial<Record<StationId, string>>;
  /** Começo da frase quando a ficha volta. */
  undone: string;
}

interface BenchText {
  /** Nome da etapa e forma usada como lugar ("na revisão"). */
  stations: Record<StationId, { label: string; at: string }>;
  decisions: Record<DecisionId, DecisionText>;
  capacity: [before: string, after: string];
  /** Diferença para o começo, ao lado da capacidade. */
  change: (difference: number) => string;
  jam: string;
  reset: string;
  and: string;
  but: string;
  start: (throughput: number, where: string) => string;
  throughput: (before: number, after: number) => string;
  where: (places: string[], moved: boolean) => string;
  /** Fichas que restam, da última para a primeira. */
  left: [one: string, some: (tokens: number) => string, all: string];
  closing: (before: number, after: number) => string;
  /** Resposta a quem tenta gastar sem ficha, e descrição das decisões que ficaram indisponíveis. */
  none: string;
}

export const text: Record<Lang, BenchText> = {
  pt: {
    stations: {
      regra: { label: 'Regra de negócio', at: 'na regra de negócio' },
      codigo: { label: 'Código', at: 'no código' },
      revisao: { label: 'Revisão', at: 'na revisão' },
      testes: { label: 'Testes', at: 'nos testes' },
      publicacao: { label: 'Publicação', at: 'na publicação' },
    },
    decisions: {
      conversar: {
        label: 'Conversar com quem opera',
        promise: 'As exceções aparecem antes do código.',
        gain: 'As exceções da regra apareceram cedo',
        cost: { codigo: 'as conversas tomam horas de código' },
        undone: 'Sem as conversas com quem opera',
      },
      contratar: {
        label: 'Contratar devs',
        promise: 'Mais gente escrevendo código.',
        gain: 'Há mais gente no código',
        cost: {
          regra: 'quem sabia a regra parou para explicar',
          revisao: 'quem revisava agora também ensina',
        },
        undone: 'Sem as contratações',
      },
      ia: {
        label: 'Gerar código com IA',
        promise: 'Muito mais código na mesma semana.',
        gain: 'O código quase dobrou',
        cost: { revisao: 'a revisão afogou' },
        undone: 'Sem a IA',
      },
      prs: {
        label: 'PRs menores',
        promise: 'Revisão que cabe entre duas reuniões.',
        gain: 'A revisão anda rápido',
        relief: { testes: 'Mudança pequena também é mais fácil de testar' },
        cost: { publicacao: 'são mais entregas para publicar à mão' },
        undone: 'Sem os PRs menores',
      },
      testes: {
        label: 'Automatizar testes',
        promise: 'A máquina confere o que se conferia à mão.',
        gain: 'Os testes rodam sozinhos',
        relief: {
          revisao: 'Os testes pegam antes o que o revisor pegava',
          publicacao: 'Publicar não espera mais a conferência manual',
        },
        cost: { codigo: 'manter a suíte toma horas de código' },
        undone: 'Sem os testes automáticos',
      },
      deploy: {
        label: 'Automatizar o deploy',
        promise: 'Publicar vira um comando, em qualquer dia.',
        gain: 'Publicar virou um comando',
        cost: { testes: 'cada publicação pede outra rodada de testes' },
        undone: 'Sem o deploy automático',
      },
    },
    capacity: ['até', 'por semana'],
    change: (difference) => `${Math.abs(difference)} a ${difference > 0 ? 'mais' : 'menos'}`,
    jam: 'gargalo',
    reset: 'Recomeçar',
    and: 'e',
    but: 'mas',
    start: (throughput, where) =>
      `Entram ${DEMAND} pedidos por semana e saem\u00a0${throughput}. O trabalho para ${where}.`,
    throughput: (before, after) =>
      before === after
        ? `a vazão continua em ${after}`
        : `a vazão ${after > before ? 'subiu' : 'caiu'} de ${before} para ${after}`,
    where: (places, moved) => `${moved ? 'agora' : 'ainda'} trava ${places.join(' e ')}`,
    left: [
      'Resta 1 ficha.',
      (tokens) => `Restam ${tokens} fichas.`,
      `Você tem ${TOKENS} fichas. Cada decisão gasta uma e pode ser desfeita.`,
    ],
    closing: (before, after) =>
      `Fichas gastas: ${before === after ? `${after} por semana, como no começo` : `de ${before} para ${after} por semana`}. Desfaça uma e compare outro caminho.`,
    none: 'Não há ficha livre. Desfaça uma decisão marcada para usar a ficha dela em outra.',
  },
  en: {
    stations: {
      regra: { label: 'Business rule', at: 'at the business rule' },
      codigo: { label: 'Code', at: 'at the code' },
      revisao: { label: 'Review', at: 'at review' },
      testes: { label: 'Tests', at: 'at the tests' },
      publicacao: { label: 'Release', at: 'at release' },
    },
    decisions: {
      conversar: {
        label: 'Talk to the people running it',
        promise: 'Exceptions show up before the code does.',
        gain: 'The exceptions to the rule surfaced early',
        cost: { codigo: 'the conversations take coding hours' },
        undone: 'Without talking to the people running it',
      },
      contratar: {
        label: 'Hire developers',
        promise: 'More people writing code.',
        gain: 'There are more people coding',
        cost: {
          regra: 'whoever knew the rule stopped to explain it',
          revisao: 'whoever reviewed now teaches too',
        },
        undone: 'Without the new hires',
      },
      ia: {
        label: 'Generate code with AI',
        promise: 'Far more code in the same week.',
        gain: 'The code almost doubled',
        cost: { revisao: 'review is drowning' },
        undone: 'Without AI',
      },
      prs: {
        label: 'Smaller PRs',
        promise: 'Reviews that fit between two meetings.',
        gain: 'Reviews move fast',
        relief: { testes: 'A small change is also easier to test' },
        cost: { publicacao: 'there are more deliveries to release by hand' },
        undone: 'Without smaller PRs',
      },
      testes: {
        label: 'Automate tests',
        promise: 'The machine checks what people checked by hand.',
        gain: 'The tests run on their own',
        relief: {
          revisao: 'The tests now catch what the reviewer used to catch',
          publicacao: 'Releases no longer wait for a manual check',
        },
        cost: { codigo: 'keeping the suite takes coding hours' },
        undone: 'Without automated tests',
      },
      deploy: {
        label: 'Automate deploys',
        promise: 'Releasing becomes one command, any day.',
        gain: 'Releasing became one command',
        cost: { testes: 'every release asks for another round of tests' },
        undone: 'Without automated deploys',
      },
    },
    capacity: ['up to', 'per week'],
    change: (difference) => `${Math.abs(difference)} ${difference > 0 ? 'more' : 'fewer'}`,
    jam: 'bottleneck',
    reset: 'Start over',
    and: 'and',
    but: 'but',
    start: (throughput, where) =>
      `${DEMAND} requests come in per week and\u00a0${throughput} go out. Work stops ${where}.`,
    throughput: (before, after) =>
      before === after
        ? `throughput stays at ${after}`
        : `throughput ${after > before ? 'rose' : 'fell'} from ${before} to ${after}`,
    where: (places, moved) => `${moved ? 'now' : 'still'} stalls ${places.join(' and ')}`,
    left: [
      '1 token left.',
      (tokens) => `${tokens} tokens left.`,
      `You have ${TOKENS} tokens. Each decision takes one and can be undone.`,
    ],
    closing: (before, after) =>
      `Tokens spent: ${before === after ? `${after} per week, as at the start` : `from ${before} to ${after} per week`}. Undo one and compare another path.`,
    none: 'No token is free. Undo a marked decision to use its token elsewhere.',
  },
};

const capitalized = (sentence: string) => sentence.charAt(0).toUpperCase() + sentence.slice(1);
const idAt = (index: number) => (stations[index] as Station).id;

/** Causa, efeito e onde o trabalho para, depois de uma ficha gasta ou devolvida. */
export function describe(before: LineState, after: LineState, lang: Lang): string {
  const words = text[lang];
  const places = after.jams.map((index) => words.stations[idAt(index)].at);
  if (!after.spent.length) return words.start(after.throughput, places.join(` ${words.and} `));

  const effect = words.throughput(before.throughput, after.throughput);
  const where = words.where(places, after.jams.join() !== before.jams.join());
  const spent = after.spent.find((id) => !before.spent.includes(id));
  if (!spent) {
    const undone = before.spent.find((id) => !after.spent.includes(id));
    return undone ? `${words.decisions[undone].undone}, ${effect} ${words.and} ${where}.` : '';
  }
  const { gain, relief, cost } = words.decisions[spent];
  const effects = effectOf(spent);
  const relieved = before.jams.find((index) => (effects[index] ?? 0) > 0 && relief?.[idAt(index)]);
  const won = relieved === undefined ? gain : relief?.[idAt(relieved)];
  const loss = after.jams.find((index) => (effects[index] ?? 0) < 0);
  const cause = loss === undefined ? won : `${won}, ${words.but} ${cost[idAt(loss)]}`;
  return `${cause}. ${capitalized(effect)} ${words.and} ${where}.`;
}

export const closing = (state: LineState, lang: Lang): string =>
  text[lang].closing(evaluate([]).throughput, state.throughput);

/** Situação das fichas: quantas restam ou, quando acabam, o que a linha virou. */
export function tokensLeft(state: LineState, lang: Lang): string {
  const [one, some, all] = text[lang].left;
  const left = TOKENS - state.spent.length;
  if (left === 0) return closing(state, lang);
  return left === TOKENS ? all : left === 1 ? one : some(left);
}
