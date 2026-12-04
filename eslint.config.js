// Lints packages/ (apps have their own configs). Packages are shared with the website,
// so they must stay pure TypeScript: no React, React Native, Expo or app aliases.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['apps/**', '**/node_modules/**'] },
  {
    files: ['packages/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-*',
                'react-native',
                'react-native-*',
                'expo',
                'expo-*',
                '@expo/*',
                '@/*',
              ],
              message: 'packages/ must stay pure TypeScript so they run on web and mobile.',
            },
          ],
        },
      ],
    },
  },
]);
