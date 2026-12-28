/**
 * Sala de guerra: das 14h às 20h o visitante monta a arquitetura; às 20h a multidão passa por ela.
 *
 * Tudo sai de um modelo pequeno de capacidade e filas, sem relógio e sem sorteio: as mesmas escolhas dão
 * sempre a mesma noite. As premissas estão em docs/sala-de-guerra.md. Números ilustrativos.
 */

export type RoomId = 'machine' | 'database' | 'payment' | 'charge' | 'network' | 'door';

export type PieceId =
  | 'bigger'
  | 'replicas'
  | 'cdn'
  | 'cache'
  | 'copy'
  | 'connections'
  | 'pooler'
  | 'retry'
  | 'breaker'
  | 'queue'
  | 'key'
  | 'saga'
  | 'forever'
  | 'refuse'
  | 'both'
  | 'quota'
  | 'open'
  | 'waiting'
  | 'machines';

export interface Room {
  id: RoomId;
  time: string;
  pieces: readonly PieceId[];
  min: number;
  max: number;
}

export const rooms: readonly Room[] = [
  { id: 'machine', time: '14h', pieces: ['bigger', 'replicas', 'cdn'], min: 0, max: 2 },
  { id: 'database', time: '15h', pieces: ['cache', 'copy', 'connections', 'pooler'], min: 0, max: 2 },
  { id: 'payment', time: '16h30', pieces: ['retry', 'breaker', 'queue'], min: 0, max: 2 },
  { id: 'charge', time: '18h', pieces: ['key', 'saga', 'forever'], min: 0, max: 2 },
  { id: 'network', time: '19h', pieces: ['refuse', 'both', 'quota'], min: 1, max: 1 },
  { id: 'door', time: '19h58', pieces: ['open', 'waiting', 'machines'], min: 1, max: 1 },
];

/** O que foi posto em cada sala. Sala ausente ainda não foi decidida; lista vazia é "seguir sem mexer". */
export type Choices = Readonly<Partial<Record<RoomId, readonly PieceId[]>>>;

/* Preço e tempo. O dinheiro trava na hora; o tempo só aparece às 20h. */

/** `cost` em milhares de reais pela noite; `hours` é o que a equipe leva para montar e ensaiar. */
export const prices: Readonly<Record<PieceId, { cost: number; hours: number }>> = {
  bigger: { cost: 6, hours: 1 },
  replicas: { cost: 9, hours: 2 },
  cdn: { cost: 3, hours: 1 },
  cache: { cost: 5, hours: 2 },
  copy: { cost: 7, hours: 2 },
  connections: { cost: 0, hours: 1 },
  pooler: { cost: 1, hours: 1 },
  retry: { cost: 0, hours: 1 },
  breaker: { cost: 1, hours: 1 },
  queue: { cost: 4, hours: 3 },
  key: { cost: 1, hours: 1 },
  saga: { cost: 2, hours: 2 },
  forever: { cost: 0, hours: 0 },
  refuse: { cost: 0, hours: 0 },
  both: { cost: 0, hours: 1 },
  quota: { cost: 0, hours: 2 },
  open: { cost: 0, hours: 0 },
  waiting: { cost: 8, hours: 3 },
  machines: { cost: 6, hours: 0 },
};

export const BUDGET = 30;
/** Duas pessoas, das 14h às 20h. */
export const TEAM_HOURS = 12;

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

export const piecesOf = (choices: Choices): PieceId[] => rooms.flatMap(({ id }) => choices[id] ?? []);
export const costOf = (choices: Choices): number => sum(piecesOf(choices).map((id) => prices[id].cost));
export const hoursOf = (choices: Choices): number => sum(piecesOf(choices).map((id) => prices[id].hours));

/** Disputam o mesmo lugar no desenho: a segunda substitui a primeira. */
const rivals: readonly (readonly [PieceId, PieceId])[] = [
  ['bigger', 'replicas'],
  ['connections', 'pooler'],
];

const rivalOf = (piece: PieceId): PieceId | undefined =>
  rivals.flatMap(([a, b]) => (a === piece ? [b] : b === piece ? [a] : []))[0];

export const roomOf = (id: RoomId): Room => {
  const room = rooms.find((candidate) => candidate.id === id);
  if (!room) throw new Error(`Sala desconhecida: ${id}`);
  return room;
};

