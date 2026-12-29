import { FACTIONS, MAPS } from './engine';
import type { ClanGame, Report } from './clanstats';
import { NOBODY, ROBOT, type FeatKind } from './feats';

/** Les records et les anecdotes d'un clan. Les phrases citent toujours les vrais pseudos : elles servent aussi à l'image partagée. */
export type RecordKind = FeatKind | 'eclair' | 'marathon';
export interface ClanRecord { kind: RecordKind; shame: boolean; title: string; /** le chiffre et ce qu'il compte */ value: number; unit: string; text: string; people: number[]; game: ClanGame; /** 0 : la partie entière */ turn: number }
export interface Anecdote { kind: string; title: string; text: string; people: number[]; /** de 0 à 1 : plus c'est haut, plus l'écart est frappant */ weight: number }

const many = (n: number, one: string, more = one + 's') => `${n} ${n > 1 ? more : one}`;
const GLORY: RecordKind[] = ['bataille', 'assaut', 'survivant', 'razzia', 'armee', 'guerre', 'paix', 'eclair', 'marathon'];
const SHAME: RecordKind[] = ['mur', 'marteau', 'saignee', 'melee', 'serie', 'girouette'];
interface Top { a: number; b: number; turn: number; region: number; v: number; w: number; game: ClanGame }

/** Le record de chaque sorte. À égalité, le premier à l'avoir fait le garde. */
export function recordsOf(games: ClanGame[], names: string[]): ClanRecord[] {
  const best = new Map<RecordKind, Top>(), put = (k: RecordKind, x: Top, less = false) => { const o = best.get(k); if (!o || (less ? x.v < o.v : x.v > o.v)) best.set(k, x); };
  for (const game of [...games].sort((x, y) => x.ended - y.ended)) {
    for (const [k, a, b, turn, region, v, w] of game.feats ?? []) put(k, { a, b, turn, region, v, w, game });
    // Un vainqueur par abandon des autres n'a rien gagné de vite.
    const top = game.seats.filter((s) => s.won), whole = { b: NOBODY, turn: 0, region: -1, v: game.turns, w: 0, game };
    if (top.length === 1 && !game.seats.some((s) => s.quit)) put('eclair', { a: top[0].m, ...whole }, true);
    if (game.turns >= 10) put('marathon', { a: NOBODY, ...whole });
  }
  return [...GLORY, ...SHAME].flatMap((kind) => {
    const x = best.get(kind); if (!x) return [];
    const A = names[x.a], B = x.b === ROBOT ? 'une IA' : x.b === NOBODY ? 'des neutres' : names[x.b], land = MAPS[x.game.map]?.territories[x.region]?.name, at = land ? ` (${land})` : '', { v, w } = x, foes = many(w, 'défenseur');
    const [title, unit, text] = ({
      bataille: ['La plus grande bataille', 'morts', `${A} envoie ${many(w, 'armée')} contre ${B}${at}. Les deux camps s’en souviennent.`],
      assaut: ['Le rouleau compresseur', v > 1 ? 'armées' : 'armée', `${A} prend une région à ${B}${at}, défendue par ${many(w, 'armée')}.`],
      survivant: ['Le dernier debout', 'assaillants', `${B[0].toUpperCase() + B.slice(1)} attaque ${A}${at}. ${foes} au départ, un seul à l’arrivée, et la région tient.`],
      razzia: ['La razzia', 'régions en un tour', `${A} a trouvé toutes les portes ouvertes.`],
      armee: ['La plus grosse armée', v > 1 ? 'armées' : 'armée', `Toutes dans la même région, pour ${A}${at}.`],
      guerre: ['La plus longue guerre', 'tours de suite', `${A} et ${B} se battent sans un seul tour de repos.`],
      paix: ['La plus longue paix', 'tours de suite', `${A} et ${B} partagent une frontière sans une attaque. Louche.`],
      eclair: ['La victoire éclair', v > 1 ? 'tours' : 'tour', `${A} avait visiblement autre chose à faire ensuite.`],
      marathon: ['La partie interminable', 'tours', 'Personne ne voulait aller se coucher.'],
      mur: ['Droit dans le mur', v > 1 ? 'armées perdues' : 'armée perdue', `${A} attaque ${B}${at}, ${foes} en face. La région n’a pas bougé.`],
      marteau: ['Un marteau pour une mouche', 'armées envoyées', `${A} prend une région${at} gardée par ${w ? 'une seule armée' : 'personne'}. On n’est jamais trop prudent.`],
      saignee: ['Le pire tour', v > 1 ? 'armées perdues' : 'armée perdue', `Perdues au combat par ${A}, en un seul tour.`],
      melee: ['Seul contre tous', 'adversaires', `Ils attaquent ${A} pendant le même tour. Rien de personnel, sûrement.`],
      serie: ['Encore raté', 'attaques ratées de suite', `${A} finira bien par passer.`],
      girouette: ['La région girouette', 'changements de main', `${land ?? 'Une région'} ne sait plus à qui obéir.`],
    } satisfies Record<RecordKind, [string, string, string]>)[kind];
    return [{ kind, shame: SHAME.includes(kind), title, value: v, unit, text, people: [x.a, x.b].filter((p) => p >= 0), game: x.game, turn: x.turn }];
  });
}

