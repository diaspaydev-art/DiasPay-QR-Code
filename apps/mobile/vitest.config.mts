import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Tests de l’application. Les composants d’interface (test/ui) sont rendus avec react-native-web et react-dom/server
 * (déjà dépendances de l’application, pour la version web) : on vérifie le rendu et l’accessibilité (rôles, libellés,
 * états) sans simulateur. Le reste des tests porte sur la logique pure.
 */
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: 'react-native-web' },
      { find: '@react-native/assets-registry/registry', replacement: fileURLToPath(new URL('./test/ui/stubs/assets-registry.ts', import.meta.url)) },
      { find: /^@\//, replacement: fileURLToPath(new URL('./src/', import.meta.url)) },
    ],
    mainFields: ['module', 'main'],
    extensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.mjs', '.js', '.jsx', '.json'],
  },
  test: {
    server: { deps: { inline: [/react-native-web/, /react-native-svg/, /react-native-safe-area-context/] } },
  },
});
