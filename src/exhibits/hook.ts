/** O lugar do gancho não existe até ele ser merecido; aberto, não fecha mais, para nada encolher sob o dedo. */
export const reveal = (hook: HTMLElement, shown: boolean): void => {
  hook.dataset['shown'] = String(shown);
  const room = hook.closest<HTMLElement>('.hook-room');
  if (shown && room) room.dataset['open'] = 'true';
};
