import { defineProject } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tests render components to static HTML, so a DOM environment isn't needed.
export default defineProject({
  plugins: [react()],
  test: { name: 'web', environment: 'node', css: true },
});
