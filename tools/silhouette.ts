import { MAPS, type MapDef } from '../src/engine/engine';

/** Largeur du dessin, en points. La Bretagne sert aussi de fond à l'accueil, en grand. */
const wide = (id: string) => (id === 'bretagne2' ? 1400 : 560);

/** Les zones d'une carte, arrondies sur une grille : les frontières communes restent communes. Écriture relative, la plus courte. */
export function shape(m: MapDef) {
  const [x0, y0, x1, y1] = m.bbox, k = wide(m.id) / Math.max(x1 - x0, y1 - y0), at = (v: string, o: number) => Math.round((Number(v) - o) * k);
  const ring = (r: string) => {
    let p = [...r.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((q) => [at(q[1], x0), at(q[2], y0)]);
    for (let n = -1; n !== p.length;) { n = p.length; p = p.filter(([x, y], i) => { const [a, b] = p.at(i - 1)!; return x !== a || y !== b; }).filter(([x, y], i, l) => { const [a, b] = l.at(i - 1)!, [c, d] = l[(i + 1) % l.length]; return (x - a) * (d - y) !== (y - b) * (c - x) || (x - a) * (c - x) + (y - b) * (d - y) < 0; }); }
    if (p.length < 3) return '';
    return `M${p[0].join(' ')}l` + p.slice(1).map(([x, y], i) => [x - p[i][0], y - p[i][1]]).flat().join(' ').replace(/ -/g, '-') + 'z';
  };
  return { name: m.name, size: [Math.round((x1 - x0) * k), Math.round((y1 - y0) * k)], lands: m.territories.length, zones: m.regions.map((r) => r.d.split('M').filter(Boolean).map(ring).join('')) };
}
export const shapesFile = () => `// Écrit par tools/silhouettes.ts : les noms et les silhouettes des cartes, affichés sans charger les cartes elles-mêmes.
export interface Shape { name: string; /** largeur et hauteur du dessin */ size: number[]; /** nombre de régions */ lands: number; /** contour de chaque zone */ zones: string[] }
export const SHAPES: Record<string, Shape> = {
${Object.values(MAPS).map((m) => `  ${m.id}: ${JSON.stringify(shape(m))},`).join('\n')}
};
`;
