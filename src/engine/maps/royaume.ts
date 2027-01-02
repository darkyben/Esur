import type { SiteDef } from '../types';
import { grande } from './grande';
import geo from './royaume.geo.json';
import { ARDOISE, BRIQUE, EAU, NEIGE, NUIT, OMBRE, OR, PIERRE, ROCHE, TUILE, VERT } from './traits';

/* Dessins en viewBox 64 x 64, posés vers y = 60. Une lettre par couleur : une forme, puis ses ouvertures, sombres. */
const teinte = (f: string, trou = NUIT) => (d: string, ...trous: string[]) => `<path d="${d}" fill="${f}"/>${trous.length ? `<path d="${trous.join('')}" fill="${trou}" stroke="none"/>` : ''}`;
const P = teinte(PIERRE), S = teinte(OMBRE), D = teinte(ARDOISE), U = teinte(TUILE), F = teinte(OR), G = teinte(VERT), E = teinte(EAU), H = teinte(ROCHE), V = teinte(NEIGE), N = teinte(NUIT), B = teinte(BRIQUE), Z = teinte(ROCHE, NEIGE);
/** Anneau : la deuxième forme est un vrai trou. */
const Y = (d: string, trou: string) => `<path fill-rule="evenodd" d="${d}${trou}" fill="${ROCHE}"/>`;
const R = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
const C = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** Arche ou porte arrondie. */
const A = (x: number, y: number, w: number, h: number) => `M${x} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}z`;
/** Fenêtre en ogive. */
const O = (x: number, y: number, w: number, h: number) => `M${x} ${y + h}V${y + w}Q${x} ${y + w / 2} ${x + w / 2} ${y}Q${x + w} ${y + w / 2} ${x + w} ${y + w}V${y + h}z`;
/** Tour crénelée à trois merlons. */
const T = (x: number, y: number, w: number, h: number) => { const m = w / 5; return `M${x} ${y}h${m}v${m}h${m}v${-m}h${m}v${m}h${m}v${-m}h${m}v${h}h${-w}z`; };
/** Courtine crénelée. */
const W = (x: number, y: number, n: number, h: number) => `M${x} ${y}${'h3v3h3v-3'.repeat(n)}h3v${h}h${-(6 * n + 3)}z`;

const merveille = (income: 1 | 2, name: string, text: string, pic: string): SiteDef => ({ name, kind: 'merveille', income, neutral: income === 2 ? 6 : 4, text, pic });
const fort = (name: string, text: string, pic: string): SiteDef => ({ name, kind: 'forteresse', defense: 0.9, neutral: 4, text, pic });
const vigie = (name: string, text: string, pic: string): SiteDef => ({ name, kind: 'vigie', sight: 3, neutral: 3, text, pic });