/** As salas são decididas em ordem, cada uma dentro da sua regra, e a soma cabe no dinheiro. */
export function isValid(choices: Choices): boolean {
  let open = false;
  for (const room of rooms) {
    const chosen = choices[room.id];
    if (!chosen) {
      open = true;
      continue;
    }
    if (open || chosen.length < room.min || chosen.length > room.max) return false;
    if (new Set(chosen).size !== chosen.length) return false;
    if (chosen.some((piece) => !room.pieces.includes(piece))) return false;
    if (rivals.some(([a, b]) => chosen.includes(a) && chosen.includes(b))) return false;
  }
  const pieces = piecesOf(choices);
  // Sem réplicas não há load balancer, e máquina nova não recebe ninguém.
  if (pieces.includes('machines') && !pieces.includes('replicas')) return false;
  return costOf(choices) <= BUDGET;
}

export const isComplete = (choices: Choices): boolean =>
  rooms.every(({ id }) => choices[id]) && isValid(choices);

/** Volta a uma sala: ela e as anteriores ficam, as seguintes são decididas de novo. */
export function rewind(choices: Choices, to: RoomId): Choices {
  const last = rooms.findIndex(({ id }) => id === to);
  return Object.fromEntries(
    rooms.slice(0, last + 1).flatMap(({ id }) => (choices[id] ? [[id, choices[id]]] : [])),
  );
}

export type Refusal = 'full' | 'money' | 'balancer';

/** Põe a peça na sala, no lugar da rival se houver, ou diz por que ela não entra. */
export function place(choices: Choices, id: RoomId, piece: PieceId): Choices | Refusal {
  const room = roomOf(id);
  const rival = rivalOf(piece);
  const current = (choices[id] ?? []).filter((other) => other !== piece && other !== rival);
  const kept = room.max === 1 ? [] : current;
  if (kept.length >= room.max) return 'full';
  if (piece === 'machines' && !choices.machine?.includes('replicas')) return 'balancer';
  const chosen = room.pieces.filter((other) => other === piece || kept.includes(other));
  const next = { ...choices, [id]: chosen };
  return costOf(next) > BUDGET ? 'money' : next;
}

export const remove = (choices: Choices, id: RoomId, piece: PieceId): Choices => ({
  ...choices,
  [id]: (choices[id] ?? []).filter((other) => other !== piece),
});

const subsets = ({ pieces, min, max }: Room): PieceId[][] =>
  Array.from({ length: 2 ** pieces.length }, (_, bits) =>
    pieces.filter((_piece, i) => (bits >> i) & 1),
  ).filter(({ length }) => length >= min && length <= max);

/** Todas as formas de decidir uma sala, sem olhar as outras. */
export const optionsOf = (id: RoomId): PieceId[][] => subsets(roomOf(id));

/** Todas as formas válidas de decidir uma sala, mantidas as outras. */
export const waysOf = (choices: Choices, id: RoomId): Choices[] =>
  optionsOf(id)
    .map((pieces) => ({ ...choices, [id]: pieces }))
    .filter(isValid);

/* Link: versão, escolhas em base 36 e uma letra que confere. */

const VERSION = '1';
const codes = rooms.map((room) => [null, ...subsets(room)]);
/** Resto por um primo que não divide 36: trocar qualquer algarismo muda a letra. */
const letterFor = (value: number) => (value % 31).toString(36);

export function encode(choices: Choices): string {
  const value = rooms.reduce((total, { id }, index) => {
    const options = codes[index] ?? [];
    const chosen = choices[id];
    const key =
      chosen &&
      roomOf(id)
        .pieces.filter((piece) => chosen.includes(piece))
        .join();
    const at = options.findIndex((option) => (option ? option.join() : undefined) === key);
    return total * options.length + Math.max(0, at);
  }, 0);
  return VERSION + value.toString(36) + letterFor(value);
}

/** Texto de fora: qualquer coisa que não seja um link inteiro e possível vira `null`. */
export function decode(text: string): Choices | null {
  if (!/^1[0-9a-z]{2,6}$/.test(text)) return null;
  const value = parseInt(text.slice(1, -1), 36);
  let rest = value;
  const found: [RoomId, readonly PieceId[]][] = [];
  for (let index = rooms.length - 1; index >= 0; index -= 1) {
    const options = codes[index] ?? [];
    const pieces = options[rest % options.length];
    rest = Math.floor(rest / options.length);
    const room = rooms[index];
    if (room && pieces) found.unshift([room.id, pieces]);
  }
  const choices: Choices = Object.fromEntries(found);
  return rest === 0 && isValid(choices) && encode(choices) === text ? choices : null;
}
