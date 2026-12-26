import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import ts from 'typescript-eslint';

// Fronteiras entre módulos (docs/ARCHITECTURE.md, seção 2): cada pasta só importa o que está na lista.
const allow = {
  contracts: [],
  sim: ['contracts'],
  input: ['contracts'],
  world: ['contracts'],
  render: ['contracts', 'world', 'files'],
  audio: ['contracts', 'files'],
  ui: ['contracts'],
  coach: ['contracts'],
  modes: ['contracts', 'coach'],
  files: [],
};
const modules = ['contracts', 'sim', 'input', 'world', 'render', 'audio', 'ui', 'coach', 'modes', 'files', 'app'];
const pure = ['contracts', 'sim', 'input', 'ui', 'audio', 'coach', 'modes', 'files'];

export default ts.config(
  { ignores: ['.claude', 'dist', 'dist-artifact', 'spikes', 'node_modules', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...ts.configs.strict,
  prettier,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { rules: { '@typescript-eslint/no-non-null-assertion': 'off' } },
  ...Object.entries(allow).map(([dir, ok]) => ({
    files: [`src/${dir}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: modules.filter((m) => m !== dir && !ok.includes(m)).map((m) => `**/${m}/**`), message: `src/${dir} não pode importar esse módulo.` },
            ...(pure.includes(dir) ? [{ group: ['three', 'three/*'], message: 'Só render e world usam three.' }] : []),
          ],
        },
      ],
    },
  })),
);
