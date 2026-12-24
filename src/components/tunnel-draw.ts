import { frames, marks, type Far } from './tunnel';

const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

export function drawTunnel(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  advance: number,
  count: number,
  end?: Far,
): void {
  context.clearRect(0, 0, width, height);
  context.strokeStyle = '#fff';
  context.fillStyle = '#fff';
  context.lineWidth = 1;
  const all = frames(advance, end);
  const far = all.at(-1);
  if (!far) return;

  context.globalAlpha = 0.2;
  context.beginPath();
  for (const [x, y] of CORNERS) {
    context.moveTo(x * width, y * height);
    context.lineTo((far.left + x * far.width) * width, (far.top + y * far.height) * height);
  }
  context.stroke();

  for (const frame of all) {
    context.globalAlpha = frame.alpha;
    context.strokeRect(frame.left * width, frame.top * height, frame.width * width, frame.height * height);
  }
  for (const { x, y, size, alpha } of marks(time, count, end)) {
    context.globalAlpha = alpha;
    context.fillRect(x * width - size / 2, y * height - size / 2, size, size);
  }
  context.globalAlpha = 1;
}
