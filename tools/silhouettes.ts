// Écrit src/client/silhouettes.ts : node tools/run.mjs tools/silhouettes.ts, après tout changement de carte (un test le rappelle).
import { writeFileSync } from 'node:fs';
import { shapesFile } from './silhouette';
writeFileSync('src/client/silhouettes.ts', shapesFile());
