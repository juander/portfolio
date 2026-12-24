import { BIGGER, MACHINE, REPLICA } from './engine';
import type { DrawnNode } from './board';
import { boxOf, GAP, type View } from './scene';
import { describe, expect, it } from 'vitest';
import { drawingOf } from './board';
import { panelOf, rooms, waysOf, type Choices } from './model';
import { after, between, restore, save, stagesOf, stops } from './play';
import {
  SETTLED,
  Stream,
  Trace,
  isTagAbove,
  placePortCenters,
  placeTagRects,
  routesOf,
  rowsOf,
  shortNodeName,
  slotSpot,
  spotOf,
  standOf,
  viewOf,
  type TagSpec,
} from './scene';

const pathsTo = (count: number): Choices[] =>
  rooms.slice(0, count).reduce<Choices[]>((paths, { id }) => paths.flatMap((path) => waysOf(path, id)), [{}]);

describe('ponto da noite', () => {
  it('guarda e recupera cada passo de cada sala, e o teste interrompido volta pronto', () => {
    rooms.slice(0, 3).forEach(({ id }, index) => {
      for (const choices of pathsTo(index)) {
        const look = { stop: id, step: 'look', choices } as const;
        expect(restore(save(look))).toEqual(look);
        for (const way of waysOf(choices, id))
          expect(restore(save({ stop: id, step: 'test', choices: way }))).toEqual({
            stop: id,
            step: 'result',
            choices: way,
          });
      }
    });
  });

  it('o que não é um ponto possível vira nada', () => {
    const later = save({ stop: 'database', step: 'look', choices: {} });
    for (const text of [null, '', 'machine', 'machine look', 'machine look 1zzz', 'quintal look 100', later])
      expect(restore(text)).toBeNull();
  });

  it('a noite anda em ordem e para no relatório', () => {
    expect(after('entrance')).toBe('machine');
    expect(after('machine')).toBe('database');
    expect(after('door')).toBe('opening');
    expect(after(stops.at(-1)!)).toBe('report');
  });

  it('recupera opening e report com todas as seis salas decididas, e recusa incompletas', () => {
    const full: Choices = {
      machine: ['replicas'],
      database: ['cache'],
      payment: ['breaker'],
      charge: ['key'],
      network: ['refuse'],
      door: ['waiting'],
    };
    expect(restore(save({ stop: 'opening', step: 'look', choices: full }))).toEqual({
      stop: 'opening',
      step: 'look',
      choices: full,
    });
    expect(restore(save({ stop: 'report', step: 'result', choices: full }))).toEqual({
      stop: 'report',
      step: 'result',
      choices: full,
    });
    expect(restore(save({ stop: 'report', step: 'result', choices: { machine: ['replicas'] } }))).toBeNull();
  });
});

