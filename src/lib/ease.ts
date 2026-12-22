/** Aproximação exponencial: o resultado não depende da taxa de quadros. */
export const ease = (current: number, target: number, dt: number, tau: number): number =>
  target + (current - target) * Math.exp(-dt / tau);
