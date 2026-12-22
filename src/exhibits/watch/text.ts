import type { Lang } from '../../lib/lang';
import { errorAlert, watch, type Night, type Verdict } from './model';

interface WatchText {
  history: string;
  next: string;
  nights: Record<Night, string>;
  errorAlert: string;
  watcher: string;
  silent: string;
  verdicts: Record<Verdict, string>;
}

export const text: Record<Lang, WatchText> = {
  pt: {
    history: 'Últimas sete noites, da mais antiga para a mais recente',
    next: 'O que acontece na próxima noite?',
    nights: {
      ok: 'Rodou',
      partial: 'Falhou em parte',
      error: 'Deu erro',
      stuck: 'Travou no meio',
      missing: 'Não rodou',
    },
    errorAlert: 'Alerta que só vê erro',
    watcher: 'Vigia',
    silent: 'Calado.',
    verdicts: {
      fine: 'Calado: está tudo certo.',
      wait: 'Espera mais uma noite: pode ser passageiro.',
      repeated: 'Avisa: a mesma falha em duas noites seguidas.',
      error: 'Avisa: terminou com erro.',
      stuck: 'Avisa: começou e não terminou.',
      missing: 'Avisa: não rodou.',
    },
  },
  en: {
    history: 'Last seven nights, from oldest to most recent',
    next: 'What happens next night?',
    nights: {
      ok: 'It ran',
      partial: 'Partly failed',
      error: 'Error',
      stuck: 'Got stuck',
      missing: 'Did not run',
    },
    errorAlert: 'Alert that only sees errors',
    watcher: 'Watcher',
    silent: 'Silent.',
    verdicts: {
      fine: 'Silent: everything is fine.',
      wait: 'Waits one more night: it may be temporary.',
      repeated: 'Warns: the same failure two nights in a row.',
      error: 'Warns: it ended with an error.',
      stuck: 'Warns: it started and never finished.',
      missing: 'Warns: it did not run.',
    },
  },
};

export const describeAlert = (nights: readonly Night[], lang: Lang): string =>
  errorAlert(nights) ? text[lang].verdicts.error : text[lang].silent;

export const describeWatch = (nights: readonly Night[], lang: Lang): string =>
  text[lang].verdicts[watch(nights)];
