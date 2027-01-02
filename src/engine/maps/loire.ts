import type { SiteDef } from '../types';
import geo from './loire.geo.json';
import { grande } from './grande';

/* Dessins des châteaux : quelques briques communes, dans un cadre de 64 sur 64, le sol vers y = 60. */
const TUF = '#f0e3c4', OMBRE = '#d3c096', ARDOISE = '#46587a', NUIT = '#2c3347', VERT = '#6f9a5a', EAU = '#5b8fb8', BRIQUE = '#b9694d', SCHISTE = '#6d6670', OR = '#e0b04a';
const p = (d: string, c: string) => `<path d="${d}" fill="${c}"/>`;
/** Mur : coin haut gauche, largeur, pied à y = 60 sauf mention contraire. */
const mur = (x: number, y: number, w: number, c = TUF, b = 60) => p(`M${x} ${y}h${w}V${b}h${-w}z`, c);
/** Toit pointu posé sur une tour. */
const cone = (x: number, y: number, w: number, h: number, c = ARDOISE) => p(`M${x - 1} ${y}h${w + 2}L${x + w / 2} ${y - h}z`, c);
/** Toit à pans coupés, sur un corps de logis. */
const toit = (x: number, y: number, w: number, h: number, c = ARDOISE) => p(`M${x - 1} ${y}h${w + 2}l-4 ${-h}h${6 - w}z`, c);
/** Dôme à lanternon. */
const dome = (x: number, y: number, w: number, h: number) => p(`M${x} ${y}q0 ${-h} ${w / 2} ${-h}t${w / 2} ${h}z`, ARDOISE) + mur(x + w / 2 - 1.5, y - h - 4, 3, TUF, y - h) + cone(x + w / 2 - 1.5, y - h - 4, 3, 4);
/** Créneaux. */
const creneaux = (x: number, y: number, w: number, c = TUF) => { const n = Math.max(2, Math.round(w / 5)), k = w / (2 * n - 1); let d = `M${x} ${y}`; for (let i = 0; i < n; i++) d += `v-3h${k}v3${i < n - 1 ? `h${k}` : ''}`; return p(d + 'z', c); };
const tour = (x: number, y: number, w: number, h: number, c = TUF) => mur(x, y, w, c) + cone(x, y, w, h);
const fort = (x: number, y: number, w: number, c = TUF, b = 60) => mur(x, y, w, c, b) + creneaux(x, y, w, c);
/** Fenêtres et portes, sans contour. */
const trous = (...l: [number, number, number?, number?][]) => `<path stroke="none" d="${l.map(([x, y, w = 2, h = 4]) => `M${x} ${y}h${w}v${h}h${-w}z`).join('')}" fill="${NUIT}"/>`;
const porte = (x: number, w = 6, h = 9, b = 60) => `<path stroke="none" d="M${x} ${b}v${-h + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}z" fill="${NUIT}"/>`;
const eau = (y = 56) => p(`M2 ${y}q5 -3 10 0t10 0t10 0t10 0t10 0t10 0V62H2z`, EAU);
const dessin = (...l: string[]) => `<g stroke="${NUIT}" stroke-width="1" stroke-linejoin="round">${l.join('')}</g>`;

const merveille = (income: 1 | 2, name: string, text: string, ...pic: string[]): SiteDef => ({ name, kind: 'merveille', income, neutral: income === 2 ? 6 : 4, text, pic: dessin(...pic) });
const forteresse = (name: string, text: string, ...pic: string[]): SiteDef => ({ name, kind: 'forteresse', defense: .9, neutral: 4, text, pic: dessin(...pic) });
const vigie = (name: string, text: string, ...pic: string[]): SiteDef => ({ name, kind: 'vigie', sight: 3, neutral: 3, text, pic: dessin(...pic) });

