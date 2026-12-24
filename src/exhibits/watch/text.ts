import type { Lang } from '../../lib/lang';
import { VISIBLE, morning, start, unknown, watch, type Morning, type Night } from './model';

interface WatchText {
  intro: string;
  history: string;
  nights: Record<Night, string>;
  marks: Record<Morning, string>;
  item: (night: string, morning: string) => string;
  mornings: Record<Morning, string>;
  unknown: string;
  without: string;
  with: string;
  check: string;
  next: string;
  idle: string;
  watching: string;
  silent: (count: number) => string;
  stillSilent: (count: number) => string;
  fine: string;
  passed: string;
  errorOnly: string;
  wait: string;
  mail: Record<'error' | 'stuck' | 'missing' | 'repeated', string>;
  named: string;
  hook: string;
}

const nightsOf = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const text: Record<Lang, WatchText> = {
  pt: {
    intro: 'Uma rotina roda toda madrugada, e ninguém fica olhando.',
    history: 'Últimas sete noites, da mais antiga para a mais recente',
    nights: {
      ok: 'Rodou',
      partial: 'Falhou em parte',
      error: 'Deu erro',
      stuck: 'Travou no meio',
      missing: 'Não rodou',
    },
    marks: { fine: '–', silent: 'nada', wait: 'espera', warned: 'aviso' },
    mornings: {
      fine: 'tudo certo',
      silent: 'ninguém foi avisado',
      wait: 'o vigia esperou mais uma noite',
      warned: 'a equipe foi avisada',
    },
    item: (night, result) => `${night}: ${result}`,
    unknown: 'Noites de falha sem ninguém saber',
    without: 'Sem vigia',
    with: 'Com vigia',
    check: 'Ligar o vigia, que confere toda manhã o que deveria ter acontecido',
    next: 'O que acontece nesta noite?',
    idle: 'Hoje, só existe o alerta de erro. Escolha uma noite ruim.',
    watching: 'Vigia ligado. Agora escolha uma noite ruim.',
    silent: (count) =>
      `Amanheceu e ninguém foi avisado. ${nightsOf(count, 'noite', 'noites')} de falha sem ninguém saber.`,
    stillSilent: (count) =>
      `Rodou. Mas ${nightsOf(count, 'noite de falha continua', 'noites de falha continuam')} sem ninguém saber.`,
    fine: 'Rodou. Silêncio, e está certo assim.',
    passed: 'Rodou. A falha anterior era passageira, e ninguém foi incomodado.',
    errorOnly: 'O alerta de erro avisou: a rotina terminou com erro.',
    wait: 'O vigia espera mais uma noite: uma falha parcial pode ser passageira.',
    mail: {
      error: 'E-mail para a equipe: a rotina terminou com erro.',
      stuck: 'E-mail para a equipe: a rotina começou e não terminou.',
      missing: 'E-mail para a equipe: a rotina não rodou.',
      repeated: 'E-mail para a equipe: a mesma falha em duas noites seguidas.',
    },
    named: 'Avisar pelo sinal que não veio é um dead man’s switch.',
    hook: 'E quem avisa quando o vigia não roda?',
  },
  en: {
    intro: 'A job runs every night, and nobody is watching it.',
    history: 'Last seven nights, from oldest to most recent',
    nights: {
      ok: 'It ran',
      partial: 'Partly failed',
      error: 'Error',
      stuck: 'Got stuck',
      missing: 'Did not run',
    },
    marks: { fine: '–', silent: 'none', wait: 'waits', warned: 'alert' },
    mornings: {
      fine: 'all good',
      silent: 'nobody was told',
      wait: 'the watcher waited one more night',
      warned: 'the team was told',
    },
    item: (night, result) => `${night}: ${result}`,
    unknown: 'Failed nights nobody knows about',
    without: 'No watcher',
    with: 'Watcher',
    check: 'Turn on the watcher, which checks every morning what should have happened',
    next: 'What happens tonight?',
    idle: 'Today there is only the error alert. Pick a bad night.',
    watching: 'Watcher on. Now pick a bad night.',
    silent: (count) =>
      `Morning came and nobody was told. ${nightsOf(count, 'failed night', 'failed nights')} nobody knows about.`,
    stillSilent: (count) =>
      `It ran. But nobody knows about ${nightsOf(count, 'failed night', 'failed nights')} yet.`,
    fine: 'It ran. Silence, and that is right.',
    passed: 'It ran. The earlier failure was temporary, and nobody was bothered.',
    errorOnly: 'The error alert warned: the job ended with an error.',
    wait: 'The watcher waits one more night: a partial failure may be temporary.',
    mail: {
      error: 'Email to the team: the job ended with an error.',
      stuck: 'Email to the team: the job started and never finished.',
      missing: 'Email to the team: the job did not run.',
      repeated: 'Email to the team: the same failure two nights in a row.',
    },
    named: 'Warning about the signal that never came is a dead man’s switch.',
    hook: 'And who warns you when the watcher does not run?',
  },
};

function caption(nights: readonly Night[], watching: boolean, lang: Lang): string {
  const words = text[lang];
  if (nights.length === start.length) return watching ? words.watching : words.idle;
  const count = unknown(nights, watching);
  const result = morning(nights, watching);
  if (result === 'silent') return words.silent(count);
  if (result === 'wait') return words.wait;
  if (result === 'fine') {
    if (count > 0) return words.stillSilent(count);
    return watching && nights.at(-2) === 'partial' ? words.passed : words.fine;
  }
  const verdict = watch(nights);
  if (!watching || verdict === 'fine' || verdict === 'wait') return words.errorOnly;
  const absent = verdict === 'stuck' || verdict === 'missing';
  return absent ? `${words.mail[verdict]} ${words.named}` : words.mail[verdict];
}

/** Tudo que a tela escreve depois das noites passadas. */
export function view(nights: readonly Night[], watching: boolean, lang: Lang) {
  const words = text[lang];
  const first = nights.length - VISIBLE;
  const last = nights.at(-1);
  return {
    nights: nights.slice(first).map((night, index) => {
      const result = morning(nights.slice(0, first + index + 1), watching);
      return {
        night,
        result,
        mark: words.marks[result],
        label: words.item(words.nights[night], words.mornings[result]),
      };
    }),
    caption: caption(nights, watching, lang),
    damaged: morning(nights, watching) === 'silent',
    /** O nome já foi lido: daí em diante a pergunta fica. */
    named: watching && (last === 'stuck' || last === 'missing'),
  };
}