/** Des faits tirés des totaux, seulement s'il y a assez de parties pour qu'ils veuillent dire quelque chose. Au plus deux par joueur en premier rôle. */
export function anecdotesOf(r: Report, names: string[], max = 8): Anecdote[] {
  const out: Anecdote[] = [], add = (kind: string, weight: number, title: string, text: string, ...people: number[]) => out.push({ kind, weight: Math.min(1, weight), title, text, people });
  const aims = r.relations.flatMap((x) => [{ x, d: x.ab }, { x, d: x.ba }]), count = (k: number, of: number) => `${k} fois sur ${of}`;
  for (const { x, d } of aims) {
    const A = names[d.a], B = names[d.b], others = aims.filter((o) => o.d.a === d.a && o.d.b !== d.b && o.x.filmed > 0), rest = others.reduce((s, o) => s + o.d.sent, 0);
    if (x.filmed >= 3 && others.length > 1 && d.sent >= 50 && d.sent > rest) add('amour', 0.5 + (d.sent / (d.sent + rest) - 0.5) * 1.6, 'Une histoire compliquée', `${A} a envoyé ${many(d.sent, 'armée')} contre ${B}, plus que contre tous les autres membres réunis (${rest}).`, d.a, d.b);
    if (d.outs >= 2) add('bourreau', 0.45 + d.outs * 0.1, 'Bourreau attitré', `${A} a éliminé ${B} ${d.outs} fois. ${B} commence à le prendre personnellement.`, d.a, d.b);
    const top = d.a === x.a ? x.aheadA : x.aheadB; if (x.games >= 5 && top / x.games >= 0.8) add('bete', 0.3 + (top / x.games) * 0.5, 'La bête noire', `${A} finit devant ${B} ${count(top, x.games)}.`, d.a, d.b);
    if (d.solid && d.index! >= 1.5 && d.low > 1) add('cible', 0.4 + d.index! * 0.2, 'Une cible dans le dos', `Quand ${A} peut choisir sa cible, ${B} y passe ${count(d.pick, d.opp)}. Leurs frontières en laissaient prévoir ${Math.round(d.exp)}.`, d.a, d.b);
    if (d.solid && d.index! <= 0.5 && d.high < 1) add('courtois', 0.9 - d.index!, 'Courtoisie suspecte', `${A} pouvait attaquer ${B} ${d.opp} fois et ne l’a ${d.pick ? `fait que ${d.pick} fois` : 'jamais fait'}.`, d.a, d.b);
  }
  for (const x of r.relations) {
    const A = names[x.a], B = names[x.b], hits = x.ab.hits + x.ba.hits;
    if (x.turns >= 12 && x.war / x.turns <= 0.15) add('voisins', 0.75 - x.war / x.turns, 'Voisins modèles', `${A} et ${B} ont partagé une frontière pendant ${x.turns} tours, dont ${x.war || 'aucun'} à se battre.`, x.a, x.b);
    if (r.relations.length > 2 && r.filmed >= 3 && r.hits >= 60 && hits / r.hits >= 0.35) add('feuilleton', hits / r.hits + 0.2, 'Le feuilleton du clan', `${A} et ${B} signent à eux deux ${Math.round((100 * hits) / r.hits)} % des attaques entre membres.`, x.a, x.b);
  }
  const hit = r.scores.map((s) => aims.filter((o) => o.d.b === s.m).reduce((n, o) => n + o.d.hits, 0)), taken = hit.reduce((x, y) => x + y, 0);
  r.scores.forEach((s, i) => {
    const A = names[s.m], mine = aims.filter((o) => o.d.a === s.m).map((o) => o.d), sum = (k: 'hits' | 'won' | 'due' | 'back') => mine.reduce((n, d) => n + d[k], 0), hits = sum('hits'), won = sum('won'), due = sum('due'), back = sum('back'), played = r.scores.filter((x) => x.games).length, love = s.folks[0], folk = s.folks.reduce((n, f) => n + f.games, 0);
    if (due >= 8 && back / due >= 0.7) add('memoire', back / due - 0.1, 'La mémoire longue', `Quand un membre l’attaque, ${A} riposte dès le tour suivant ${count(back, due)}.`, s.m);
    if (due >= 8 && back / due <= 0.3) add('pardon', 0.8 - back / due, 'Le grand pardon', `Quand un membre l’attaque, ${A} ne riposte au tour suivant que ${count(back, due)}.`, s.m);
    if (hits >= 20 && won / hits >= 0.75) add('chirurgien', won / hits - 0.2, 'Précision chirurgicale', `${A} réussit ${Math.round((100 * won) / hits)} % de ses attaques contre les autres membres (${won} sur ${hits}).`, s.m);
    if (hits >= 20 && won / hits <= 0.45) add('optimiste', 1 - won / hits - 0.1, 'L’éternel optimiste', `${A} rate ${Math.round((100 * (hits - won)) / hits)} % de ses attaques contre les autres membres (${hits - won} sur ${hits}).`, s.m);
    if (played > 2 && r.filmed >= 3 && taken >= 60 && hit[i] / taken >= 1.5 / played) add('paratonnerre', 0.2 + (hit[i] / taken) * 1.1, 'Le paratonnerre', `${A} encaisse ${hit[i]} des ${taken} attaques entre membres.`, s.m);
    if (love && folk >= 4 && love.games / folk >= 0.6) add('fidele', 0.1 + (love.games / folk) * 0.6, 'Fidèle au peuple', `${A} a choisi « ${FACTIONS[love.k].name} » ${count(love.games, folk)}.`, s.m);
    if (folk >= 5 && s.folks.length === folk) add('volage', 0.6, 'Jamais deux fois le même', `${many(folk, 'partie')}, ${folk} peuples différents : ${A} cherche encore.`, s.m);
    if (s.games >= 5 && !s.wins) add('patience', 0.55, 'La victoire peut attendre', `${A} a joué ${s.games} parties sans en gagner une seule. Pour l’instant.`, s.m);
  });
  for (const m of r.maps) if (m.best.length === 1 && m.bestWins >= 3 && m.bestWins / m.games >= 0.5) add('maitre', 0.2 + (m.bestWins / m.games) * 0.6, 'Maître des lieux', `${names[m.best[0]]} a gagné ${count(m.bestWins, m.games)} sur la carte « ${MAPS[m.k]?.name ?? m.k} ».`, m.best[0]);
  // De la variété : une seule anecdote de chaque sorte, et pas toujours le même héros.
  const kinds = new Set<string>(), star = new Map<number, number>(), pick: Anecdote[] = [];
  for (const a of out.sort((x, y) => y.weight - x.weight)) { const n = star.get(a.people[0]) ?? 0; if (pick.length === max || kinds.has(a.kind) || n > 1) continue; kinds.add(a.kind); star.set(a.people[0], n + 1); pick.push(a); }
  return pick;
}
