/**
 * Les faits marquants d'une partie finie, relevés en même temps que les duels (voir duels.ts).
 * Un fait : [sorte, auteur, adversaire, tour, région, valeur, détail]. Changer un relevé : augmenter DUELS_VERSION.
 */
export type FeatKind =
  /** combat le plus meurtrier ; détail : armées envoyées */ | 'bataille'
  /** plus grosse attaque réussie contre un joueur ; détail : défenseurs */ | 'assaut'
  /** plus grosse perte dans une attaque ratée contre un joueur ; détail : défenseurs */ | 'mur'
  /** plus grosse attaque arrêtée par une région où il ne reste qu'une armée ; détail : défenseurs au départ */ | 'survivant'
  /** plus grosse armée envoyée prendre une région tenue par une armée au plus ; détail : défenseurs */ | 'marteau'
  /** plus grosse armée réunie dans une région */ | 'armee'
  /** régions prises en un tour */ | 'razzia'
  /** armées perdues au combat en un tour */ | 'saignee'
  /** attaqué par le plus d'adversaires dans un même tour */ | 'melee'
  /** attaques ratées de suite contre des joueurs */ | 'serie'
  /** tours de suite à se battre, à deux */ | 'guerre'
  /** tours de suite en voisins sans une attaque, à deux */ | 'paix'
  /** région passée le plus souvent d'un joueur à un autre ; sans auteur */ | 'girouette';
export type Feat = [kind: FeatKind, a: number, b: number, turn: number, region: number, v: number, w: number];
/** À la place d'un joueur : personne, ou des neutres. */ export const NOBODY = -1;
/** À la place d'un joueur : une IA, ou l'IA qui a repris sa place. */ export const ROBOT = -2;

/** Sous cette valeur, un fait n'a rien de marquant. */
const LEAST: Partial<Record<FeatKind, number>> = { razzia: 2, melee: 2, serie: 3, guerre: 3, paix: 4, girouette: 3, marteau: 5, survivant: 3 };

/** Garde le meilleur de chaque sorte, pour chaque auteur et adversaire : on ne sait pas encore qui sera du clan. */
export class Feats {
  private best = new Map<string, Feat>();
  add(...f: Feat) { const key = `${f[0]}:${f[1]}:${f[2]}`, old = this.best.get(key); if (f[5] >= (LEAST[f[0]] ?? 1) && (!old || f[5] > old[5])) this.best.set(key, f); }
  list() { return [...this.best.values()]; }
}
/** Le meilleur de chaque sorte entre membres du clan. `at[place]` : le membre assis là. Un joueur d'ailleurs fait écarter le fait. */
export function featsAmong(list: Feat[], at: (number | undefined)[]): Feat[] {
  const out = new Map<FeatKind, Feat>(), who = (p: number) => (p < 0 ? p : at[p]);
  for (const f of list) { const a = who(f[1]), b = who(f[2]), old = out.get(f[0]); if (a !== undefined && b !== undefined && (!old || f[5] > old[5])) out.set(f[0], [f[0], a, b, f[3], f[4], f[5], f[6]]); }
  return [...out.values()];
}
