import { shortNodeName } from './scene';
import { find } from '../lib/dom';
import { drawingOf, places, type NodeId } from './board';
import { closingCopy } from './closing-copy';
import { CASE_IDS, buildShareHash, nodeOfCause } from './closing-model';
import { SEATS, encode, rooms, verdictOf, type Choices, type Report, type RoomId } from './model';
import { clock, count, explain, money, timeOf, type NightText } from './text';

const SVG_NS = 'http://www.w3.org/2000/svg';

const svgEl = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

/** Desenho final compacto e nítido da arquitetura montada, com o ponto que cedeu marcado. */
function renderArchitectureMap(host: HTMLElement, choices: Choices, report: Report, words: NightText): void {
  const drawing = drawingOf(choices, 'network');
  const failed: NodeId | null = report.gaveWay ? nodeOfCause(report.gaveWay, choices) : null;
  const copy = closingCopy[words.lang].report;

  const upright = window.matchMedia('(max-width: 640px)').matches;
  const width = upright ? 340 : 560;
  const height = upright ? 500 : 270;
  const padX = upright ? 44 : 48;
  const padY = 38;
  const font = upright ? 13 : 11;
  const halo = { stroke: '#000', 'stroke-width': 4, 'paint-order': 'stroke' };
  const cols = drawing.nodes.map(({ id }) => places[id].column);
  const rows = drawing.nodes.map(({ id }) => places[id].row);
  const minC = Math.min(...cols);
  const maxC = Math.max(...cols, minC + 1);
  const minR = Math.min(...rows);
  const maxR = Math.max(...rows, minR + 1);

  const pos = (id: NodeId) => {
    const along = (places[id].column - minC) / (maxC - minC);
    const across = (places[id].row - minR) / (maxR - minR);
    return {
      x: padX + (upright ? across : along) * (width - 2 * padX),
      y: padY + (upright ? along : across) * (height - 2 * padY),
    };
  };

  const label = failed ? `${copy.mapTitle}: ${words.nodes[failed]} (${copy.mapGaveWay})` : copy.mapTitle;
  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': label,
    class: 'report-map-svg',
  });

  // Padrão de hachura para o ponto que cedeu.
  const defs = svgEl('defs', {});
  const pattern = svgEl('pattern', {
    id: 'report-hatch',
    width: 6,
    height: 6,
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(-45)',
  });
  pattern.append(svgEl('rect', { width: 6, height: 6, fill: '#000' }));
  pattern.append(svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#fff', 'stroke-width': 2.5 }));
  defs.append(pattern);
  svg.append(defs);

  // Ligações.
  for (const link of drawing.links) {
    const a = pos(link.from);
    const b = pos(link.to);
    const dashed = link.kind !== 'request';
    svg.append(
      svgEl('line', {
        x1: a.x.toFixed(1),
        y1: a.y.toFixed(1),
        x2: b.x.toFixed(1),
        y2: b.y.toFixed(1),
        stroke: link.from === failed || link.to === failed ? '#fff' : '#737373',
        'stroke-width': link.from === failed || link.to === failed ? 1.5 : 1,
        ...(dashed ? { 'stroke-dasharray': link.kind === 'region' ? '4 4' : '3 3' } : {}),
      }),
    );
    if (link.kind === 'region') {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      svg.append(
        svgEl('path', {
          d: `M${(mx - 4).toFixed(1)} ${(my - 4).toFixed(1)} L${(mx + 4).toFixed(1)} ${(my + 4).toFixed(1)} M${(mx + 4).toFixed(1)} ${(my - 4).toFixed(1)} L${(mx - 4).toFixed(1)} ${(my + 4).toFixed(1)}`,
          stroke: '#fff',
          'stroke-width': 1.5,
        }),
      );
    }
  }

  // Nós.
  for (const node of drawing.nodes) {
    const { x, y } = pos(node.id);
    const isFailed = node.id === failed;
    const w = node.id === 'app' ? (node.count > 1 ? 38 : node.traits.includes('bigger') ? 32 : 22) : 22;
    const h = node.id === 'app' ? 24 : 20;

    svg.append(
      svgEl('rect', {
        x: (x - w / 2).toFixed(1),
        y: (y - h / 2).toFixed(1),
        width: w,
        height: h,
        fill: isFailed ? 'url(#report-hatch)' : '#000',
        stroke: isFailed ? '#fff' : '#a8a8a8',
        'stroke-width': isFailed ? 2.2 : 1.1,
      }),
    );

    if (node.id === 'app' && node.count > 1) {
      const countText = svgEl('text', {
        x: x.toFixed(1),
        y: (y + 3.5).toFixed(1),
        'text-anchor': 'middle',
        fill: isFailed ? '#fff' : '#ededed',
        'font-size': font,
        'font-weight': 700,
        ...halo,
      });
      countText.textContent = `${node.count}×`;
      svg.append(countText);
    }

    const above = !upright && places[node.id].row < 1;
    const labelY = above ? y - h / 2 - 6 : y + h / 2 + 12;
    const shortName = upright
      ? shortNodeName(node.id, words.lang)
      : words.nodes[node.id]
          .replace(/^Conexões compartilhadas$/, 'Pool')
          .replace(/^Shared connections$/, 'Pool')
          .replace(/^Provedor de pagamento$/, 'Provedor')
          .replace(/^Payment provider$/, 'Provider')
          .replace(/^Assentos da segunda região$/, 'Assentos 2ª reg.')
          .replace(/^Second region seats$/, '2nd region seats')
          .replace(/^Chaves de compra$/, 'Chaves')
          .replace(/^Purchase keys$/, 'Keys');
    const text = svgEl('text', {
      x: x.toFixed(1),
      y: labelY.toFixed(1),
      'text-anchor': 'middle',
      fill: isFailed ? '#fff' : '#a8a8a8',
      'font-size': isFailed ? font + 1 : font,
      'font-weight': isFailed ? 700 : 500,
      ...halo,
    });
    text.textContent = shortName;
    svg.append(text);

    if (isFailed) {
      const badgeY = above ? labelY - 14 : labelY + 13;
      const badge = svgEl('text', {
        x: x.toFixed(1),
        y: badgeY.toFixed(1),
        'text-anchor': 'middle',
        fill: '#fff',
        'font-size': upright ? 12 : 11,
        'font-weight': 700,
        ...halo,
      });
      badge.textContent = copy.mapGaveWay;
      svg.append(badge);
    }
  }

  host.replaceChildren(svg);
}

