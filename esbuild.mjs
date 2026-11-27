import * as esbuild from 'esbuild';
import { readdirSync } from 'node:fs';

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');
const tests = process.argv.includes('--tests');

const node = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode'],
  logLevel: 'warning',
};

const testEntries = (dir) =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.test.ts'))
    .map((name) => `${dir}/${name}`);

const configs = tests
  ? [
      { ...node, entryPoints: testEntries('test/unit'), outdir: 'out/test/unit', sourcemap: true },
      { ...node, entryPoints: testEntries('test/integration'), outdir: 'out/test/integration', sourcemap: true },
    ]
  : [
      {
        ...node,
        entryPoints: ['src/extension.ts'],
        outfile: 'dist/extension.js',
        minify: production,
        sourcemap: !production,
      },
      // One conversion with the built-in converter runs in its own thread.
      {
        ...node,
        entryPoints: ['src/bundled-worker.ts'],
        outfile: 'dist/bundled-worker.js',
        minify: production,
        sourcemap: !production,
      },
      // The player page runs in the editor's webview, which is a browser.
      {
        bundle: true,
        platform: 'browser',
        format: 'iife',
        target: 'chrome120',
        logLevel: 'warning',
        entryPoints: ['src/webview/player.ts'],
        outfile: 'dist/player.js',
        minify: production,
        sourcemap: !production,
      },
    ];

if (watch) {
  for (const config of configs) {
    const context = await esbuild.context(config);
    await context.watch();
  }
} else {
  await Promise.all(configs.map((config) => esbuild.build(config)));
}
