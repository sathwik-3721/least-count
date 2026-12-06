import { defineConfig } from 'vitest/config';

// One root Vitest run covers every workspace. Each package can add its own
// vitest.config.ts later and be listed here if it needs a different environment.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/server', 'apps/web'],
  },
});