describe('teste de carga', () => {
  it('às 14h avisa, derruba uma máquina, mantém a consequência para ler e volta ao painel final', () => {
    for (const choices of pathsTo(1)) {
      const stages = stagesOf('machine', choices);
      expect(stages.map(({ event }) => event)).toEqual([null, 'warn', 'drop', 'lost', 'recover']);
      const afterPanel = panelOf('machine', choices, 'after');
      expect(stages[1]!.panel).toEqual(afterPanel);
      expect(stages.at(-1)!.panel).toEqual(afterPanel);
      expect(stages[1]!.seconds).toBeGreaterThanOrEqual(0.7);
      expect(stages[3]!.seconds).toBeGreaterThanOrEqual(2);
      const { strain } = stages[3]!.panel;
      expect(strain, 'só réplicas seguram a queda').toBe(
        choices.machine!.includes('replicas') ? null : 'down',
      );
    }
  });

  it('entre dois painéis, as medidas andam e o estado já é o do destino', () => {
    const [from, to] = [panelOf('machine', {}, 'before'), panelOf('machine', { machine: [] }, 'after')];
    expect(between(from, to, 1)).toEqual(to);
    const half = between(from, to, 0.5);
    expect(half.strain).toBe('cpu');
    expect(half.vitals.p99).toBeGreaterThan(from.vitals.p99);
    expect(half.vitals.p99).toBeLessThan(to.vitals.p99);
  });

  it('na queda total, o processador zera de imediato e média/p99 não melhoram', () => {
    const stages = stagesOf('machine', { machine: ['bigger'] });
    const steady = stages[1]!.panel;
    const down = stages[2]!.panel;
    const mid = between(steady, down, 0.5);
    expect(mid.vitals.cpu).toBe(0);
    expect(mid.vitals.mean).toBeGreaterThanOrEqual(steady.vitals.mean);
    expect(mid.vitals.p99).toBeGreaterThanOrEqual(steady.vitals.p99);
  });

  it('às 15h com cache avisa e provoca expiração simultânea; sem cache destaca falha se houver', () => {
    const withCache = stagesOf('database', { machine: ['replicas'], database: ['cache'] });
    expect(withCache.map(({ event }) => event)).toEqual([null, 'expire-warn', 'expired', null]);
    expect(withCache[2]!.seconds).toBeGreaterThanOrEqual(2.4);

    const broken = stagesOf('database', { machine: ['replicas'], database: [] });
    expect(broken.map(({ event }) => event)).toEqual([null, 'db-strain']);

    const routeBypass = routesOf(drawingOf({ machine: ['replicas'], database: ['cache'] }, 'database'), {
      bypassCache: true,
    }).find(({ traffic }) => traffic === 'map')!;
    expect(routeBypass.path.at(-1)).toBe('database');

    const routeCopy = routesOf(drawingOf({ machine: ['replicas'], database: ['copy'] }, 'database')).find(
      ({ traffic }) => traffic === 'map',
    )!;
    expect(routeCopy.path.at(-1)).toBe('copy');
  });

  it('às 16h30 destaca cascata, tempestade de retry, circuit breaker aberto ou fila com worker', () => {
    const base = { machine: ['replicas'], database: ['cache'] } as const;
    expect(stagesOf('payment', { ...base, payment: [] }).map(({ event }) => event)).toEqual([
      null,
      'pay-cascade',
    ]);
    expect(stagesOf('payment', { ...base, payment: ['retry'] }).map(({ event }) => event)).toEqual([
      null,
      'pay-storm',
    ]);
    expect(stagesOf('payment', { ...base, payment: ['breaker'] }).map(({ event }) => event)).toEqual([
      null,
      'pay-breaker',
    ]);
    expect(stagesOf('payment', { ...base, payment: ['queue'] }).map(({ event }) => event)).toEqual([
      null,
      'pay-queue',
    ]);
    expect(stagesOf('payment', { ...base, payment: ['breaker', 'queue'] }).map(({ event }) => event)).toEqual(
      [null, 'pay-queue', 'pay-breaker'],
    );
  });

  it('às 18h executa o evento de auditoria das cobranças', () => {
    const base = { machine: ['replicas'], database: ['cache'], payment: ['queue'] } as const;
    expect(stagesOf('charge', { ...base, charge: ['key', 'saga'] }).map(({ event }) => event)).toEqual([
      null,
      'charge-audit',
    ]);
  });

  it('às 19h executa o evento de partição da rede entre as duas regiões', () => {
    const base = { machine: ['replicas'], database: ['cache'], payment: ['queue'], charge: ['key'] } as const;
    for (const pick of ['refuse', 'both', 'quota'] as const) {
      expect(stagesOf('network', { ...base, network: [pick] }).map(({ event }) => event)).toEqual([
        null,
        'net-split',
      ]);
    }
  });
});

