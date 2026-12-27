import type { MapDef } from '../types';

/** Contenu d'un fichier produit par tools/cartes/geo.py. */
export interface Geo {
  bbox: number[]; seaLinks: number[][];
  territories: { id: string; name: string; zone: string; x: number; y: number; r: number; adj: number[]; d: string }[];
  regions: { id: string; name: string; value: number; color?: string; x: number; y: number; d: string }[];
}
const PRE = ['Port', 'Relais', 'Dock', 'Balise', 'Station', 'Nœud', 'Forge', 'Cap', 'Orbite', 'Avant-poste'], POST = ['Prime', 'II', 'IV', '-7', '-9', 'Majeur', 'Alpha', 'Delta'];
const SECT = ['Secteur', 'Nébuleuse', 'Amas', 'Halo', 'Bras', 'Essaim', 'Ceinture'];
const spatial = (name: string, i: number) => (i % 3 ? `${PRE[(i * 7) % PRE.length]} ${name}` : `${name}${POST[(i * 5) % POST.length].replace(/^(?!-)/, ' ')}`);

/** Grande carte : tout vient du fichier de géométrie, départs distribués au hasard, neutres à 2 comme dans les parties war.app de référence. */
export function grande(id: string, name: string, geo: Geo, hillIds: string[]): MapDef {
  const T = geo.territories, hills = hillIds.map((h) => { const i = T.findIndex((t) => t.id === h); if (i < 0) throw new Error('territoire inconnu : ' + h); return i; });
  return {
    id, name, bbox: geo.bbox, hills, seaLinks: geo.seaLinks as [number, number][],
    territories: T.map((t, i) => ({ id: t.id, name: t.name, sci: spatial(t.name, i), region: geo.regions.findIndex((r) => r.id === t.zone), x: t.x, y: t.y, r: t.r, d: t.d, adj: t.adj, neutral: hills.includes(i) ? 5 : 2, hill: hills.includes(i) })),
    regions: geo.regions.map((r, i) => ({ ...r, sci: `${SECT[i % SECT.length]} ${r.name}`, members: T.flatMap((t, k) => (t.zone === r.id ? [k] : [])) })),
  };
}
