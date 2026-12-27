import geo from './japon.geo.json';
import { grande } from './grande';
/** Zones, bonus et liaisons de la carte « Japan Shinkansen Bullet Train » de war.app ; les longues liaisons sont les lignes du Shinkansen. */
export const japon = grande('japon', 'Japon', geo, ['sendai', 'nagoya', 'hiroshima']);
