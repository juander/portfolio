/** Uma máquina com teto, a nuvem para o excedente e um circuit breaker entre as duas. O tempo anda em rodadas. */
export const LOCAL = 4;
export const CLOUD = 4;
/** Falhas seguidas que abrem o circuito e rodadas em que ele fica aberto. */
export const THRESHOLD = 2;
export const OPEN_ROUNDS = 2;

export const ARRIVALS = { peak: 8, calm: 2 } as const;
export type Arrival = keyof typeof ARRIVALS;

export interface State {
  /** O que a última rodada fez. */
  local: number;
  cloud: number;
  failed: number;
  /** Pedidos que ficaram para a próxima rodada. */
  waiting: number;
  /** Falhas da nuvem desde o último sucesso. */
  strikes: number;
  /** Rodadas que faltam com o circuito aberto. */
  openFor: number;
  /** A última rodada encontrou o circuito aberto e não tentou a nuvem. */
  skipped: boolean;
}

export const idle: State = {
  local: 0,
  cloud: 0,
  failed: 0,
  waiting: 0,
  strikes: 0,
  openFor: 0,
  skipped: false,
};

export function advance(state: State, arriving: number, cloudUp: boolean): State {
  const pending = state.waiting + arriving;
  const local = Math.min(pending, LOCAL);
  const overflow = pending - local;
  const open = state.openFor > 0;
  const sent = open ? 0 : Math.min(overflow, CLOUD);
  const cloud = cloudUp ? sent : 0;
  // Quando o circuito abre, o resto da rodada já não tenta.
  const failed = cloudUp ? 0 : Math.min(sent, THRESHOLD - state.strikes);
  const strikes = cloud > 0 || open ? 0 : state.strikes + failed;
  const trips = strikes >= THRESHOLD;
  return {
    local,
    cloud,
    failed,
    waiting: overflow - cloud,
    strikes: trips ? 0 : strikes,
    openFor: trips ? OPEN_ROUNDS : Math.max(0, state.openFor - 1),
    skipped: open && overflow > 0,
  };
}

/** Um pico com a nuvem no ar: o excedente já está nela. */
export const sample = advance(idle, ARRIVALS.peak, true);
