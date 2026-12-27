import geo from './tremac.geo.json';
import { grande } from './grande';

/** Les lieux-dits autour de Trémac, à Guipry-Messac. Données OpenStreetMap, contours produits par tools/cartes/tremac.py. */
export const tremac = grande('tremac', 'Tremac', geo, ['loheac', 'guipry', 'le-boulay']);
