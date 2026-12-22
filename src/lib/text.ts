const list = new Intl.ListFormat('pt-BR');

export const enumerate = (items: readonly string[]): string => list.format(items);
