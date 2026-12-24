import type { Lang } from '../../lib/lang';
import { DEFECT, PARTS, PEOPLE, unserved, type Frame, type Part, type Stage } from './model';

interface StranglerText {
  intro: string;
  people: string;
  facade: string;
  old: string;
  new: string;
  part: (n: number, state: string) => string;
  states: Record<Part, string>;
  unserved: string;
  whole: string;
  parts: string;
  check: string;
  swap: string;
  rollback: string;
  move: (n: number) => string;
  giveBack: (n: number) => string;
  restart: string;
  startWhole: string;
  startParts: string;
  captions: Record<Exclude<Stage, 'start' | 'moved'>, string>;
  moved: (n: number) => string;
  movedAfter: (n: number) => string;
  hook: string;
}

const total = PARTS * PEOPLE;
const broken = DEFECT + 1;

export const text: Record<Lang, StranglerText> = {
  pt: {
    intro: `O sistema antigo está atendendo ${total} pessoas agora, e precisa ser trocado por um novo.`,
    people: `Quem é atendido, ${PEOPLE} por parte`,
    facade: 'Facade',
    old: 'Antigo',
    new: 'Novo',
    part: (n, state) => `Parte ${n}: ${state}`,
    states: {
      old: 'atendida pelo antigo',
      new: 'atendida pelo novo',
      broken: 'falhou no novo, sem atendimento',
      returned: 'devolvida ao antigo',
      stopped: 'parada',
      halted: 'parada',
    },
    unserved: 'Ficaram sem atendimento',
    whole: 'De uma vez',
    parts: 'Por partes',
    check: 'Trocar uma parte por vez, com um facade na frente',
    swap: 'Trocar tudo de uma vez',
    rollback: 'Voltar tudo para o antigo',
    move: (n) => `Passar a parte ${n}`,
    giveBack: (n) => `Devolver a parte ${n} ao antigo`,
    restart: 'Recomeçar',
    startWhole: 'O novo parece pronto. Troque e veja.',
    startParts: 'Agora um facade fica na frente e decide, parte por parte, quem atende. Passe a primeira.',
    captions: {
      switching: `Trocando as ${PARTS} partes de uma vez.`,
      down: `A parte ${broken} tinha um defeito escondido, e ele derrubou o sistema inteiro.`,
      returning: 'Voltando tudo. O atendimento continua parado.',
      back: 'Voltar também parou todo mundo. E a troca inteira ficou para outro dia.',
      failed: `Só a parte ${broken} falhou. As outras ${total - PEOPLE} pessoas seguem atendidas.`,
      returned: `A parte ${broken} voltou ao antigo sem parar as outras. Isso é strangler fig. O preço: dois sistemas vivos ao mesmo tempo.`,
      done: `Só falta a parte ${broken}. Até o conserto, são dois sistemas ligados para manter.`,
    },
    moved: (n) => `A parte ${n} passou para o novo. Ninguém parou.`,
    movedAfter: (n) => `A parte ${n} passou. A ${broken} espera o conserto no antigo.`,
    hook: 'E quando a parte nova e a antiga precisam gravar o mesmo dado?',
  },
  en: {
    intro: `The old system is serving ${total} people right now, and it has to be replaced by a new one.`,
    people: `Who is served, ${PEOPLE} per part`,
    facade: 'Facade',
    old: 'Old',
    new: 'New',
    part: (n, state) => `Part ${n}: ${state}`,
    states: {
      old: 'served by the old system',
      new: 'served by the new system',
      broken: 'failed on the new system, not served',
      returned: 'back on the old system',
      stopped: 'stopped',
      halted: 'stopped',
    },
    unserved: 'Were left without service',
    whole: 'All at once',
    parts: 'Part by part',
    check: 'Replace one part at a time, with a facade in front',
    swap: 'Replace everything at once',
    rollback: 'Roll everything back',
    move: (n) => `Move part ${n}`,
    giveBack: (n) => `Send part ${n} back to the old one`,
    restart: 'Start over',
    startWhole: 'The new one looks ready. Replace it and see.',
    startParts: 'Now a facade sits in front and decides, part by part, who serves. Move the first one.',
    captions: {
      switching: `Replacing all ${PARTS} parts at once.`,
      down: `Part ${broken} had a hidden defect, and it took down the whole system.`,
      returning: 'Rolling everything back. Service is still stopped.',
      back: 'Going back also stopped everyone. And the whole switch waits for another day.',
      failed: `Only part ${broken} failed. The other ${total - PEOPLE} people are still served.`,
      returned: `Part ${broken} went back without stopping the others. This is strangler fig. The price: two systems alive at the same time.`,
      done: `Only part ${broken} is left. Until it is fixed, there are two systems running to maintain.`,
    },
    moved: (n) => `Part ${n} moved to the new system. Nobody stopped.`,
    movedAfter: (n) => `Part ${n} moved. Part ${broken} waits for its fix on the old one.`,
    hook: 'And when the new part and the old one need to write the same data?',
  },
};

export type Action = 'swap' | 'rollback' | 'move' | 'giveBack' | 'restart';

export const actionOf = ({ stage }: Frame, facade: boolean): Action => {
  if (!facade) return stage === 'down' || stage === 'returning' ? 'rollback' : 'swap';
  if (stage === 'done') return 'restart';
  return stage === 'failed' ? 'giveBack' : 'move';
};

/** O pior instante de cada jeito; sem número enquanto o visitante não o provou. */
export interface Worst {
  whole: number | null;
  parts: number | null;
}

/** Tudo que a tela escreve para um quadro. */
export function view(frame: Frame, facade: boolean, worst: Worst, lang: Lang) {
  const words = text[lang];
  const { stage, parts } = frame;
  const action = actionOf(frame, facade);
  const next = parts.indexOf('old') + 1;
  const returned = parts.includes('returned');
  const last = parts.lastIndexOf('new') + 1;
  return {
    parts: parts.map((state, index) => ({ state, label: words.part(index + 1, words.states[state]) })),
    button: {
      swap: words.swap,
      rollback: words.rollback,
      move: words.move(next),
      giveBack: words.giveBack(broken),
      restart: words.restart,
    }[action],
    whole: worst.whole === null ? '–' : String(worst.whole),
    partial: worst.parts === null ? '–' : String(worst.parts),
    caption:
      stage === 'start'
        ? facade
          ? words.startParts
          : words.startWhole
        : stage === 'moved'
          ? (returned ? words.movedAfter : words.moved)(last)
          : words.captions[stage],
    damaged: unserved(frame) > 0,
    hook: facade && returned,
  };
}
