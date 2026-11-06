// The form from the typescript-eslint quickstart. Run with: bun run lint
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/node_modules/', 'settings-app/web/dist/', 'settings-app/web/.angular/', 'graphify-out/', 'tests/staging/', 'tests/staging-state/', '.claude/worktrees/']),
  {
    files: ['**/*.{ts,mts,js,mjs}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      // This codebase uses `any` on purpose at its JSON edges. Left on, it buried every other finding.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  { files: ['settings-app/public/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['**/*.mjs', 'scripts/**/*.{js,mjs}'], languageOptions: { globals: globals.node } },
);
