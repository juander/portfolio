import type { Locator } from '@playwright/test';

/** Impressão do canvas: muda se, e só se, o desenho mudou. */
export const drawing = (canvas: Locator) =>
  canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());

export const isMoving = async (canvas: Locator) => {
  const before = await drawing(canvas);
  await canvas.page().waitForTimeout(250);
  return before !== (await drawing(canvas));
};
