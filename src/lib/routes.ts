import { contentFor } from '../content';
import type { Lang } from './lang';

/** O endereço da mesma página em cada idioma. */
export type Route = Record<Lang, string>;

export const home: Route = { pt: '/', en: '/en/' };

export const pageRoutes = {
  work: { pt: '/trabalho/', en: '/en/work/' },
  ai: { pt: '/ia/', en: '/en/ai/' },
  about: { pt: '/sobre/', en: '/en/about/' },
  night: { pt: '/sala-de-guerra/', en: '/en/war-room/' },
} satisfies Record<string, Route>;

export const caseRoute = (id: string): Route => ({ pt: `/casos/${id}/`, en: `/en/cases/${id}/` });

export const projectRoute = (id: string): Route => ({ pt: `/projetos/${id}/`, en: `/en/projects/${id}/` });

/** Todas as páginas indexáveis. Os ids de casos e projetos são os mesmos nos dois idiomas. */
export const routes: Route[] = [
  home,
  ...Object.values(pageRoutes),
  ...contentFor('pt').cases.map(({ id }) => caseRoute(id)),
  ...contentFor('pt').projects.map(({ id }) => projectRoute(id)),
];

/** A página atual nos dois idiomas. Fora da lista (como na 404), vale a inicial. */
export function routeOf(pathname: string): Route {
  const path = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return routes.find(({ pt, en }) => pt === path || en === path) ?? home;
}
