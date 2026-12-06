import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  clean: true,
  // The engine workspace ships TypeScript source, so bundle it into the server output.
  noExternal: ['@least-count/engine', '@least-count/protocol'],
});
