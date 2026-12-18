import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'
export default [
  { ignores: ['dist/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['scripts/**/*.mjs', '*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['scripts/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  { rules: { 'no-empty': ['error', { allowEmptyCatch: true }] } },
]
