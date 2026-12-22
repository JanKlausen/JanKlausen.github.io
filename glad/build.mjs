// Bygger src/main.js til app.js. «node build.mjs --dev <fil>» lager en testversjon.
import { build } from 'esbuild';
const dev = process.argv.includes('--dev');
await build({
  entryPoints: [new URL('./src/main.js', import.meta.url).pathname],
  outfile: dev ? process.argv.at(-1) : new URL('./app.js', import.meta.url).pathname,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  legalComments: 'eof',
  define: { DEV: String(dev) },
});
