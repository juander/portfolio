import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Os testes que varrem todas as noites passam de 5 s numa máquina ocupada.
  test: { include: ['src/**/*.test.ts'], testTimeout: 60_000 },
});