describe('desenho em profundidade', () => {
  const sizes = [
    { width: 960, height: 540 },
    { width: 1300, height: 620 },
    { width: 700, height: 420 },
    { width: 350, height: 320 },
    { width: 280, height: 300 },
  ];

  it('todo caminho de pedido passa só por ligações que existem, em qualquer noite', () => {
    rooms.slice(0, 5).forEach(({ id }, index) => {
      for (const choices of pathsTo(index + 1)) {
        const drawing = drawingOf(choices, id);
        const links = new Set(drawing.links.map(({ from, to }) => `${from} ${to}`));
        for (const { path } of routesOf(drawing))
          path.slice(1).forEach((to, i) => {
            if (!links.has(`${path[i]!} ${to}`))
              throw new Error(`${path[i]!} ${to}: ${JSON.stringify(choices)}`);
          });
      }
    });
  });

  it.each(sizes)('às 14h tudo cabe no desenho de $width por $height, e o que está longe é menor', (size) => {
    const view = viewOf(size, rowsOf('machine', {}));
    for (const way of waysOf({}, 'machine')) {
      const spots = drawingOf(way, 'machine').nodes.map(({ id }) => spotOf(view, id));
      for (const { x, y } of spots) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(size.width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(size.height);
      }
    }
    expect(spotOf(view, 'crowd').scale).toBeGreaterThan(spotOf(view, 'database').scale);
    // Dois encaixes nunca ficam tão perto que o dedo confunda um com o outro.
    const [front, app] = [slotSpot(view, 'machine', 'front'), slotSpot(view, 'machine', 'app')];
    expect(Math.hypot(front.x - app.x, front.y - app.y)).toBeGreaterThan(60);
    // O encaixe da entrada às 14h coincide com o ponto onde a CDN nasce.
    expect(front).toEqual(spotOf(view, 'cdn'));
  });

  it('o caminho medido volta ao mesmo ponto, e um passo longe é menor na tela', () => {
    const spots = [
      { x: 0, y: 0, scale: 1 },
      { x: 300, y: -40, scale: 0.7 },
      { x: 420, y: 60, scale: 0.7 },
    ];
    const trace = new Trace(spots);
    trace.stops.forEach((stop, i) => {
      expect(trace.at(stop).x).toBeCloseTo(spots[i]!.x, 5);
      expect(trace.at(stop).y).toBeCloseTo(spots[i]!.y, 5);
    });
    const step = (at: number) => trace.at(at + 10).x - trace.at(at).x;
    expect(step(0)).toBeGreaterThan(step(trace.stops[1]! - 20));
  });

  it('a fila se forma antes da máquina quando o modelo diz que ela cedeu, e some quando não', () => {
    const view = viewOf(sizes[0]!, rowsOf('machine', {}));
    const waiting = (choices: Choices) => {
      const panel = panelOf('machine', choices, 'after');
      const route = routesOf(drawingOf(choices, 'machine')).find(({ traffic }) => traffic === 'map')!;
      const stream = new Stream(route, view, () => 30);
      stream.aim(panel);
      stream.advance(SETTLED);
      const app = spotOf(view, 'app');
      let near = 0;
      stream.each(0, (x) => (near += Number(x < app.x && x > app.x - 160)));
      return near;
    };
    expect(waiting({ machine: [] })).toBeGreaterThan(3 * waiting({ machine: ['replicas'] }));
  });
});

it('a largura desenhada das máquinas segue a capacidade que o motor calcula', () => {
  const view = { stacked: false } as View;
  const width = (count: number, traits: string[] = []) =>
    boxOf({ id: 'app', count, traits } as unknown as DrawnNode, view, 1).width;
  const one = width(1);
  const replicas = width(10);
  const column = (replicas - 4 * GAP) / 5;
  expect(width(1, ['bigger']) / one).toBeCloseTo(BIGGER / MACHINE);
  expect(column / one).toBeCloseTo(REPLICA / MACHINE);
});

