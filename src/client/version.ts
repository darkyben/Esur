/** Lecture de la page d'accueil publiée : l'heure de construction (0 si absente) et les fichiers dont elle a besoin. */
export const versionOf = (html: string) => Number(html.match(/<meta name="version" content="(\d+)"/)?.[1] ?? 0);
export const filesOf = (html: string) => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
