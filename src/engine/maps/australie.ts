import geo from './australie.geo.json';
import { grande } from './grande';
import type { SiteDef } from '../types';

/* Dessins des monuments : viewBox 0 0 64 64, posés vers y = 60, contour sombre commun. */
const g = (body: string) => `<g stroke="#2b2118" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${body}</g>`;
const p = (d: string, fill = 'none', w?: number) => `<path d="${d}" fill="${fill}"${w === undefined ? '' : ` stroke-width="${w}"`}/>`;
const c = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const e = (x: number, y: number, rx: number, ry: number, fill: string) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;

const plus = (income: number, name: string, text: string, pic: string): SiteDef => ({ name, kind: 'merveille', income, neutral: income > 1 ? 6 : 4, text, pic: g(pic) });
const fort = (name: string, text: string, pic: string): SiteDef => ({ name, kind: 'forteresse', defense: 0.9, neutral: 4, text, pic: g(pic) });
const vigie = (name: string, text: string, pic: string): SiteDef => ({ name, kind: 'vigie', sight: 3, neutral: 3, text, pic: g(pic) });

/** Lieux d'intérêt, par région. Les faits viennent des musées, parcs et agences du pays, ou de Wikipédia. */
const SITES: Record<string, SiteDef> = {
  uluru: plus(2, 'Uluru', 'Un rocher de grès de 348 m, sacré pour les Anangu, ses propriétaires traditionnels. On ne l’escalade plus depuis le 26 octobre 2019.',
    p('M3 58L8 40Q11 31 20 30L30 27Q44 24 52 32Q58 38 61 58Z', '#c8552b') + p('M16 34L13 54M25 31L24 54M35 30L37 54M46 31L50 54', 'none', 1.6)),
  sydney: plus(2, 'Opéra de Sydney', 'Dessiné par le Danois Jørn Utzon et ouvert en 1973. Ses voiles sont couvertes de plus d’un million de tuiles.',
    p('M4 50Q6 32 22 24Q24 38 20 50Z', '#f6efdf') + p('M16 50Q19 22 38 10Q42 32 36 50Z', '#fffaf0') + p('M34 50Q38 28 54 20Q58 36 52 50Z', '#f6efdf') + p('M2 50H62V59H2Z', '#b98a5e')),
  'recif-du-coeur': plus(2, 'Grande Barrière de corail', 'Le plus grand ensemble de récifs coralliens du monde : environ 2 300 km le long de la côte. L’un de ses récifs a naturellement la forme d’un cœur.',
    p('M32 58L10 36Q2 24 10 15Q21 6 32 19Q43 6 54 15Q62 24 54 36Z', '#2fb6b0') + p('M32 47L19 33Q15 26 19 22Q26 18 32 27Q38 18 45 22Q49 26 45 33Z', '#f2d9a0')),
  'bungle-bungle': plus(1, 'Bungle Bungle', 'Des dômes de grès rayés en forme de ruches. Le grand public ne les a découverts qu’en 1983, grâce à un documentaire.',
    p('M3 59V42Q5 28 14 28Q23 28 25 42V59Z', '#d9793a') + p('M39 59V44Q41 31 50 31Q59 31 61 44V59Z', '#d9793a') + p('M18 59V34Q21 14 32 14Q43 14 46 34V59Z', '#e88f4a') + p('M20 27H44M18 36H46M18 45H46M18 53H46M4 40H17M4 50H17M47 42H60M47 51H60', 'none', 2.4)),
  'baie-shark': plus(1, 'Stromatolithes de Hamelin', 'Des rochers bâtis par des bactéries, comme il y a 3,5 milliards d’années. L’eau, deux fois plus salée que la mer, éloigne ce qui les mangerait.',
    p('M2 46H62V59H2Z', '#3fa7c4') + e(16, 44, 12, 9, '#8a6b4d') + e(48, 45, 12, 8, '#8a6b4d') + e(32, 38, 14, 12, '#a5825e') + p('M22 35Q32 29 42 35M20 41Q32 35 44 41', 'none', 1.6)),
  'les-pinnacles': plus(1, 'Les Pinnacles', 'Des milliers de piliers de calcaire dressés dans un désert de sable jaune. Ils sont faits de coquillages, du temps où la mer couvrait la région.',
    p('M2 52Q32 44 62 52V60H2Z', '#f0c75e') + p('M10 54L12 34Q15 28 18 34L21 54Z', '#dcae5a') + p('M24 55L27 18Q32 8 37 18L40 55Z', '#e6bd6b') + p('M44 54L46 30Q50 23 53 30L55 54Z', '#dcae5a')),
  hyden: plus(1, 'Wave Rock', 'Une vague de granite de 15 m de haut et 110 m de long, prête à déferler depuis des millions d’années.',
    p('M2 59H44Q24 50 25 34Q27 20 50 19L61 22Q56 6 32 8Q4 12 2 40Z', '#c98b4e') + p('M10 50Q9 26 26 15M18 54Q15 32 34 15', 'none', 2)),
  'ile-rottnest': plus(1, 'Quokkas de Rottnest', 'En 1696, le Hollandais Willem de Vlamingh prend les quokkas pour de gros rats et baptise l’île « nid de rats ». Ce sont de petits kangourous.',
    c(18, 17, 7, '#8f6239') + c(46, 17, 7, '#8f6239') + e(32, 47, 17, 13, '#a87443') + e(32, 29, 20, 17, '#b98450') + c(24, 27, 2.6, '#2b2118') + c(40, 27, 2.6, '#2b2118') + e(32, 33, 4, 3, '#2b2118') + p('M24 38Q32 45 40 38')),
  ningaloo: plus(1, 'Récif de Ningaloo', 'Un récif de corail qu’on atteint à la nage depuis la plage. Chaque année, le plus gros poisson du monde y passe : le requin-baleine.',
    p('M4 36Q12 20 34 21Q48 22 54 32L62 22V50L53 40Q44 50 28 49Q10 48 4 36Z', '#4d7fa3') + p('M28 21L36 10L39 22Z', '#4d7fa3') + c(13, 33, 2, '#2b2118') + [[24, 28], [33, 27], [42, 30], [28, 35], [38, 36], [46, 37]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#eef6fa" stroke="none"/>`).join('')),
  kalgoorlie: plus(1, 'Super Pit', 'Une mine d’or à ciel ouvert de 3,5 km de long et plus de 600 m de profondeur, au cœur de la ruée vers l’or de 1893.',
    e(32, 38, 30, 20, '#d08a4c') + e(32, 40, 23, 14, '#b46f38') + e(32, 42, 16, 9, '#8f5429') + e(32, 44, 8, 4, '#ffcf3f')),
  'wolfe-creek': vigie('Cratère de Wolfe Creek', 'Une météorite a creusé ce trou de près de 900 m de large il y a environ 120 000 ans. Du bord, on voit tout le désert.',
    p('M2 58Q10 38 16 36H48Q54 38 62 58Z', '#c8763e') + e(32, 37, 19, 7, '#7d4522') + p('M44 20L58 5M38 17L47 5M49 27L60 17', 'none', 2.4) + c(38, 25, 5.5, '#ffb53a')),
  kakadu: plus(1, 'Kakadu', 'Des peuples aborigènes y vivent depuis des dizaines de milliers d’années et y ont peint des milliers d’abris sous roche. On y croise aussi des crocodiles marins.',
    p('M2 47Q10 36 24 36L60 40Q63 43 60 46L34 48L60 51Q40 59 20 57Q8 56 2 47Z', '#5f8f45') + c(21, 35, 4.5, '#5f8f45') + c(21, 34, 1.6, '#2b2118') + p('M34 48L37 44L40 48L43 44L46 48L49 45L52 48', '#fff', 1.6)),
  'karlu-karlu': plus(1, 'Karlu Karlu', 'D’énormes boules de granite en équilibre, sacrées pour les Warumungu et leurs voisins. En anglais, on les appelle les Billes du diable.',
    p('M2 59Q32 47 62 59Z', '#d9a15c') + c(21, 38, 16, '#c9683a') + c(45, 40, 14, '#b85a30') + p('M12 32Q20 25 30 30M38 34Q46 29 54 35', 'none', 1.6)),
  cloncurry: vigie('Médecins volants', 'Le 17 mai 1928, un petit avion décolle de Cloncurry avec un médecin à bord. C’est le début des Flying Doctors, qui soignent encore tout l’arrière-pays.',
    p('M4 20L62 20L56 27H10Z', '#e6e9ec') + p('M8 34Q12 26 30 26H44L60 30V38L44 44H20Q8 44 8 34Z', '#f7f7f2') + p('M52 30L58 15H62V33Z', '#d23b34') + p('M27 31H31V35H35V39H31V43H27V39H23V35H27Z', '#d23b34', 1) + p('M18 44V51M36 44V51') + c(18, 53, 4, '#4a4a4a') + c(36, 53, 4, '#4a4a4a') + p('M6 24V44', 'none', 3)),
  'coober-pedy': fort('Coober Pedy', 'La capitale de l’opale. Il y fait si chaud qu’environ la moitié des habitants vit sous terre, dans des maisons creusées dans la roche.',
    p('M2 59Q8 24 32 22Q56 24 62 59Z', '#dfa267') + p('M22 59V44Q32 33 42 44V59Z', '#4a2c1a') + p('M46 22V12H52V26', '#9a9a9a') + p('M32 2L39 9L32 18L25 9Z', '#6fd6d0')),
  'wilpena-pound': fort('Wilpena Pound', 'Un cirque de montagnes fermé comme un château fort, appelé Ikara, « lieu de rencontre », par les Adnyamathanha.',
    p('M2 50L9 28L17 33L25 17L33 27L42 15L49 31L56 26L62 50Q48 60 32 60Q14 60 2 50Z', '#a85a3c') + e(32, 47, 20, 8, '#8fae55') + p('M25 17L23 32M42 15L44 31', 'none', 1.6)),
  'mount-gambier': plus(1, 'Lac Bleu', 'Un lac dans le cratère d’un ancien volcan. Chaque novembre, il passe en quelques jours du gris-bleu au turquoise vif, puis redevient terne à la fin de l’été.',
    p('M2 52Q8 30 18 26H46Q56 30 62 52Q48 60 32 60Q14 60 2 52Z', '#6f8a4a') + e(32, 39, 23, 12, '#1f8fe0') + p('M20 37Q25 34 30 37T40 37M26 43Q31 40 36 43T46 43', 'none', 1.6)),
  'lac-eyre': plus(1, 'Lac Eyre (Kati Thanda)', 'Le point le plus bas du pays, environ 15 m sous le niveau de la mer. C’est un désert de sel, qui se change en lac géant les rares années de crue.',
    p('M2 40H62V59H2Z', '#f3eee6') + p('M2 40L14 47L26 40L38 48L50 40L62 47M14 47L10 59M38 48L36 59M26 40V34', 'none', 1.6) + p('M26 30Q24 18 32 14Q36 8 42 12L54 15L43 17Q42 22 46 26Q44 34 34 34Q28 34 26 30Z', '#ffffff') + p('M43 13L54 15L43 17Z', '#f0a03c', 1.4) + p('M34 34V44')),
  daintree: plus(1, 'Forêt de Daintree', 'La plus vieille forêt tropicale du monde, bien plus ancienne que l’Amazonie. Le casoar y sème les graines des grands arbres.',
    p('M29 59L31 32H35L37 59Z', '#7a5230') + [[-62, '#2f7d3b'], [-28, '#3c9a49'], [28, '#3c9a49'], [62, '#2f7d3b'], [0, '#4fb15c']].map(([a, f]) => `<path d="M33 33Q24 18 33 4Q42 18 33 33Z" fill="${f}" transform="rotate(${a} 33 33)"/>`).join('') + p('M4 59Q12 48 22 59ZM44 59Q54 48 62 59Z', '#2f7d3b')),
  winton: plus(1, 'Traces de Lark Quarry', 'Plus de 3 300 empreintes de dinosaures figées dans la roche il y a environ 95 millions d’années. On y a longtemps vu une débandade ; on en débat encore.',
    p('M6 12L56 6L61 52L12 59L3 40Z', '#d2a673') + p('M30 46Q24 40 26 33L16 23Q15 17 21 19L29 28L30 13Q34 8 37 14L37 28L47 21Q52 21 49 26L40 36Q40 44 30 46Z', '#6b4426')),
  kgari: plus(1, 'K’gari', 'La plus grande île de sable du monde, longue de plus de 120 km. Elle a retrouvé en 2023 son nom butchulla, à la place d’île Fraser.',
    p('M2 52Q16 46 32 52T62 52V60H2Z', '#35a6c9') + p('M4 50Q14 30 30 36Q46 26 60 50Q46 54 32 50Q16 46 4 50Z', '#f3dc9c') + p('M34 36Q32 22 28 14', 'none', 3.4) + p('M28 14Q16 8 10 18Q20 14 28 14Q26 2 38 4Q32 8 28 14Q40 10 44 20Q36 16 28 14Z', '#3c9a49')),
  'lac-mungo': plus(1, 'Lac Mungo', 'Sur ce lac asséché, on a retrouvé la Dame et l’Homme de Mungo, enterrés il y a environ 42 000 ans. Ce sont parmi les plus anciens rites funéraires connus.',
    p('M2 59V46L8 32L13 42L19 24L26 40L33 18L40 38L46 27L52 42L57 34L62 46V59Z', '#e5c391') + p('M19 24L16 50M33 18L30 50M46 27L48 50M2 51H62', 'none', 1.6) + c(51, 12, 6, '#ffcf6b')),
  parkes: vigie('Radiotélescope de Parkes', 'En juillet 1969, sa parabole de 64 m a capté les images des premiers pas sur la Lune, regardées par environ 600 millions de personnes.',
    p('M24 59L27 40H37L40 59Z', '#cfc7b8') + p('M6 20Q14 42 32 42T58 20Z', '#f4f4f0') + e(32, 20, 26, 6, '#c3ccd4') + p('M20 20L32 5L44 20M32 5V20', 'none', 1.8) + c(32, 5, 2.6, '#d23b34')),
  'montagnes-bleues': vigie('Les Trois Sœurs', 'Trois pitons de grès au-dessus de la vallée de Jamison. Les forêts d’eucalyptus donnent à ces montagnes leur brume bleue.',
    p('M2 40Q20 30 62 38V59H2Z', '#7fa3c9') + p('M9 59L11 24L17 15L23 25L25 59Z', '#cf8a4c') + p('M25 59L27 29L33 20L39 30L41 59Z', '#d9975a') + p('M41 59L43 36L48 28L54 37L56 59Z', '#cf8a4c') + p('M2 59Q10 50 18 56T34 55T50 55T62 59Z', '#3f7d4d')),
  'byron-bay': vigie('Phare du cap Byron', 'Allumé en 1901 à la pointe la plus à l’est du continent. En hiver, on y voit passer les baleines à bosse.',
    p('M2 59Q16 48 34 48T62 59Z', '#6aa35a') + p('M23 52L26 22H38L41 52Z', '#fdfdf8') + p('M22 22H42V17H22Z', '#3a6ea5') + p('M27 17V9H37V17Z', '#ffe27a') + p('M25 9Q32 1 39 9Z', '#3a6ea5') + p('M42 12L60 6M42 14L60 20', 'none', 2)),
  'mont-kosciuszko': vigie('Mont Kosciuszko', 'Le plus haut sommet du continent, 2 228 m, nommé d’après un héros de l’indépendance polonaise. On y skie en juillet.',
    p('M2 59L22 28L30 36L42 14L62 59Z', '#7d8ea3') + p('M33 31L42 14L51 34L46 31L42 37L38 30Z', '#ffffff') + p('M16 37L22 28L28 34L23 38L20 35Z', '#ffffff') + p('M42 14V4L51 7L42 10', '#d23b34')),
  canberra: fort('Parlement de Canberra', 'Sydney et Melbourne voulaient toutes deux être capitale. On a donc bâti Canberra entre les deux, avec un parlement à demi enfoui sous une colline.',
    p('M2 59Q12 38 32 37T62 59Z', '#6fa35a') + p('M12 59V48H52V59Z', '#f2ece0') + p('M18 59V48M25 59V48M32 59V48M39 59V48M46 59V48', 'none', 1.8) + p('M20 42L31 17M44 42L33 17M32 20V4', 'none', 2.6) + p('M32 4H46V13H32Z', '#274b9f')),
  melbourne: plus(1, 'Palais royal des expositions', 'Bâti pour l’exposition internationale de 1880. Le premier parlement de l’Australie fédérée s’y est ouvert en 1901.',
    p('M3 59V42H61V59Z', '#eadbb8') + p('M20 59V34H44V59Z', '#f5e9cb') + p('M21 34Q21 16 32 14Q43 16 43 34Z', '#a9b7b0') + p('M30 14V6H34V14Z', '#f5e9cb') + p('M32 6V2') + p('M28 59V49Q32 43 36 49V59Z', '#6b4426') + p('M9 48V54M14 48V54M50 48V54M55 48V54', 'none', 2.4)),
  ballarat: fort('Palissade d’Eureka', 'Le 3 décembre 1854, des chercheurs d’or révoltés contre la taxe des mines tombent derrière ces pieux, sous le drapeau de la Croix du Sud.',
    p('M26 40V3', 'none', 3) + p('M26 4H56V26H26Z', '#23408e') + p('M41 7V23M33 15H49', 'none', 1).replace('/>', ' stroke="#fff" style="stroke:#fff;stroke-width:3"/>') + [4, 15, 26, 37, 48].map((x) => p(`M${x} 59V37L${x + 5.5} 30L${x + 11} 37V59Z`, '#a5713f')).join('') + p('M2 48H62', 'none', 3)),
  glenrowan: fort('Dernier combat de Ned Kelly', 'En juin 1880, le hors-la-loi affronte la police dans une armure de 44 kg forgée avec des socs de charrue. Seules ses jambes n’étaient pas protégées.',
    p('M8 59L12 42Q20 36 32 36T52 42L56 59Z', '#6c737b') + p('M17 40V8Q32 2 47 8V40Q32 46 17 40Z', '#8b939b') + p('M20 17H44V23H20Z', '#1a1512') + p('M32 27V41', 'none', 1.6) + [[21, 30], [43, 30], [21, 36], [43, 36]].map(([x, y]) => c(x, y, 1, '#2b2118')).join('')),
  'douze-apotres': plus(1, 'Les Douze Apôtres', 'Malgré leur nom, ces piliers de calcaire n’ont jamais été douze : ils étaient neuf, il en reste sept. La mer les ronge encore.',
    p('M2 46H62V60H2Z', '#3a9fc2') + p('M2 46V14L12 12L16 22L14 34L18 46Z', '#e0b26d') + p('M23 52L25 26L30 19L37 24L39 52Z', '#e9c183') + p('M46 50L48 33L53 28L58 34L59 50Z', '#e0b26d') + p('M24 36H38M24 44H39M47 41H59', 'none', 1.6) + p('M20 53Q31 48 42 53M44 52Q52 47 61 52', 'none', 2)),
  'port-arthur': fort('Bagne de Port Arthur', 'De 1830 à 1877, ce bagne n’avait qu’une sortie par la terre : un isthme de moins de 30 m de large à son point le plus étroit, barré par une ligne de chiens enchaînés.',
    p('M4 59V28H60V59Z', '#c98b5a') + p('M4 28L32 12L60 28Z', '#a96d41') + [11, 26, 41].map((x) => p(`M${x} 48V39Q${x + 6} 32 ${x + 12} 39V48Z`, '#2f2018') + p(`M${x + 4} 37V48M${x + 8} 37V48`, 'none', 1.4).replace('/>', ' style="stroke:#d9d2c4"/>')).join('') + p('M4 54H60', 'none', 1.6)),
  'cradle-mountain': plus(1, 'Cradle Mountain', 'Un sommet en forme de berceau, au pays du diable de Tasmanie. Ce petit marsupial grognon ne vit plus à l’état sauvage que sur cette île.',
    p('M2 46L12 24L18 30L23 14L30 26Q36 30 41 22L46 12L53 28L62 46Z', '#6f7f8c') + p('M23 14L20 32M46 12L47 32', 'none', 1.6) + p('M2 46H62V59H2Z', '#2d6f96') + p('M8 52H24M34 50H54M28 56H44', 'none', 1.6)),
  'ile-phillip': plus(1, 'Parade des manchots', 'Chaque soir, au coucher du soleil, les plus petits manchots du monde sortent de la mer et remontent la plage en file. Ils mesurent une trentaine de centimètres.',
    p('M2 59Q32 50 62 59Z', '#f0d79a') + e(32, 34, 17, 23, '#3f6aa8') + e(32, 39, 11, 16, '#ffffff') + c(26, 20, 2.4, '#fff') + c(38, 20, 2.4, '#fff') + p('M28 24H36L32 30Z', '#3a3a3a') + p('M15 32L8 46L17 44ZM49 32L56 46L47 44Z', '#3f6aa8') + p('M24 57H30M34 57H40', 'none', 3).replace('/>', ' style="stroke:#e88f4a"/>')),
  tibooburra: fort('Clôture à dingos', 'La plus longue clôture du monde : 5 614 km. Elle passe au Cameron Corner, où trois États se touchent, et protège les moutons des dingos.',
    p('M2 56Q32 48 62 56V60H2Z', '#d98a4c') + p('M4 22H60M4 32H60M4 42H60M4 50H60M14 22L24 50M24 22L14 50M40 22L50 50M50 22L40 50', 'none', 1.5) + [6, 29, 52].map((x) => p(`M${x} 58V14L${x + 3} 11L${x + 6} 14V58Z`, '#8a6340')).join('')),
  bamaga: vigie('Cap York', 'La pointe nord du continent. Par temps clair, on voit les premières îles du détroit de Torres, et la Nouvelle-Guinée n’est qu’à 150 km environ.',
    p('M2 50H62V60H2Z', '#2f9dbf') + p('M4 52Q12 30 26 28L40 36L58 52Q32 58 4 52Z', '#9a7b55') + p('M27 29V8', 'none', 3) + p('M27 8H46L53 13L46 18H27Z', '#f3dc9c') + p('M32 13H45', 'none', 1.8)),
};

/** Australie, carte à monuments (« Simon's map ») : 178 régions autour de vrais lieux, 40 zones. */
export const australie = grande('australie', 'Australie', geo, ['alice-springs', 'bourke', 'townsville'], undefined, SITES);
