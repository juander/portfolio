export const PARTS = 8;
export const INITIAL = 3;

export type Home = 'legado' | 'novo';

/** A migração segue a ordem das partes: quem já saiu do legado atende sozinho. */
export function homeOf(part: number, migrated: number): Home {
  return part < migrated ? 'novo' : 'legado';
}

export function describe(migrated: number): string {
  const legacy = PARTS - migrated;
  if (migrated === 0) return `Nada migrado. O legado atende as ${PARTS} partes.`;
  if (legacy === 0) return `As ${PARTS} partes migradas. O legado pode ser desligado.`;
  const done = migrated === 1 ? `1 de ${PARTS} partes migrada` : `${migrated} de ${PARTS} partes migradas`;
  return `${done}. O legado ainda atende ${legacy}.`;
}
