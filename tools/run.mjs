// Compile un script TypeScript (et ses workers) puis l'exécute : node tools/run.mjs tools/x.ts [args]
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const file = process.argv[2], out = path.resolve('node_modules/.cache/esur/' + path.basename(file).replace(/\.ts$/, '.mjs'));
await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
process.argv.splice(1, 2, out);
await import(pathToFileURL(out).href);