it('nenhum rótulo cruza outro rótulo nem bloco alheio em todas as arquiteturas possíveis (1440, 768, 390)', () => {
  const boards = [
    { name: '1440x900', width: 920, height: 540 },
    { name: '768x1024', width: 716, height: 420 },
    { name: '390x844', width: 350, height: 340 },
  ];
  const seen = new Map<string, { room: (typeof rooms)[number]['id']; choices: Choices }>();
  let paths: Choices[] = [{}];
  for (const room of rooms.slice(0, 5)) {
    const next: Choices[] = [];
    for (const base of paths) {
      for (const way of waysOf(base, room.id)) {
        next.push(way);
        const shape = drawingOf(way, room.id)
          .nodes.map((n) => `${n.id}:${n.count}`)
          .sort()
          .join(',');
        const key = `${room.id}|${shape}`;
        if (!seen.has(key)) seen.set(key, { room: room.id, choices: way });
      }
    }
    const byShape = new Map<string, Choices>();
    for (const way of next) {
      const shape = drawingOf(way, room.id)
        .nodes.map((n) => `${n.id}:${n.count}`)
        .sort()
        .join(',');
      if (!byShape.has(shape)) byShape.set(shape, way);
    }
    paths = [...byShape.values()];
  }

  const overlap = (
    a: { left: number; top: number; right: number; bottom: number },
    b: { left: number; top: number; right: number; bottom: number },
  ) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 1 && h > 1 ? w * h : 0;
  };

  const crossed: string[] = [];
  for (const board of boards) {
    for (const [key, { room, choices }] of seen) {
      const drawing = drawingOf(choices, room);
      const view = viewOf(board, rowsOf(room, choices));
      const specs: TagSpec[] = drawing.nodes.map((node) => {
        const spot = standOf(view, node.id);
        const box = boxOf(node, view, spot.scale);
        const stacked = view.stacked;
        return {
          id: node.id,
          x: spot.x,
          y: spot.y,
          halfW: box.width / 2,
          halfH: box.height / 2,
          tagW:
            stacked || board.width < 780
              ? Math.min(82, Math.max(38, shortNodeName(node.id, 'pt', node.count).length * 7.5))
              : 112,
          tagH: stacked
            ? drawing.nodes.length <= 6 && ['app', 'database', 'crowd'].includes(node.id)
              ? 30
              : 20
            : drawing.nodes.length > 6 && !['app', 'database', 'crowd'].includes(node.id)
              ? 22
              : 34,
          prefer: stacked
            ? node.id === 'payment' ||
              node.id === 'saga' ||
              node.id === 'copy' ||
              node.id === 'cache' ||
              node.id === 'keys'
              ? 'above'
              : 'below'
            : node.id === 'payment' || node.id === 'saga'
              ? 'right'
              : isTagAbove(node.id)
                ? 'above'
                : 'below',
        };
      });
      const placed = placeTagRects(specs, board);
      const rects = specs.map((s) => {
        const pos = placed.get(s.id)!;
        const left = s.x + pos.left;
        const top = s.y + pos.top;
        return {
          id: s.id,
          tag: { left, top, right: left + s.tagW, bottom: top + s.tagH },
          box: { left: s.x - s.halfW, top: s.y - s.halfH, right: s.x + s.halfW, bottom: s.y + s.halfH },
        };
      });
      const centerToBox = (
        tag: { left: number; top: number; right: number; bottom: number },
        box: { left: number; top: number; right: number; bottom: number },
      ) => {
        const cx = (tag.left + tag.right) / 2;
        const cy = (tag.top + tag.bottom) / 2;
        const dx = Math.max(0, box.left - cx, cx - box.right);
        const dy = Math.max(0, box.top - cy, cy - box.bottom);
        return Math.hypot(dx, dy);
      };
      for (let i = 0; i < rects.length; i += 1) {
        const own = centerToBox(rects[i]!.tag, rects[i]!.box);
        const where = () => `${board.name} ${key} ${rects[i]!.id}`;
        for (let j = i + 1; j < rects.length; j += 1) {
          if (overlap(rects[i]!.tag, rects[j]!.tag) !== 0) crossed.push(`${where()} tag×tag ${rects[j]!.id}`);
        }
        for (let j = 0; j < rects.length; j += 1) {
          if (i === j) continue;
          if (overlap(rects[i]!.tag, rects[j]!.box) !== 0) crossed.push(`${where()} tag×box ${rects[j]!.id}`);
          if (!(own < centerToBox(rects[i]!.tag, rects[j]!.box)))
            crossed.push(`${where()} mais perto de ${rects[j]!.id}`);
        }
      }
    }
  }
  // Uma asserção só: um `expect` por par custa mais que o próprio posicionamento e estoura o prazo.
  expect(crossed).toEqual([]);
});

it('portas simultâneas ficam a pelo menos 52 px entre centros no celular', () => {
  const full: Choices = {
    machine: ['replicas', 'cdn'],
    database: ['cache', 'pooler'],
    payment: ['breaker', 'queue'],
    charge: ['key', 'saga'],
  };
  const board = { width: 358, height: 340 };
  const view = viewOf(board, rowsOf('charge', full));
  const groups = [
    ['app', 'queue', 'worker', 'payment'],
    ['worker', 'keys', 'payment'],
    ['database', 'saga', 'payment', 'app'],
  ] as const;
  for (const ids of groups) {
    const map = placePortCenters(
      ids.map((id) => ({ id, ...spotOf(view, id) })),
      board,
      56,
    );
    const pts = ids.map((id) => map.get(id)!);
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        const dist = Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y);
        expect(dist, `${ids[i]}↔${ids[j]}`).toBeGreaterThanOrEqual(52);
      }
    }
  }
});

it('Stream.follow não lança RangeError quando o trajeto muda de tamanho', () => {
  const choices: Choices = {
    machine: ['replicas', 'cdn'],
    database: ['cache', 'pooler'],
    payment: ['breaker', 'queue'],
    charge: ['key', 'saga'],
    network: ['quota'],
  };
  const drawing = drawingOf(choices, 'network');
  const rows = rowsOf('network', choices);
  const big = viewOf({ width: 1440, height: 600 }, rows);
  const small = viewOf({ width: 390, height: 340 }, rows);
  const routes = routesOf(drawing);
  for (const route of routes) {
    const a = new Stream(route, big, () => 40);
    a.advance(SETTLED);
    const b = new Stream(route, small, () => 24);
    expect(() => b.follow(a)).not.toThrow();
    const c = new Stream(route, big, () => 40);
    expect(() => c.follow(b)).not.toThrow();
  }
});
