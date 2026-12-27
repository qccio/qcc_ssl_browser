// npm run build → dist/（直接在浏览器里载入这个目录）
// npm run dev   → 同上，但带源码映射，并在修改后自动重新编译；浏览器开发者工具里可以直接在 .ts 上下断点
import { build, context } from 'esbuild';
import { cpSync, rmSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
cpSync('static', 'dist', { recursive: true });
const dev = process.argv.includes('--dev');
const o = { bundle: true, format: 'iife', target: 'chrome120', legalComments: 'inline', charset: 'utf8', sourcemap: dev ? 'inline' : false };
const shim = (await build({ ...o, entryPoints: ['src/shim.ts'], write: false, minify: true, sourcemap: false })).outputFiles[0].text;
const inline = { name: 'shim', setup(b) { b.onResolve({ filter: /^shim$/ }, () => ({ path: 'shim', namespace: 'shim' })); b.onLoad({ filter: /.*/, namespace: 'shim' }, () => ({ contents: shim, loader: 'text' })); } };
const main = { ...o, entryPoints: ['src/viewer.ts', 'src/frame.ts', 'src/background.ts'], outdir: 'dist', plugins: [inline], logLevel: dev ? 'info' : 'warning' };
if (dev) await (await context(main)).watch(); else await build(main);
