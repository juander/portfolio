import { routes } from '../src/lib/routes';

/** Todas as páginas indexáveis, nos dois idiomas. */
export const PAGES = routes.flatMap(({ pt, en }) => [pt, en]);
export const PAGES_PT = routes.map(({ pt }) => pt);
export const PAGES_EN = routes.map(({ en }) => en);
