import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // The engine and protocol must stay pure: no DOM, no Node APIs, no UI or network imports.
  {
    files: ['packages/*/src/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['react', 'react-*', 'socket.io*', 'node:*', 'fs', 'path', 'crypto'] },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'process'],
      // Shuffles must use the seeded RNG in rng.ts so games are replayable.
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG from rng.ts.' },
        { object: 'Date', property: 'now', message: 'Pass time in as an action field.' },
      ],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['apps/web/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['apps/server/**/*.ts', '*.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  prettier,
);
