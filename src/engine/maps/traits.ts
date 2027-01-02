/** Petite boîte à dessin des monuments (voir `SiteDef.pic`) : un SVG de 64 sur 64, le sol vers y = 60. Le contour sombre est ajouté à l'affichage. */
export const PIERRE = '#f0e4c8', OMBRE = '#c4ad84', ARDOISE = '#54749a', TUILE = '#c25a3f', OR = '#eebb45', VERT = '#76a552', EAU = '#4fa3cc', ROCHE = '#93877a', NEIGE = '#ffffff', NUIT = '#3b2b1c', BRIQUE = '#cf7a55';
/** Une forme libre. */
export const p = (d: string, f: string) => `<path d="${d}" fill="${f}"/>`;
/** Un trait sans remplissage. */
export const trait = (d: string, w = 1.5, c = NUIT) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
export const r = (x: number, y: number, w: number, h: number, f: string) => p(`M${x} ${y}h${w}v${h}h${-w}z`, f);
export const rond = (x: number, y: number, q: number, f: string) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}"/>`;
/** Un toit pointu, posé sur y. */
export const toit = (x: number, y: number, w: number, h: number, f: string) => p(`M${x} ${y}h${w}L${x + w / 2} ${y - h}z`, f);
/** Une arche ou une porte sombre, posée sur y. */
export const arche = (x: number, y: number, w: number, h: number, f = NUIT) => `<path d="M${x} ${y}v${w / 2 - h}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}z" fill="${f}" stroke="none"/>`;
/** Un mur ou une tour crénelée, son sommet à y. */
export const tour = (x: number, y: number, w: number, h: number, f: string, n = 3) => { const k = w / (2 * n - 1); return p(`M${x} ${y + h}V${y}${Array.from({ length: n }, (_, i) => `h${k}${i < n - 1 ? `v3h${k}v-3` : ''}`).join('')}V${y + h}z`, f); };
/** Une étoile à cinq branches, comme les citadelles de Vauban. */
export const etoile = (x: number, y: number, R: number, q: number, f: string) => p('M' + Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, k = i % 2 ? q : R; return `${(x + k * Math.sin(a)).toFixed(1)} ${(y - k * Math.cos(a)).toFixed(1)}`; }).join('L') + 'z', f);
