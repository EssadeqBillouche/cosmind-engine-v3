// Build a video page: node tools/build.mjs videos/<id>
// Bundles engine + the video's video.js (+ aligned.json when the voice has been aligned) into build/index.html +
// bundle.js. Textures, models and SVGs are inlined as data URLs; Poppins is embedded for the overlay.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const V = path.resolve(process.argv[2] || '.');
if (!fs.existsSync(path.join(V, 'video.js'))) { console.error('no video.js in', V); process.exit(1); }
const out = path.join(V, 'build'); fs.mkdirSync(out, { recursive: true });
const alignedPath = path.join(V, 'aligned.json');
const virtual = {
  name: 'v3-alias',
  setup(b) {
    b.onResolve({ filter: /^@video\/aligned\.json$/ }, () => (fs.existsSync(alignedPath) ? { path: alignedPath } : { path: 'aligned-empty', namespace: 'v3' }));
    b.onLoad({ filter: /.*/, namespace: 'v3' }, () => ({ contents: 'null', loader: 'json' }));
    b.onResolve({ filter: /^@video\// }, a => ({ path: path.join(V, a.path.slice(7)) }));
    b.onResolve({ filter: /^@engine\// }, a => ({ path: path.join(ROOT, 'engine', a.path.slice(8)) }));
    b.onResolve({ filter: /^@assets\// }, a => ({ path: path.join(ROOT, 'assets', a.path.slice(8)) }));
    b.onResolve({ filter: /^three(\/.*)?$/ }, a => {
      const sub = a.path === 'three' ? 'build/three.module.js' : a.path.slice(6);
      return { path: path.join(ROOT, 'node_modules/three', sub.endsWith('.js') ? sub : sub + '.js') };
    });
  },
};
await build({
  entryPoints: [path.join(ROOT, 'engine/runtime/main.js')], bundle: true, format: 'esm', outfile: path.join(out, 'bundle.js'),
  plugins: [virtual], loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.svg': 'text', '.woff2': 'dataurl' }, logLevel: 'warning', minify: false,
});
const font = w => `@font-face{font-family:'Poppins';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, `assets/fonts/poppins-latin-${w}-normal.woff2`)).toString('base64')}) format('woff2');}`;
fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><title>${path.basename(V)}</title>
<style>${font(600)}${font(700)}${font(800)} html,body{margin:0;background:#000;} #root{position:relative;overflow:hidden;} canvas{display:block;width:100%;height:100%;}</style>
</head><body><div id="root"></div><div style="position:absolute;opacity:0;font:800 10px Poppins">.</div><div style="position:absolute;opacity:0;font:700 10px Poppins">.</div>
<script type="module" src="bundle.js"></script></body></html>`);
console.log('built', path.relative(ROOT, out));
