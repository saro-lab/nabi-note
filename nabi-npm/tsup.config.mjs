import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      ssr: 'src/ssr.ts',
      'viewer/index': 'src/viewer/index.ts',
      'diff/index': 'src/diff/index.ts',
      'merge/index': 'src/merge/index.ts',
    },
    outDir: 'dist',
    format: ['esm'],
    platform: 'neutral',
    target: 'es2022',
    dts: false,
    sourcemap: true,
    splitting: true,
    clean: false,
  },
  {
    entry: { 'nabi-note.min': 'src/index.ts' },
    outDir: 'dist/browser',
    format: ['iife'],
    define: { 'import.meta.url': '__nabiModuleUrl' },
    banner: {
      js: 'var __nabiModuleUrl = (() => { const src = typeof document !== "undefined" ? document.currentScript?.src || document.baseURI : "file:///"; return new URL(/\\/browser\\//.test(src) ? "../" : "./", src).href; })();',
    },
    globalName: 'NabiNote',
    platform: 'browser',
    target: 'es2022',
    dts: false,
    sourcemap: true,
    splitting: false,
    minify: true,
    clean: false,
    outExtension: () => ({ js: '.js' }),
  },
]);
