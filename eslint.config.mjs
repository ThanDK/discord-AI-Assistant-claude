// The form from the typescript-eslint quickstart. Run with: bun run lint
// A gate since 2026-11-11 (docs/ADR-010): scripts/ci/checks.ps1 runs it, so every rule that is switched off
// or loosened here says why.
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/node_modules/', 'settings-app/web/dist/', 'settings-app/web/.angular/', 'graphify-out/', 'tests/staging/', 'tests/staging-state/', '.claude/worktrees/', 'tests/look/results/', 'tests/flow/results/']),
  {
    files: ['**/*.{ts,mts,js,mjs}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      // This codebase uses `any` on purpose at its JSON edges. Left on, it buried every other finding.
      '@typescript-eslint/no-explicit-any': 'off',
      // `try { ... } catch {}` is how this code says "this may fail and nothing follows from it" (a temp file
      // already gone, a log line that is not JSON). An empty block anywhere else is still an error.
      'no-empty': ['error', { allowEmptyCatch: true }],
      // `const { ownerId: _gone, ...rest } = raw` is how a key is left out of a copy.
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  { files: ['**/*.mjs', 'scripts/**/*.{js,mjs}'], languageOptions: { globals: globals.node } },
  // The guard is paused by the owner and is not edited (docs/RULES.md rule 10). Its regular expressions name control
  // characters and unusual spaces on purpose: those are what it refuses. Its escapes stay as written.
  { files: ['settings-app/hooks/guard.ts'], rules: { 'no-control-regex': 'off', 'no-irregular-whitespace': 'off', 'no-useless-escape': 'off' } },
  // R8 of ADR-022 (docs/review/architecture-2026-11-16/PLAN.md, section 2). Claude Code starts the guard before
  // every tool call, so it loads Node's own modules and nothing else: app code it loaded would run on every call
  // and could stop every call when it breaks. From ./guard-rules it takes only the type of the rule ids. Nothing
  // breaks this today, so it is absolute, with no baseline. This config is not the guard file, which stays as it
  // is. import() and require() are not seen here; tests/arch/graph.test.ts holds the same rule for every load
  // with a fixed name, those two included.
  {
    files: ['settings-app/hooks/guard.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', {
        paths: [{ name: './guard-rules', allowTypeImports: true, message: 'The guard takes only the type of the rule ids from ./guard-rules (import type), so no other file runs inside it (ADR-022 R8).' }],
        patterns: [{ regex: '^(?!node:|\\./guard-rules$)', message: 'The guard loads only node: modules and the type from ./guard-rules (ADR-022 R8): app code here would run on every tool call.' }],
      }],
    },
  },
);
