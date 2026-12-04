// https://docs.expo.dev/guides/using-eslint/
const fs = require('node:fs');
const path = require('node:path');
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Every folder in src/features is an isolated feature.
const features = fs
  .readdirSync(path.join(__dirname, 'src/features'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*'] },
  {
    settings: {
      'import/resolver': { typescript: { project: './tsconfig.json' } },
    },
    rules: {
      'import/no-restricted-paths': [
        'error',
        {
          zones: [
            // core is shared infrastructure: it must not depend on features or routes.
            {
              target: './src/core',
              from: ['./src/features', './src/app'],
              message: 'core/ must stay feature-agnostic.',
            },
            // A feature may not import another feature.
            ...features.map((name) => ({
              target: `./src/features/${name}`,
              from: './src/features',
              except: [`./${name}`],
              message: 'Features are isolated. Move shared code to src/core.',
            })),
          ],
        },
      ],
      // Outside a feature, only its public index may be imported.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/features/*/*', '!@/features/registry'],
              message: "Import a feature via its index (e.g. '@/features/video-compress').",
            },
          ],
        },
      ],
    },
  },
]);