/** Monuments du Royaume-Uni. Position réelle de chacun contrôlée par tools/cartes/royaume.py ; faits vérifiés le 2027-01-02. */
const sites: Record<string, SiteDef> = {
  stonehenge: merveille(2, 'Stonehenge', 'Sa pierre d’autel pèse 6 tonnes et vient du nord-est de l’Écosse, à 700 km de là. Personne ne sait comment elle a fait le voyage.',
    S(R(4, 26, 6, 34)) + S(R(18, 26, 6, 34)) + P(R(2, 19, 24, 6)) + S(R(30, 22, 7, 38)) + S(R(45, 22, 7, 38)) + P(R(28, 14, 26, 7)) + S('M56 40h6l1 20h-7z')),
  westminster: merveille(2, 'Westminster et Big Ben', 'Les souverains y sont couronnés depuis 1066. Big Ben n’est pas la tour, mais sa grosse cloche.',
    F('M40 20L46 3L52 20v40H40z', C(46, 27, 4), R(43, 36, 2, 18), R(47, 36, 2, 18)) + P(W(3, 38, 6, 22), O(7, 46, 4, 9), O(15, 46, 4, 9), O(23, 46, 4, 9), O(31, 46, 4, 9)) + D('M4 38V30l3-7 3 7v8z') + S(R(54, 44, 7, 16))),
  bushmills: merveille(2, 'Chaussée des Géants', '40 000 colonnes de basalte nées d’une coulée de lave. Selon la légende, le géant Finn McCool les posa pour aller se battre en Écosse.',
    [[3, 50], [13, 44], [23, 34], [33, 22], [43, 30], [53, 42]].map(([x, y]) => H(`M${x} ${y + 2}l2.5-3h4l2.5 3V60h-9z`)).join('')),
  york: merveille(2, 'Cathédrale d’York', 'Son grand vitrail de l’est, peint de 1405 à 1408, est presque aussi vaste qu’un court de tennis. Il raconte le début et la fin du monde.',
    P('M6 60V14l2-6 2 6h6l2-6 2 6v46z', O(10, 24, 6, 18), R(10, 46, 6, 8)) + P('M44 60V14l2-6 2 6h6l2-6 2 6v46z', O(48, 24, 6, 18), R(48, 46, 6, 8)) + S('M20 60V34l12-9 12 9v26z', O(26, 34, 12, 14), O(29, 51, 6, 9))),
  orcades: merveille(2, 'Skara Brae', 'Une tempête découvrit en 1850 ce village vieux de 5 000 ans, plus ancien que les pyramides. Les lits et les étagères de pierre y sont encore.',
    G('M2 60Q4 38 18 38T34 60z', A(14, 48, 8, 12)) + G('M34 60Q36 40 48 40T62 60z', A(44, 49, 8, 11)) + H('M14 36Q32 18 50 38Q42 36 36 46Q28 34 14 36z')),
  canterbury: merveille(1, 'Cathédrale de Canterbury', 'L’archevêque Thomas Becket y fut assassiné en 1170 par quatre chevaliers du roi. Les pèlerins y affluèrent pendant des siècles.',
    P('M25 60V12l2-7 2 7h6l2-7 2 7v48z', O(28, 18, 3, 14), O(33, 18, 3, 14), O(28, 46, 8, 14)) + S('M4 60V42l4-6h17v24z', O(8, 46, 4, 9), O(16, 46, 4, 9)) + S('M39 60V36h17l4 6v18z', O(44, 46, 4, 9), O(52, 46, 4, 9))),
  bath: merveille(1, 'Thermes romains de Bath', 'La source donne plus d’un million de litres d’eau à 46 °C par jour. Les Romains la dédièrent à la déesse Sulis Minerva.',
    D('M4 26L32 10L60 26z') + S(R(6, 28, 52, 4)) + [8, 19, 30, 41, 52].map((x) => P(R(x, 34, 4, 14))).join('') + E('M4 50h56v10H4z', 'M10 54q4-3 8 0t8 0 8 0 8 0 8 0v2q-4 3-8 0t-8 0-8 0-8 0-8 0z')),
  oxford: merveille(1, 'Université d’Oxford', 'On y enseignait déjà en 1096 : c’est la plus ancienne université du monde anglophone.',
    D('M14 34Q14 16 32 14Q50 16 50 34z') + P(R(29, 6, 6, 7)) + F('M31 2h2v4h-2z') + P('M12 36h40v24H12z', A(17, 41, 5, 13), A(25, 41, 5, 13), A(34, 41, 5, 13), A(42, 41, 5, 13)) + S(R(8, 56, 48, 4))),
  ironbridge: merveille(1, 'Iron Bridge', 'Le premier grand pont en fonte du monde, dressé en 1779. La révolution industrielle a grandi dans cette vallée.',
    U('M2 28L32 20L62 28V33H56V60H50A18 18 0 0 0 14 60H8V33H2z') + U('M19 60A13 13 0 0 1 45 60H42A10 10 0 0 0 22 60z')),
  lindisfarne: merveille(1, 'Île sainte de Lindisfarne', 'Le pillage de son monastère en 793 ouvre l’âge des Vikings. La marée coupe encore l’île du monde deux fois par jour.',
    P('M6 60V26h10v34z', O(9, 32, 4, 9)) + P('M16 40Q20 24 32 20Q44 24 48 40V34h10v26H46V48Q42 34 32 32Q22 34 18 48v12h-2z') + S('M48 34v-8l4 3 6-5v10z')),
  lewis: merveille(1, 'Pierres de Callanish', 'Ces pierres dressées il y a près de 5 000 ans dessinent une croix autour d’un cercle. On les disait géants pétrifiés.',
    S('M28 60L27 12L34 6L37 14L36 60z') + H('M16 60L15 28L21 24L23 60z') + H('M42 60L43 26L49 22L49 60z') + H('M5 60L6 40L11 36L12 60z') + H('M53 60L54 36L60 42L59 60z')),
  ripon: merveille(1, 'Abbaye de Fountains', 'Treize moines la fondent en 1132 ; elle devient l’une des plus riches du pays. Henri VIII la ferme en 1539.',
    P('M36 60V8h3v3h4V8h4v3h4V8h3v52z', O(41, 16, 8, 10), O(41, 30, 8, 10), A(41, 46, 8, 14)) + S('M4 60V34l6-4 5 5 7-4 6 4 8-3v28z', A(8, 42, 7, 18), A(18, 42, 7, 18), A(28, 42, 6, 18))),
  mull: merveille(1, 'Abbaye d’Iona', 'Le moine irlandais Colomba y débarque en 563 et fait de cette petite île le berceau du christianisme en Écosse.',
    Y('M33 16a13 13 0 1 0 .01 0z', 'M33 20a9 9 0 1 1-.01 0z') + H('M28 60l1-28h-7v-6h7l1-16h6l1 16h7v6h-7l1 28z') + S('M20 54h26v6H20z')),
  'sutton-hoo': merveille(1, 'Trésor de Sutton Hoo', 'En 1939, on découvre sous un tertre un navire de 27 m et son trésor. C’est sans doute la tombe de Raedwald, roi d’Est-Anglie.',
    F('M10 40Q8 6 32 4Q56 6 54 40V56L44 60V46H20V60L10 56z', 'M16 30q7-5 13 0v6q-7 3-13 0z', 'M35 30q6-5 13 0v6q-6 3-13 0z') + S('M30 34h4l1 12h-6z') + S('M22 49q10-5 20 0l-3 4q-7-3-14 0z')),
  cambridge: merveille(1, 'King’s College de Cambridge', 'Sa chapelle, commencée en 1446 par Henri VI, porte la plus grande voûte en éventail du monde.',
    P('M8 60V10l3-7 3 7v4h36v-4l3-7 3 7v50z', O(18, 22, 8, 22), O(28, 20, 8, 24), O(38, 22, 8, 22), O(28, 48, 8, 12)) + N('M8 14h48v2H8z')),
  lincoln: merveille(1, 'Cathédrale de Lincoln', 'Avec sa flèche, annoncée à 160 m, elle aurait été le plus haut édifice du monde de 1311 à 1548. Une tempête l’abattit.',
    D('M26 30L32 2L38 30v30H26z', O(29, 34, 6, 12)) + P('M6 60V22l2-5 2 5h6l2-5 2 5v38z', O(10, 28, 6, 14)) + P('M44 60V22l2-5 2 5h6l2-5 2 5v38z', O(48, 28, 6, 14)) + S('M20 44h6v16h-6z') + S('M38 44h6v16h-6z')),
  stratford: merveille(1, 'Maison de Shakespeare', 'William Shakespeare naît à Stratford en 1564. Il laisse au théâtre Hamlet, Macbeth et Roméo et Juliette.',
    U('M4 34L14 16H50L60 34z') + B(R(44, 8, 6, 10)) + V('M7 36h50v24H7z', R(11, 40, 9, 8), R(24, 40, 7, 8), R(44, 40, 9, 8), R(35, 44, 6, 16), 'M11 52h9v5z', 'M24 57v-5h7z', 'M44 52h9v5z')),
  portsmouth: merveille(1, 'HMS Victory', 'Le navire de l’amiral Nelson, mort à son bord à Trafalgar en 1805. Lancé en 1765, il compte encore dans la Royal Navy.',
    B('M3 42h52l7-4-6 16q-2 6-8 6H14Q6 60 3 42z', R(12, 46, 4, 3), R(21, 46, 4, 3), R(30, 46, 4, 3), R(39, 46, 4, 3)) + N('M15 40V10h2v30z') + N('M31 40V4h2v36z') + N('M46 40V12h2v28z') + V('M9 14h14l2 11H7z') + V('M9 27h14l1 9H8z') + V('M25 8h14l2 13H23z') + V('M25 23h14l1 12H24z') + V('M41 16h12l2 9H39z') + V('M41 27h12l1 8H40z')),
  glenfinnan: merveille(1, 'Viaduc de Glenfinnan', 'Vingt et une arches de béton ouvertes en 1901. Le train à vapeur qui l’emprunte est devenu le Poudlard Express.',
    S('M2 28h60v32H2z', A(5, 34, 8, 26), A(16.5, 34, 8, 26), A(28, 34, 8, 26), A(39.5, 34, 8, 26), A(51, 34, 8, 26)) + N('M10 26V14h8v4h10v-5h4v5h4v8z') + U(R(38, 16, 11, 10)) + U(R(51, 16, 11, 10)) + V(C(34, 8, 3)) + V(C(41, 6, 4))),
  durham: merveille(1, 'Cathédrale de Durham', 'Commencée en 1093, elle abrite le tombeau de saint Cuthbert, que ses moines portèrent des années pour fuir les Vikings.',
    P('M24 44V6h3v3h3V6h4v3h3V6h3v38z', O(27, 14, 4, 12), O(33, 14, 4, 12)) + P('M6 44V24l2-4 2 4h4l2-4 2 4v20z', A(10, 29, 4, 9)) + P('M46 44V24l2-4 2 4h4l2-4 2 4v20z', A(50, 29, 4, 9)) + S('M18 34h6v10h-6z') + S('M40 34h6v10h-6z') + G('M2 60Q8 46 20 46h24q12 0 18 14z')),
  penzance: merveille(1, 'St Michael’s Mount', 'Le petit frère du Mont-Saint-Michel : Édouard le Confesseur l’offrit aux moines normands. On y va à pied à marée basse.',
    G('M2 60Q12 54 20 38L24 30h18l5 8q6 16 15 22z') + P(T(28, 8, 10, 22), A(31, 15, 4, 6)) + S(T(20, 20, 8, 10)) + P('M38 30v-9l5-4 5 4v9z')),
  wrexham: merveille(1, 'Pont-canal de Pontcysyllte', 'Ouvert en 1805, il fait passer des bateaux à 39 m au-dessus de la rivière. C’est le plus haut pont-canal du monde.',
    P('M2 24h60v6q-5 0-6 6v24h-6V38q-1-8-7-8t-7 8v22h-6V38q-1-8-7-8t-7 8v22h-6V38q-1-8-8-8z') + U('M14 22l-3-6h32l5 2-3 4z') + V('M18 14V9h16v5z', R(21, 10.5, 3, 2), R(28, 10.5, 3, 2))),
  sherwood: merveille(1, 'Major Oak de Sherwood', 'Ce chêne millénaire aurait caché Robin des Bois. Il n’a plus fait de feuilles au printemps 2026, mais son tronc reste debout.',
    B('M26 60q3-10 1-20h10q-2 10 1 20z') + G('M32 6q9-2 12 5 9-1 11 7 7 4 3 12-3 9-13 7-5 6-13 4-8 2-13-4-10 2-13-7-4-8 3-12 2-8 11-7 3-7 12-5z')),
  glastonbury: merveille(1, 'Tor de Glastonbury', 'La colline serait Avalon. En 1191, les moines du lieu annoncèrent y avoir trouvé la tombe du roi Arthur.',
    G('M2 60Q14 52 20 42Q26 34 32 34T44 42Q50 52 62 60z') + P('M25 34V8h3v3h2V8h4v3h2V8h3v26z', A(29, 25, 6, 9), O(30, 14, 4, 7))),
  belfast: merveille(1, 'Chantiers du Titanic', 'Le Titanic y fut construit puis lancé le 31 mai 1911. Moins d’un an plus tard, il coulait dans l’Atlantique.',
    D('M2 40h58l2-3-5 23H8z', C(14, 48, 1.5), C(22, 48, 1.5), C(30, 48, 1.5), C(38, 48, 1.5), C(46, 48, 1.5)) + V('M10 38v-6h42v6z') + [13, 23, 33, 43].map((x) => F(`M${x} 30l2-16h6l-2 16z`)).join('') + N('M6 38V12h1v26z') + N('M57 36V12h1v24z')),
  tintagel: merveille(1, 'Château de Tintagel', 'Depuis le XIIe siècle, la légende y fait naître le roi Arthur. Un prince y bâtit un château vers 1230 pour s’en réclamer.',
    H('M2 60L6 36H24L27 60z') + H('M38 60L42 30H58L62 60z') + B('M24 37h17v3H24z') + P('M8 36V24l4 3 3-5 4 4v10z', A(11, 29, 4, 7)) + P('M44 30V14h3v3h3v-3h3v3h3v13z', A(48, 21, 4, 9))),
  'la-cite': fort('Tour de Londres', 'Guillaume le Conquérant la bâtit pour tenir Londres. Selon la légende, le royaume tombera si ses corbeaux s’en vont.',
    P(W(14, 22, 5, 38), A(28, 46, 8, 14), R(21, 32, 4, 6), R(30, 32, 4, 6), R(39, 32, 4, 6)) + S('M8 60V18q0-6 4-10 4 4 4 10v42z', R(11, 26, 2, 6)) + S('M48 60V18q0-6 4-10 4 4 4 10v42z', R(51, 26, 2, 6)) + D('M24 20v-6q0-4 3-7 3 3 3 7v6z') + D('M35 20v-6q0-4 3-7 3 3 3 7v6z')),
  edimbourg: fort('Château d’Édimbourg', 'Perché sur un volcan éteint, il a été assiégé plus souvent qu’aucun autre lieu de Grande-Bretagne.',
    H('M2 60L8 42L14 34H52L57 44L62 60z', 'M16 50l4-6 2 9z', 'M40 46l6 4-3 6z') + P(W(13, 24, 6, 12)) + S(T(16, 10, 10, 15), R(20, 16, 2, 4)) + P('M30 24V14l7-5 7 5v10z', R(36, 15, 2, 5))),
  stirling: fort('Château de Stirling', 'Qui tient Stirling tient l’Écosse, disait-on. William Wallace battit les Anglais au pied du rocher en 1297.',
    G('M2 60Q8 46 16 42H50Q58 48 62 60z') + F('M10 42V26h44v16z', R(15, 31, 3, 5), R(46, 31, 3, 5), A(28, 31, 8, 11)) + D('M12 24L18 12H46L52 24z') + P('M22 42V16q0-5 3-8 3 3 3 8v26z') + P('M36 42V16q0-5 3-8 3 3 3 8v26z')),
  hexham: fort('Mur d’Hadrien', 'L’empereur Hadrien le lance en 122 : 117 km d’une mer à l’autre, pour marquer le bord de l’Empire romain.',
    S('M2 60V44h3v3h3v-3h3v3h3v-3h3v3h3v-3h2v16z') + S('M42 60V36h3v3h3v-3h3v3h3v-3h3v3h3v-3h2v24z') + P('M20 60V20h4v4h4v-4h8v4h4v-4h4v40z', A(28, 44, 8, 16), R(25, 30, 4, 6), R(35, 30, 4, 6))),
  caernarfon: fort('Château de Caernarfon', 'Édouard Ier l’élève dès 1283 pour tenir le pays de Galles conquis. Ses tours à pans rappellent les murs de Constantinople.',
    S(W(4, 34, 9, 26), A(28, 46, 8, 14)) + P(T(6, 20, 12, 40), R(9, 32, 6, 2), R(9, 40, 6, 2)) + P(T(24, 24, 16, 14)) + P(T(46, 20, 12, 40), R(49, 32, 6, 2), R(49, 40, 6, 2)) + S(T(26, 8, 5, 18)) + S(T(8, 10, 5, 12)) + S(T(51, 10, 5, 12))),
  windsor: fort('Château de Windsor', 'Fondé par Guillaume le Conquérant, c’est le plus vaste château habité du monde. Des rois y vivent depuis plus de 900 ans.',
    P('M14 42V18h4v4h4v-4h4v4h4v-4h4v4h4v-4h4v4h4v-4h4v24z', O(21, 27, 4, 8), O(30, 27, 4, 8), O(39, 27, 4, 8)) + U('M31 18V3h12l-3 4 3 4H33v7z') + S('M2 60V46h3v3h3v-3h3v3h3v-3h36v3h3v-3h3v3h3v-3h3v14z', A(28, 50, 8, 10))),
  douvres: fort('Château de Douvres', 'On l’appelle la clé de l’Angleterre. En 1940, l’évacuation de Dunkerque fut dirigée depuis ses tunnels.',
    G('M2 60L5 46H58L62 60z', 'M14 50l2 7h-4z', 'M28 50l2 7h-4z', 'M44 50l2 7h-4z') + S(W(5, 36, 8, 8)) + P('M20 34V14h3v3h3v-3h12v3h3v-3h3v20z', R(25, 21, 3, 6), R(36, 21, 3, 6)) + S(T(17, 10, 7, 24)) + S(T(40, 10, 7, 24))),
  pembroke: fort('Château de Pembroke', 'Henri Tudor y naît en 1457. Il débarque au pays de Galles en 1485, prend la couronne et fonde la dynastie des Tudors.',
    P('M22 44V20h20v24z', R(27, 26, 3, 6), R(35, 26, 3, 6)) + S('M22 18Q24 8 32 7Q40 8 42 18z') + S(W(5, 42, 9, 18), A(28, 48, 8, 12)) + P(T(3, 32, 11, 28), R(7, 42, 2, 6)) + P(T(50, 32, 11, 28), R(55, 42, 2, 6))),
  derry: fort('Remparts de Derry', 'Bâtis de 1613 à 1619, ils n’ont jamais été percés, pas même pendant les 105 jours du siège de 1689.',
    S('M2 60L6 34h3v4h5v-4h5v4h5v-4h16v4h5v-4h5v4h5v-4h3L62 60z', A(25, 44, 14, 16)) + H('M10 30l20-7 2 5-20 7z') + B(C(17, 30, 4), C(17, 30, 1.5)) + N('M38 32V12h2v20z') + U('M40 12l13 4-13 5z')),
  dunnottar: fort('Château de Dunnottar', 'Les joyaux de la couronne d’Écosse en sortirent en cachette pendant le siège de 1652, au nez de l’armée de Cromwell.',
    H('M6 60Q9 50 8 40L14 34H50L57 41Q54 50 59 60z', 'M18 42l3 10-5-3z', 'M44 42l2 9-5 4z') + P('M14 34V14h3v3h3v-3h4v3h3v-3h3v20z', R(20, 21, 4, 6)) + S('M34 34V26l7-5 7 5v8z', R(40, 27, 2, 4))),
  'fort-william': vigie('Ben Nevis', 'Le toit du Royaume-Uni, à 1 345 m. Des savants vécurent à son sommet de 1883 à 1904 pour noter la météo heure par heure.',
    Z('M1 60L18 30L24 34L36 8L46 28L50 25L63 60z', 'M36 16l5 10-4-2-3 5-3-3z')),
  whitehaven: vigie('Scafell Pike', 'Le plus haut sommet d’Angleterre, 978 m. Il fut donné à la nation en 1919, en mémoire des morts de la Grande Guerre.',
    H('M1 60L14 42L20 44L31 22H35L46 38L52 36L63 60z') + S('M28 20l1-5h8l1 5z') + S('M30 13l1-5h4l1 5z')),
  greenwich: vigie('Observatoire de Greenwich', 'Le méridien zéro y passe : depuis 1884, toutes les longitudes du monde se comptent à partir d’ici.',
    B('M16 30Q16 10 32 10T48 30z', 'M30 12h4v18h-4z') + P('M12 32h40v28H12z', A(17, 38, 6, 11), A(41, 38, 6, 11), A(28, 42, 8, 18)) + N('M31 3h2v7h-2z') + U(C(32, 4, 2.5)) + S('M4 46h8v14H4z') + S('M52 46h8v14h-8z')),
  bletchley: vigie('Bletchley Park', 'Ici furent percés les codes allemands, dont Enigma. Les trois quarts des équipes étaient des femmes, tenues au secret.',
    H('M6 24h52v36H6z', C(15, 34, 3), C(26, 34, 3), C(37, 34, 3), C(48, 34, 3), C(20, 44, 3), C(31, 44, 3), C(42, 44, 3), R(12, 51, 40, 4)) + D('M10 22V8h44v14z', R(17, 11, 6, 8), R(29, 11, 6, 8), R(41, 11, 6, 8))),
  'loch-ness': vigie('Loch Ness', 'Il contient plus d’eau que tous les lacs d’Angleterre et du pays de Galles réunis. Nessie fait les journaux depuis 1933.',
    G('M14 50V24Q14 10 24 10q9 0 9 7l-9 3q-3 1-3 7v23z', C(25, 15, 1.5)) + G('M26 50q2-14 10-14t9 14z') + G('M47 50q1-9 7-9t6 9z') + E('M2 53q5-3 10 0t10 0 10 0 10 0 10 0 10 0v5q-5 3-10 0t-10 0-10 0-10 0-10 0-10 0z')),
};

/** Le Royaume-Uni découpé selon ses anciens royaumes. Contours : tools/cartes/royaume.py. Les trois collines sont les capitales de Mercie, du Wessex et d'Écosse. */
export const royaume = grande('royaume', 'Royaume-Uni', geo, ['tamworth', 'winchester', 'scone'], undefined, sites);