/** Les châteaux. Chaque fait a été relu dans une source publique (Wikipédia, sites des châteaux, france.fr). */
const sites: Record<string, SiteDef> = {
  chambord: merveille(2, 'Château de Chambord', 'François Ier voulait éblouir : 426 pièces et 282 cheminées. Dans l’escalier à double spirale, deux personnes montent et descendent sans jamais se croiser.',
    mur(8, 42, 48), toit(18, 32, 28, 9), mur(18, 32, 28), tour(3, 38, 9, 12), tour(52, 38, 9, 12), tour(14, 30, 8, 13), tour(42, 30, 8, 13), mur(29, 12, 6, TUF, 23), dome(28, 12, 8, 4), mur(24, 19, 2, TUF, 24), mur(38, 19, 2, TUF, 24), porte(29), trous([25, 38], [31, 38], [37, 38], [6, 45], [56, 45], [17, 40], [45, 40])),
  chenonceau: merveille(2, 'Château de Chenonceau', 'Le « château des Dames » enjambe le Cher. Sa galerie, voulue par Catherine de Médicis, a servi d’hôpital pendant la Première Guerre mondiale : 2 254 blessés y furent soignés.',
    mur(4, 26, 16), toit(4, 26, 16, 11), tour(2, 22, 5, 9), tour(17, 22, 5, 9), mur(22, 32, 40, TUF, 46), toit(22, 32, 40, 7), p('M22 46h40v14h-4v-3a4 4 0 0 0-8 0v3h-4v-3a4 4 0 0 0-8 0v3h-4v-3a4 4 0 0 0-8 0v3h-4z', OMBRE), trous([10, 31], [14, 31], [10, 40], [14, 40], [27, 37], [34, 37], [41, 37], [48, 37], [55, 37]), eau(58)),
  villandry: merveille(1, 'Château de Villandry', 'Son potager se visite comme un tableau : neuf carrés de légumes dessinés au cordeau. Joachim Carvallo a recréé ces jardins à partir de 1908.',
    mur(8, 24, 34, TUF, 44), toit(8, 24, 34, 9), fort(42, 14, 12, OMBRE, 44), trous([13, 29], [20, 29], [27, 29], [34, 29], [47, 20], [47, 30]), p('M2 44h60v17H2z', OMBRE), ...[4, 24, 44].map((x) => p(`M${x} 46h16v13h-16z`, VERT) + p(`M${x + 8} 48l5 4.5-5 4.5-5-4.5z`, x === 24 ? BRIQUE : OR))),
  'azay-le-rideau': merveille(1, 'Château d’Azay-le-Rideau', 'Balzac y voyait « un diamant taillé à facettes serti par l’Indre ». Bâti par le financier Gilles Berthelot, il lui fut saisi par François Ier avant même d’être terminé.',
    mur(10, 30, 44, TUF, 54), toit(10, 30, 44, 14), mur(28, 18, 8, TUF, 54), cone(28, 18, 8, 7), mur(5, 27, 8, TUF, 54), cone(5, 27, 8, 14), mur(51, 27, 8, TUF, 54), cone(51, 27, 8, 14), porte(29.5, 5, 8, 54), trous([17, 35], [23, 35], [39, 35], [45, 35], [17, 44], [23, 44], [39, 44], [45, 44], [31, 24], [31, 34]), eau(55)),
  cheverny: merveille(1, 'Château de Cheverny', 'Ôte les deux pavillons des côtés : tu reconnais Moulinsart, le château du capitaine Haddock ! Une centaine de chiens de meute y vivent encore.',
    mur(4, 32, 13), dome(4, 32, 13, 11), mur(47, 32, 13), dome(47, 32, 13, 11), mur(17, 35, 30), toit(17, 35, 30, 8), mur(27, 29, 10), toit(27, 29, 10, 11), porte(29.5, 5, 9), trous([8, 38], [12, 38], [8, 48], [12, 48], [51, 38], [55, 38], [51, 48], [55, 48], [21, 40], [41, 40], [21, 49], [41, 49], [31, 34])),
  amboise: merveille(1, 'Château d’Amboise', 'En 1498, Charles VIII y meurt après s’être cogné la tête à une porte trop basse. Léonard de Vinci, mort tout près en 1519, reposerait dans la petite chapelle.',
    p('M2 60V46h60v14z', SCHISTE), mur(22, 28, 32, TUF, 46), toit(22, 28, 32, 10), fort(6, 26, 15, OMBRE), mur(46, 20, 5, TUF, 28), cone(46, 20, 5, 6), mur(54, 36, 7, TUF, 46), cone(54, 36, 7, 13), trous([11, 32], [14, 42], [11, 50], [27, 34], [34, 34], [41, 34], [48, 34], [56.5, 40])),
  blois: merveille(1, 'Château royal de Blois', 'Quatre ailes, quatre époques, et un escalier en dentelle de pierre marqué de salamandres. Henri III y fit assassiner le duc de Guise en 1588.',
    mur(4, 30, 56), toit(4, 30, 56, 12), mur(25, 20, 14), p('M24 20h16l-3-6H27z', ARDOISE), `<path d="M25 30l14-5M25 39l14-5M25 48l14-5M25 57l14-5" fill="none" stroke-width="2"/>`, mur(30.5, 20, 3, OMBRE), trous([9, 35], [17, 35], [45, 35], [53, 35], [9, 45], [17, 45], [45, 45], [53, 45])),
  usse: merveille(1, 'Château d’Ussé', 'Ses tours blanches auraient inspiré à Charles Perrault La Belle au bois dormant. Le conteur était l’ami du propriétaire, qui l’invita plusieurs fois.',
    p('M2 60V50q30-8 60 0v10z', VERT), mur(14, 32, 36, TUF, 52), toit(14, 32, 36, 9), mur(8, 28, 9, TUF, 52), cone(8, 28, 9, 16), mur(22, 24, 7, TUF, 52), cone(22, 24, 7, 16), mur(35, 20, 7, TUF, 52), cone(35, 20, 7, 16), mur(48, 28, 9, TUF, 52), cone(48, 28, 9, 16), trous([11, 34], [25, 31], [38, 27], [51, 34], [31, 40], [18, 40], [44, 40])),
  valencay: merveille(1, 'Château de Valençay', 'Talleyrand y logea malgré lui le roi d’Espagne Ferdinand VII, prisonnier de Napoléon. Pendant la Seconde Guerre mondiale, la Vénus de Milo y fut cachée.',
    mur(18, 34, 42), toit(18, 34, 42, 7), mur(30, 24, 14), toit(30, 24, 14, 12), tour(28, 22, 4, 6), tour(42, 22, 4, 6), mur(4, 28, 16), dome(4, 28, 16, 13), porte(34.5, 5, 9), trous([9, 34], [13, 34], [9, 46], [13, 46], [24, 40], [49, 40], [55, 40], [24, 49], [49, 49], [55, 49], [36, 30])),
  'chaumont-sur-loire': merveille(1, 'Château de Chaumont', 'Après la mort d’Henri II, Catherine de Médicis força sa rivale Diane de Poitiers à l’échanger contre Chenonceau. Depuis 1992, il accueille chaque année un festival des jardins.',
    mur(12, 34, 40), toit(12, 34, 40, 8), tour(3, 30, 13, 17), tour(48, 30, 13, 17), tour(23, 30, 7, 14), tour(34, 30, 7, 14), mur(29, 36, 6), porte(29.5, 5, 9), trous([8, 37], [8, 48], [53, 37], [53, 48], [18, 42], [43, 42], [25.5, 40], [36.5, 40])),
  'saint-georges-sur-loire': merveille(1, 'Château de Serrant', 'Tours de pierre sombre et façade de tuffeau blanc : tout l’Anjou en un château. Sa bibliothèque garde 12 000 volumes ; Napoléon y passa en 1808.',
    mur(14, 32, 36), toit(14, 32, 36, 9), mur(3, 28, 13, SCHISTE), dome(3, 28, 13, 11), mur(48, 28, 13, SCHISTE), dome(48, 28, 13, 11), porte(29, 6, 10), trous([20, 37], [26, 37], [36, 37], [42, 37], [20, 47], [42, 47], [8.5, 36], [53.5, 36], [8.5, 47], [53.5, 47])),
  'le-lude': merveille(1, 'Château du Lude', 'Jean de Daillon, chambellan de Louis XI, l’achète en 1457. En deux siècles, sa famille change la forteresse en demeure de plaisir au bord du Loir.',
    mur(12, 28, 40, TUF, 52), toit(12, 28, 40, 9), mur(3, 24, 13, OMBRE, 52), cone(3, 24, 13, 15), mur(48, 24, 13, OMBRE, 52), cone(48, 24, 13, 15), p('M2 52h60v4H2z', VERT), trous([20, 33], [27, 33], [34, 33], [41, 33], [20, 43], [27, 43], [34, 43], [41, 43], [8.5, 32], [53.5, 32]), eau(57)),
  'la-ferte-saint-aubin': merveille(1, 'Château de La Ferté-Saint-Aubin', 'Un château de brique en pleine Sologne, acheté en 1748 par le maréchal de Löwendal. Jean Renoir y tourna La Règle du jeu, sorti en 1939.',
    mur(20, 26, 36, BRIQUE, 52), toit(20, 26, 36, 11), mur(4, 34, 16, BRIQUE, 52), toit(4, 34, 16, 8), mur(36, 20, 5, TUF, 52), porte(36, 5, 9, 52), trous([8, 40], [14, 40], [25, 31], [30, 31], [45, 31], [50, 31], [25, 42], [30, 42], [45, 42], [50, 42], [37.5, 27]), eau(54)),
  montresor: merveille(1, 'Château de Montrésor', 'Le comte polonais Xavier Branicki le restaure à partir de 1849. Il y rassemble un vrai trésor : la vaisselle d’or et d’argent de rois de Pologne.',
    p('M2 60V48h60v12z', SCHISTE), mur(16, 28, 30, TUF, 48), toit(16, 28, 30, 11), mur(11, 24, 8, TUF, 48), cone(11, 24, 8, 12), mur(43, 24, 8, TUF, 48), cone(43, 24, 8, 12), p('M54 48V28l3 3 2-5 2 4v18z', OMBRE), trous([22, 33], [30, 33], [38, 33], [14, 31], [46, 31]), `<circle cx="31" cy="54" r="3.5" fill="${OR}"/>`),
  angers: forteresse('Château d’Angers', 'Dix-sept tours de schiste rayées de tuffeau, élevées à partir de 1230 pour tenir tête à la Bretagne. À l’abri : la tenture de l’Apocalypse, une centaine de mètres de tapisserie.',
    mur(4, 34, 56, SCHISTE), ...[3, 18, 33, 48].map((x) => mur(x, 22, 13, SCHISTE) + [28, 36, 44].map((y) => mur(x, y, 13, TUF, y + 3)).join('')), porte(29, 6, 9), trous([8.5, 50], [53.5, 50])),
  saumur: forteresse('Château de Saumur', 'C’est lui, peint derrière les vendanges de septembre, dans Les Très Riches Heures du duc de Berry. Napoléon en fit une prison, puis il devint un dépôt d’armes.',
    p('M2 60V50l10-4h40l10 4v10z', OMBRE), mur(14, 28, 36, TUF, 47), toit(14, 28, 36, 8), ...[6, 20, 35, 49].map((x) => mur(x, 24, 9, TUF, 48) + cone(x, 24, 9, 17)), porte(29, 6, 9, 47), trous([9.5, 31], [23.5, 31], [38.5, 31], [52.5, 31])),
  chinon: forteresse('Forteresse de Chinon', 'En février 1429, Jeanne d’Arc y rencontre le futur Charles VII. Henri II Plantagenêt y est mort en 1189, et de hauts dignitaires templiers y furent enfermés en 1308.',
    p('M2 60V50h60v10z', OMBRE), fort(4, 38, 56, TUF, 50), fort(8, 26, 11, TUF, 50), fort(44, 28, 12, TUF, 50), mur(28, 20, 8, TUF, 50), toit(28, 20, 8, 7), `<path d="M32 13V5h8l-2.5 2.5L40 10h-8" fill="${OR}"/>`, porte(29.5, 5, 8, 50), trous([12.5, 32], [49, 34], [31, 27])),
  loches: forteresse('Donjon de Loches', 'Foulque Nerra, comte d’Anjou, a dressé ce donjon de 36 mètres il y a mille ans. Ludovic Sforza, duc de Milan, y mourut prisonnier en 1508.',
    fort(18, 10, 26, OMBRE), fort(42, 26, 12, OMBRE), ...[18, 26, 34, 41].map((x) => mur(x, 14, 3, TUF)), mur(4, 46, 56, TUF), creneaux(4, 46, 56), porte(29, 6, 9), trous([23, 20], [31, 20], [38, 20], [23, 32], [31, 32], [38, 32], [47.5, 34])),
  langeais: forteresse('Château de Langeais', 'Le 6 décembre 1491, Anne de Bretagne, 14 ans, y épouse Charles VIII : la Bretagne commence à devenir française. Le pont-levis est toujours là.',
    mur(12, 28, 40, OMBRE), toit(12, 28, 40, 10), ...[4, 20, 35, 51].map((x) => mur(x, 24, 9, OMBRE) + mur(x - 1, 22, 11, TUF, 26) + cone(x - 1, 22, 11, 14)), porte(29, 6, 12), `<path d="M29 48L23 60M35 48l6 12" fill="none"/>`, trous([7.5, 32], [23.5, 32], [38.5, 32], [54.5, 32], [7.5, 44], [54.5, 44])),
  'sully-sur-loire': forteresse('Château de Sully', 'Maximilien de Béthune l’achète en 1602 et devient duc de Sully. Ses douves sont toujours en eau, et Voltaire, exilé de Paris, y trouva refuge.',
    mur(12, 28, 40, TUF, 54), creneaux(12, 28, 40), toit(14, 28, 36, 12), ...[4, 49].map((x) => mur(x, 24, 11, TUF, 54) + cone(x, 24, 11, 17)), ...[22, 35].map((x) => mur(x, 26, 7, TUF, 54) + cone(x, 26, 7, 12)), porte(29.5, 5, 9, 54), trous([8.5, 32], [53.5, 32], [24.5, 33], [37.5, 33], [17, 36], [45, 36]), eau(55)),
  chateaudun: forteresse('Château de Châteaudun', 'Son donjon rond, bâti vers 1180, monte à 42 mètres toit compris. Dunois, compagnon de Jeanne d’Arc, fit de la forteresse une vraie demeure.',
    p('M2 60V50h60v10z', SCHISTE), mur(24, 30, 37, TUF, 50), toit(24, 30, 37, 9), mur(6, 20, 17, OMBRE, 50), cone(6, 20, 17, 16), mur(38, 26, 6, TUF, 50), cone(38, 26, 6, 11), trous([13.5, 27], [13.5, 38], [29, 36], [49, 36], [55, 36], [40, 33], [29, 43], [49, 43], [55, 43])),
  'montreuil-bellay': forteresse('Château de Montreuil-Bellay', 'Geoffroy Plantagenêt assiégea longuement la première forteresse, qui ne céda qu’en 1151. Au Moyen Âge, sa cuisine était bâtie à part, par peur du feu.',
    mur(8, 34, 48, OMBRE), creneaux(8, 34, 48, OMBRE), tour(34, 20, 8, 14), mur(42, 26, 16), toit(42, 26, 16, 10), mur(18, 28, 9), cone(18, 28, 9, 11), tour(4, 32, 9, 13), porte(21, 6, 10), trous([7.5, 40], [37, 28], [37, 40], [46, 32], [52, 32], [46, 43], [52, 43])),
  vendome: forteresse('Château de Vendôme', 'Berceau des Bourbon-Vendôme, les ancêtres d’Henri IV. Le roi le prit lui-même à coups de canon en 1589 ; il n’en reste que des ruines au-dessus du Loir.',
    p('M2 60V50q14-8 30-7t30 7v10z', VERT), p('M8 50V26l3 2 3-4 4 3 3-2v24z', OMBRE), p('M21 46v-8l6 2 5-3 6 4 4-2v7z', TUF), p('M42 46V20l4 3 3-5 4 5 4-2v27z', OMBRE), trous([13.5, 34], [48.5, 30], [48.5, 38]), porte(29, 5, 6, 46)),
  brissac: vigie('Château de Brissac', 'Sept étages et environ 204 pièces : on le dit le plus haut de France. La même famille y habite depuis 1502.',
    mur(16, 14, 32), toit(16, 14, 32, 8), mur(27, 13, 10), dome(27, 13, 10, 4), tour(5, 26, 12, 13, OMBRE), tour(47, 26, 12, 13, OMBRE), porte(29, 6, 9), ...[18, 26, 34, 42].map((y) => trous([20, y], [25, y], [31, y], [37, y], [42, y])), trous([10, 32], [10, 44], [52, 32], [52, 44])),
  montsoreau: vigie('Château de Montsoreau', 'Le seul château de la Loire bâti dans le lit du fleuve. Alexandre Dumas l’a rendu célèbre avec La Dame de Monsoreau ; il abrite aujourd’hui un musée d’art contemporain.',
    mur(16, 26, 32, TUF, 52), toit(16, 26, 32, 12), fort(6, 20, 13, TUF, 52), fort(45, 20, 13, TUF, 52), mur(28, 20, 7, TUF, 26), cone(28, 20, 7, 8), trous([11.5, 27], [11.5, 38], [50.5, 27], [50.5, 38], [23, 32], [31, 32], [38, 32], [23, 42], [31, 42], [38, 42]), eau(53)),
  beaugency: vigie('Tour César de Beaugency', 'César n’y est pour rien : ce donjon de 36 mètres date du XIe siècle. C’est à Beaugency, en 1152, que fut annulé le mariage d’Aliénor d’Aquitaine et de Louis VII.',
    p('M20 60V10l5 2 4-3 5 3 5-3 5 2v49z', OMBRE), ...[20, 28, 34, 41].map((x) => mur(x, 16, 3, TUF)), mur(4, 48, 16), toit(4, 48, 16, 7), mur(44, 50, 16), toit(44, 50, 16, 7), porte(29, 5, 9), trous([25, 22], [38, 22], [25, 34], [38, 34], [9, 52], [14, 52], [49, 53], [54, 53])),
  gien: vigie('Château de Gien', 'Anne de France, fille de Louis XI, le fait bâtir à partir de 1482, tout en brique et en ardoise. Il abrite un musée de la chasse.',
    p('M2 60V50h60v10z', VERT), mur(10, 28, 46, BRIQUE, 50), toit(10, 28, 46, 11), mur(4, 22, 9, BRIQUE, 50), cone(4, 22, 9, 14), mur(30, 20, 8, BRIQUE, 50), cone(30, 20, 8, 12), `<path d="M16 46l4-5 4 5 4-5M42 46l4-5 4 5 4-5" fill="none" stroke="${TUF}"/>`, trous([7.5, 29], [33, 27], [33, 37], [18, 33], [24, 33], [43, 33], [49, 33])),
};

/** D'Angers à Gien : on passe d'une rive à l'autre par les ponts. Communes IGN / INSEE, Loire d'OpenStreetMap, contours produits par tools/cartes/loire.py. */
export const loire = grande('loire', 'Châteaux de la Loire', geo, ['tours', 'orleans', 'bauge'], undefined, sites);