export interface ReportActions {
  onBackTo: (room: RoomId) => void;
  onRestart: () => void;
  onCopied: (code: string) => void;
  announce: (text: string) => void;
}

/** Tempo máximo de cada fatia da busca, em ms: abaixo de um quadro. */
const SLICE = 8;

/**
 * Renderiza o relatório editorial da noite: veredito grande, números principais, detalhes sob demanda,
 * linha causal "às Xh você escolheu Y", "e se", voltar a uma sala, copiar link e casos reais.
 */
export function renderReport(
  container: HTMLElement,
  choices: Choices,
  words: NightText,
  shared: boolean,
  actions: ReportActions,
  signal: AbortSignal,
): Report {
  const { report, regretted, swaps, pair } = verdictOf(choices);
  const copy = closingCopy[words.lang].report;
  const { lang } = words;

  container.dataset['outcome'] = report.outcome;

  // Banner de link compartilhado (outra pessoa abriu #n=…).
  const sharedBanner = find<HTMLElement>(container, '[data-report-shared]');
  sharedBanner.hidden = !shared;
  if (shared) {
    find(sharedBanner, '[data-shared-text]').textContent = copy.shared;
    const playOwn = find<HTMLButtonElement>(sharedBanner, '[data-play-own]');
    playOwn.textContent = copy.playOwn;
    playOwn.addEventListener('click', () => actions.onRestart(), { signal });
  }

  // Veredito grande.
  const outcomeCopy = words.outcomes[report.outcome];
  find(container, '[data-verdict-title]').textContent = outcomeCopy.title;
  find(container, '[data-verdict-text]').textContent = outcomeCopy.text(report);

  // Onde cedeu (quando degradou ou caiu).
  const gaveWayBox = find<HTMLElement>(container, '[data-gave-way]');
  if (report.gaveWay) {
    gaveWayBox.hidden = false;
    find(gaveWayBox, '[data-gave-way-label]').textContent = words.report.gaveWay;
    find(gaveWayBox, '[data-gave-way-text]').textContent = words.causes[report.gaveWay.id](
      report.gaveWay,
      regretted(report.gaveWay),
    );
  } else {
    gaveWayBox.hidden = true;
  }

  // Desenho final da arquitetura montada (com ponto de falha marcado quando houver).
  find(container, '[data-report-map-title]').textContent = copy.mapTitle;
  renderArchitectureMap(find(container, '[data-report-map-svg]'), choices, report, words);

  // Resumo em 4 números principais.
  const summary = find(container, '[data-report-summary]');
  summary.replaceChildren();
  const coreMetrics: { label: string; value: string; sub?: string; alert?: boolean }[] = [
    {
      label: words.report.sold,
      value: `${count(report.sold, lang)} / ${count(SEATS, lang)}`,
      sub: words.report.soldOut(report),
    },
    {
      label: words.report.duplicated,
      value: count(report.duplicated, lang),
      alert: report.duplicated > 0,
    },
    {
      label: words.report.undue,
      value: count(report.undue, lang),
      alert: report.undue > 0,
    },
    {
      label: words.report.cost,
      value: money(report.cost, lang),
      sub: `${words.report.hours}: ${words.ui.hours(report.hours)}`,
    },
  ];
  for (const item of coreMetrics) {
    const div = document.createElement('div');
    if (item.alert) div.dataset['alert'] = '';
    const dt = document.createElement('dt');
    dt.textContent = item.label;
    const dd = document.createElement('dd');
    const strong = document.createElement('strong');
    strong.textContent = item.value;
    dd.append(strong);
    if (item.sub) {
      const small = document.createElement('small');
      small.textContent = item.sub;
      dd.append(small);
    }
    div.append(dt, dd);
    summary.append(div);
  }

  // Detalhes sob demanda (<details> fechado por padrão).
  const details = find<HTMLDetailsElement>(container, '[data-report-details]');
  details.open = false;
  find(details, 'summary').textContent = copy.moreNumbers;

  const extraList = find(details, '[data-report-extra]');
  extraList.replaceChildren();
  const extraMetrics: [string, string][] = [
    [words.report.refused, count(report.refused, lang)],
    [words.report.refunded, count(report.refunded, lang)],
    [words.report.locked, count(report.locked, lang)],
    [words.report.down, words.report.minutes(report.downMinutes)],
    [words.report.longestWait, words.report.minutes(report.longestWait)],
  ];
  for (const [label, value] of extraMetrics) {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    div.append(dt, dd);
    extraList.append(div);
  }

  // Arquitetura montada em cada parada + nota das 19h58 (que só aparece depois das 20h).
  find(details, '[data-choices-title]').textContent = copy.choicesTitle;
  const choicesList = find(details, '[data-report-choices]');
  choicesList.replaceChildren();
  for (const room of rooms) {
    const li = document.createElement('li');
    const time = document.createElement('span');
    time.className = 'r-time';
    time.textContent = timeOf(room.id, lang);
    const chosen = choices[room.id] ?? [];
    const desc = document.createElement('span');
    desc.textContent = chosen.length
      ? chosen.map((piece) => `${words.pieces[piece].name} (${words.pieces[piece].concept})`).join(', ')
      : copy.untouched;
    li.append(time, desc);
    choicesList.append(li);
  }

  // Nota da decisão das 19h58 (visível após as 20h).
  const doorNoteEl = find<HTMLElement>(container, '[data-door-note]');
  const doorExplain = explain('door', choices, words);
  const doorNote = doorExplain.notes[0];
  if (doorNote) {
    doorNoteEl.hidden = false;
    find(doorNoteEl, '[data-door-note-title]').textContent =
      `${copy.doorNote}: ${doorNote.name} — ${doorNote.concept}`;
    find(doorNoteEl, '[data-door-note-gain]').textContent = `${words.labels.gain}: ${doorNote.gain}`;
    find(doorNoteEl, '[data-door-note-cost]').textContent = `${words.labels.cost}: ${doorNote.cost}`;
    find(doorNoteEl, '[data-door-note-best]').textContent = `${words.labels.best}: ${doorNote.best}`;
  } else {
    doorNoteEl.hidden = true;
  }

  // Linha do tempo causal ("De onde veio").
  find(container, '[data-chain-title]').textContent = words.report.chain;
  const chainList = find(container, '[data-report-chain]');
  chainList.replaceChildren();
  if (report.causes.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = copy.noCauses;
    chainList.append(li);
  } else {
    // Primeiro as escolhas da tarde, na ordem das salas; depois o que aconteceu, na ordem do relógio.
    const told = report.causes.map((cause) => ({
      cause,
      blamed: regretted(cause) && cause.id !== 'flicker',
    }));
    told.sort((a, b) =>
      a.blamed && b.blamed
        ? 0
        : a.blamed !== b.blamed
          ? Number(b.blamed) - Number(a.blamed)
          : a.cause.minute - b.cause.minute,
    );
    for (const { cause, blamed } of told) {
      const li = document.createElement('li');
      const time = document.createElement('span');
      time.className = 'r-time';
      // Sem escolha a cobrar, o que vale é a hora em que aconteceu.
      time.textContent = blamed ? timeOf(cause.room, lang) : clock(cause.minute, lang);
      const text = document.createElement('p');
      text.textContent = words.causes[cause.id](cause, blamed);
      li.append(time, text);
      chainList.append(li);
    }
  }

  // O que mudaria com outra escolha (whatIf).
  const whatIfSection = find<HTMLElement>(container, '[data-what-if]');
  const heading = report.outcome === 'held' ? 'held' : swaps.length ? 'lost' : 'none';
  whatIfSection.hidden = report.outcome === 'held' && !swaps.length;
  find(whatIfSection, '[data-what-if-title]').textContent = words.report.whatIf[heading];
  const list = find(whatIfSection, '[data-what-if-list]');
  list.replaceChildren();
  const line = () => {
    const li = document.createElement('li');
    li.append(document.createElement('p'));
    list.append(li);
    return li;
  };
  const say = (li: HTMLElement, phrase: string, room: RoomId | null) => {
    find(li, 'p').textContent = phrase;
    if (!room) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'r-link-btn';
    btn.textContent = words.report.back(timeOf(room, lang));
    btn.addEventListener('click', () => actions.onBackTo(room), { signal });
    li.append(btn);
  };
  for (const option of swaps) say(line(), words.whatIf(option), option.room);
  if (pair) {
    // A busca do par testa centenas de noites: anda em fatias curtas, com o espaço da frase já reservado.
    const li = line();
    li.dataset['pair'] = '';
    say(li, words.report.noSwap, null);
    const search = () => {
      if (signal.aborted) return;
      const until = performance.now() + SLICE;
      let step = pair.next();
      while (!step.done && performance.now() < until) step = pair.next();
      if (!step.done) setTimeout(search);
      else if (step.value)
        say(li, `${words.report.noSwap} ${words.pair(step.value)}`, step.value.swaps[0].room);
      else say(li, words.report.noPair, null);
    };
    setTimeout(search);
  }

  // Voltar a qualquer sala.
  find(container, '[data-back-rooms-title]').textContent = copy.backTitle;
  const backList = find(container, '[data-back-rooms]');
  backList.replaceChildren();
  for (const room of rooms) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'r-room-btn';
    btn.dataset['rewind'] = room.id;
    btn.textContent = timeOf(room.id, lang);
    btn.setAttribute('aria-label', words.report.back(timeOf(room.id, lang)));
    btn.addEventListener('click', () => actions.onBackTo(room.id), { signal });
    li.append(btn);
    backList.append(li);
  }

  // Copiar link (#n=…) e Começar de novo.
  const copyBtn = find<HTMLButtonElement>(container, '[data-copy-link]');
  copyBtn.textContent = words.report.copy;
  copyBtn.addEventListener(
    'click',
    async () => {
      const code = encode(choices);
      const url = `${window.location.origin}${window.location.pathname}${buildShareHash(choices)}`;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // Em contextos sem permissão de área de transferência, atualiza o hash para permitir copiar da barra.
        window.history.replaceState(null, '', buildShareHash(choices));
      }
      copyBtn.textContent = words.report.copied;
      actions.onCopied(code);
      actions.announce(words.report.copied);
    },
    { signal },
  );

  const againBtn = find<HTMLButtonElement>(container, '[data-restart]');
  againBtn.textContent = words.report.again;
  againBtn.addEventListener('click', () => actions.onRestart(), { signal });

  // Casos reais: Saga, webhook e locks.
  find(container, '[data-related-title]').textContent = words.report.related;
  const relatedList = find(container, '[data-related-cases]');
  relatedList.replaceChildren();
  for (const id of CASE_IDS) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = lang === 'pt' ? `/casos/${id}/` : `/en/cases/${id}/`;
    const strong = document.createElement('strong');
    strong.textContent = copy.cases[id].title;
    const span = document.createElement('span');
    span.textContent = copy.cases[id].line;
    a.append(strong, span);
    li.append(a);
    relatedList.append(li);
  }

  // Aviso discreto do modelo ilustrativo.
  find(container, '[data-report-notice]').textContent = words.report.notice;

  return report;
}
