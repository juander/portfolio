import type { Case, Experience } from './types';

/** Os fatos da experiência que têm demonstração, na ordem em que aparecem no trabalho. */
export const casesOf = (experiences: readonly Experience[]): Case[] =>
  experiences.flatMap(({ role, organization, highlights }) =>
    highlights.flatMap((highlight) => {
      const { exhibit, teaser, cost } = highlight;
      if (!exhibit) return [];
      if (!teaser || !cost) throw new Error(`O caso ${exhibit} precisa de resumo e de custo.`);
      return [{ ...highlight, id: exhibit, teaser, cost, role, organization }];
    }),
  );
