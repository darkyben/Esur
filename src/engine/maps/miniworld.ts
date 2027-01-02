import geo from './miniworld.geo.json';
import { grande } from './grande';
/** Zones, bonus et liaisons de la carte « Final Earth » de war.app. La Terre est ronde : les bords gauche et droit se rejoignent. */
export const miniworld = { ...grande('miniworld', 'Mini World', geo, ['midwest', 'libye', 'xinjiang']), wrap: [geo.bbox[0] - 45, geo.bbox[2] + 45] as [number, number] };
