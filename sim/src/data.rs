//! Données des règles. Rien n'est écrit ici : tools/moteur.ts envoie les cartes, peuples, constantes et poids lus dans le code TypeScript.
//! Tout champ inconnu est refusé : un pouvoir ou un réglage ajouté côté TypeScript arrête Rust au lieu d'être ignoré.
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

pub const NEUTRAL: i8 = -1;
pub const UNKNOWN: i8 = -2;
/// Effectif inconnu (`null` en TypeScript).
pub const HIDDEN: i32 = i32::MIN;

const WORDS: usize = 8;
/// Ensemble de territoires. Se parcourt toujours dans l'ordre croissant, comme les listes triées de TypeScript.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Set(pub [u64; WORDS]);
impl Set {
    pub const MAX: usize = WORDS * 64;
    #[inline] pub fn has(&self, t: usize) -> bool { self.0[t >> 6] >> (t & 63) & 1 != 0 }
    #[inline] pub fn add(&mut self, t: usize) { self.0[t >> 6] |= 1 << (t & 63) }
    #[inline] pub fn del(&mut self, t: usize) { self.0[t >> 6] &= !(1 << (t & 63)) }
    #[inline] pub fn join(&mut self, o: &Set) { for i in 0..WORDS { self.0[i] |= o.0[i] } }
    #[inline] pub fn len(&self) -> usize { self.0.iter().map(|w| w.count_ones() as usize).sum() }
    #[inline] pub fn minus(&self, o: &Set) -> Set { let mut r = *self; for i in 0..WORDS { r.0[i] &= !o.0[i] } r }
    #[inline] pub fn within(&self, o: &Set) -> bool { (0..WORDS).all(|i| self.0[i] & !o.0[i] == 0) }
    #[inline] pub fn meets(&self, o: &Set) -> bool { (0..WORDS).any(|i| self.0[i] & o.0[i] != 0) }
    pub fn full(n: usize) -> Set { let mut s = Set::default(); for t in 0..n { s.add(t) } s }
    #[inline]
    pub fn iter(&self) -> impl Iterator<Item = usize> + '_ {
        self.0.iter().enumerate().flat_map(|(i, &w)| { let mut w = w; std::iter::from_fn(move || if w == 0 { None } else { let b = w.trailing_zeros() as usize; w &= w - 1; Some(i * 64 + b) }) })
    }
}
impl FromIterator<usize> for Set { fn from_iter<I: IntoIterator<Item = usize>>(i: I) -> Set { let mut s = Set::default(); for t in i { s.add(t) } s } }

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind { Renfort, Echange, Bombe, Eclaireur, Rempart, Leurre, Pacte, Quitte, Placement, Assurance, Embuscade, Patate, Retard, Tresor, Colons, Appel }
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Fog { Normal, Leger, Aucun }
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode { Collines, Conquete, Mission }
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum WinBy { Collines, Elimination, Mission }
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Order { Aleatoire, Cyclique }

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Chest { pub renfort: f64, pub echange: f64, pub bombe: f64, pub eclaireur: f64, pub rempart: f64, pub leurre: f64, pub pacte: f64, pub quitte: f64, pub placement: f64, pub assurance: f64, pub embuscade: f64, pub patate: f64, pub retard: f64, pub tresor: f64, pub colons: f64, pub appel: f64 }
impl Chest {
    pub fn of(&self, k: Kind) -> f64 { match k { Kind::Renfort => self.renfort, Kind::Echange => self.echange, Kind::Bombe => self.bombe, Kind::Eclaireur => self.eclaireur, Kind::Rempart => self.rempart, Kind::Leurre => self.leurre, Kind::Pacte => self.pacte, Kind::Quitte => self.quitte, Kind::Placement => self.placement, Kind::Assurance => self.assurance, Kind::Embuscade => self.embuscade, Kind::Patate => self.patate, Kind::Retard => self.retard, Kind::Tresor => self.tresor, Kind::Colons => self.colons, Kind::Appel => self.appel } }
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Settings {
    pub mode: Mode, pub fog: Fog, pub map_id: String,
    pub attack: f64, pub defense: f64, pub base_income: i32, pub start_armies: i32,
    pub guard: bool, pub order: Order, pub pieces_per_card: i32, pub reinforce_value: i32,
    pub chest: Chest, pub factions: bool, pub hill_income: i32, pub creep: bool,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Small { pub under: i32, pub income: i32 }
/// Pouvoirs d'un peuple : mêmes noms que `FactionDef`.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Faction {
    pub id: String,
    #[serde(default)] pub hidden: bool,
    #[serde(default)] pub twice: bool,
    pub attack: Option<f64>, pub defense: Option<f64>,
    #[serde(default)] pub income: i32,
    pub wild: Option<f64>, pub wild_defense: Option<f64>, pub steady: Option<f64>,
    #[serde(default)] pub per_gain: f64,
    #[serde(default)] pub feast: i32,
    pub regicide: Option<f64>,
    pub small: Option<Small>,
    #[serde(default)] pub disguise: bool,
    #[serde(default)] pub rebirth: i32,
    pub berserk: Option<f64>,
    #[serde(default)] pub blast: i32,
    #[serde(default)] pub regrow: i32,
    pub heads: Option<usize>,
    #[serde(default)] pub curse: i32,
    #[serde(default)] pub leech: f64,
    #[serde(default)] pub guild: usize,
    #[serde(default)] pub mire: bool,
    #[serde(default)] pub grudge: f64,
    #[serde(default)] pub peace: i32,
    #[serde(default)] pub plunder: i32,
    #[serde(default)] pub gore: i32,
    pub shards: Option<i32>,
    #[serde(default)] pub grove: i32,
    pub dice: Option<[f64; 2]>,
    #[serde(default)] pub first: bool,
    #[serde(default)] pub mend: f64,
    #[serde(default)] pub web: bool,
    pub oath: Option<f64>,
    #[serde(default)] pub haunt: bool,
    #[serde(default)] pub stab: i32,
    #[serde(default)] pub plague: i32,
    #[serde(default)] pub spy: bool,
    #[serde(default)] pub bluff: i32,
    pub champion: Option<f64>, pub duel: Option<f64>,
    #[serde(default)] pub thorn: i32,
    #[serde(default)] pub thicket: i32,
    #[serde(default)] pub wall: i32,
    #[serde(default)] pub scavenge: usize,
    #[serde(default)] pub queen: i32,
    #[serde(default)] pub convert: i32,
    pub flock: Option<usize>,
    pub tend: Option<i32>,
    #[serde(default)] pub last: bool,
    #[serde(default)] pub pilgrim: f64,
    #[serde(default)] pub no_zones: bool,
    #[serde(default)] pub flying: bool,
    #[serde(default)] pub guard: bool,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct TerritoryIn { region: usize, adj: Vec<usize>, neutral: i32, hill: bool, site: Option<Site> }
/// L'effet d'un monument.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Site { #[serde(default)] pub income: i32, #[serde(default)] pub defense: f64, #[serde(default)] pub sight: u8 }
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct RegionIn { value: i32, members: Vec<usize> }
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct MapIn { id: String, territories: Vec<TerritoryIn>, regions: Vec<RegionIn>, hills: Vec<usize>, #[serde(default)] starts: std::collections::HashMap<String, Vec<Vec<usize>>> }

pub struct Territory { pub region: usize, pub adj: Vec<usize>, pub near: Set, pub neutral: i32, pub hill: bool, pub site: Option<Site> }
pub struct Region { pub value: i32, pub members: Vec<usize>, pub set: Set }
pub struct Map {
    pub id: String, pub n: usize, pub t: Vec<Territory>, pub regions: Vec<Region>, pub hills: Vec<usize>,
    pub starts: std::collections::HashMap<usize, Vec<Vec<usize>>>, dist: Vec<u8>, pub neutrals: Vec<i32>, pub sites: Vec<(usize, Site)>,
}
impl Map {
    /// Distances depuis `t`, en territoires.
    #[inline] pub fn d(&self, t: usize) -> &[u8] { &self.dist[t * self.n..(t + 1) * self.n] }
    /// Défense de `t`, forteresse comprise.
    #[inline] pub fn walled(&self, t: usize, rate: f64) -> f64 { self.t[t].site.map_or(rate, |x| rate.max(x.defense)) }
    fn new(m: MapIn) -> Map {
        let n = m.territories.len();
        assert!(n <= Set::MAX, "carte {} : {} régions, au-delà de Set::MAX", m.id, n);
        let mut dist = vec![99u8; n * n];
        for s in 0..n {
            let r = &mut dist[s * n..(s + 1) * n]; r[s] = 0;
            let mut q = vec![s]; let mut i = 0;
            while i < q.len() { let u = q[i]; for &v in &m.territories[u].adj { if r[v] == 99 { r[v] = r[u] + 1; q.push(v) } } i += 1 }
        }
        Map {
            id: m.id, n, dist, hills: m.hills,
            neutrals: m.territories.iter().map(|t| t.neutral).collect(),
            sites: m.territories.iter().enumerate().filter_map(|(t, x)| Some((t, x.site?))).collect(),
            t: m.territories.into_iter().map(|t| Territory { region: t.region, near: t.adj.iter().copied().collect(), adj: t.adj, neutral: t.neutral, hill: t.hill, site: t.site }).collect(),
            regions: m.regions.into_iter().map(|r| Region { value: r.value, set: r.members.iter().copied().collect(), members: r.members }).collect(),
            starts: m.starts.into_iter().map(|(k, v)| (k.parse().unwrap(), v)).collect(),
        }
    }
}

/// Poids de l'IA, dans l'ordre de `GENES`. La macro refuse tout gène ajouté ou retiré côté TypeScript.
macro_rules! genes { ($($js:literal $id:ident),*) => {
    #[derive(Clone, Copy, Debug)]
    pub struct Genome { $(pub $id: f64),* }
    impl Genome {
        pub const KEYS: &'static [&'static str] = &[$($js),*];
        pub fn from(v: &[f64]) -> Genome { assert_eq!(v.len(), Self::KEYS.len(), "nombre de gènes"); let mut i = v.iter().copied(); Genome { $($id: i.next().unwrap()),* } }
        /// Applique `f` à chaque poids, dans l'ordre.
        pub fn each(&mut self, mut f: impl FnMut(&mut f64)) { $(f(&mut self.$id);)* }
    }
} }
genes!("territory" territory, "neutral" neutral, "enemy" enemy, "region" region, "regionFocus" region_focus, "deny" deny,
    "hill" hill, "hillPull" hill_pull, "hillFinish" hill_finish, "hillBlock" hill_block, "firstCapture" first_capture,
    "cost" cost, "deployCost" deploy_cost, "expect" expect, "margin" margin, "threshold" threshold,
    "guard" guard, "guardHill" guard_hill, "threat" threat, "push" push, "enemyFirst" enemy_first, "defendShare" defend_share, "bomb" bomb, "swap" swap,
    "guess" guess, "guessGrow" guess_grow, "regroup" regroup, "rampart" rampart, "hidden" hidden, "chain" chain, "creep" creep, "haul" haul);

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ByMode<T> { pub conquete: T, pub collines: T, pub mission: T }
impl<T> ByMode<T> { pub fn of(&self, m: Mode) -> &T { match m { Mode::Conquete => &self.conquete, Mode::Collines => &self.collines, Mode::Mission => &self.mission } } }

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct DataIn {
    maps: Vec<MapIn>, factions: Vec<Faction>, playable: Vec<String>, card_types: Vec<Kind>, modes: Vec<Mode>,
    creep_armies: i32, creep_share: f64, dealt: usize, mission_size: usize, offer_size: usize, rampart_defense: f64, lure_armies: i32, lure_turns: i32, pact_armies: i32, pact_debt: i32, pact_due: i32, save_cost: i32, save_back: i32, save_turns: i32, cover_cost: i32, cover_back: i32, potato_cost: i32, fuse_turns: i32, hunt_chests: usize, call_max: usize,
    gene_keys: Vec<String>, genomes: ByMode<Vec<f64>>, gain_worth: f64, site_pull: f64,
    outlook: ByMode<Vec<f64>>, progress: [f64; 2], worlds: usize, share: Vec<f64>, armies: Vec<f64>,
}
pub struct Data {
    pub maps: Vec<Map>, pub factions: Vec<Faction>, pub playable: Vec<u8>, pub card_types: Vec<Kind>, pub none: u8,
    pub creep_armies: i32, pub creep_share: f64, pub dealt: usize, pub mission_size: usize, pub offer_size: usize, pub rampart_defense: f64, pub lure_armies: i32, pub lure_turns: i32, pub pact_armies: i32, pub pact_debt: i32, pub pact_due: i32, pub save_cost: i32, pub save_back: i32, pub save_turns: i32, pub cover_cost: i32, pub cover_back: i32, pub potato_cost: i32, pub fuse_turns: i32, pub hunt_chests: usize, pub call_max: usize,
    pub genomes: ByMode<Genome>, pub gain_worth: f64, pub site_pull: f64,
    pub outlook: ByMode<Vec<f64>>, pub progress: [f64; 2], pub worlds: usize, pub share: Vec<f64>, pub armies: Vec<f64>,
}
static DATA: OnceLock<Data> = OnceLock::new();
#[inline] pub fn data() -> &'static Data { DATA.get().expect("données des règles absentes") }
#[inline] pub fn faction(f: u8) -> &'static Faction { &data().factions[f as usize] }
pub fn faction_id(id: &str) -> Result<u8, String> { data().factions.iter().position(|f| f.id == id).map(|i| i as u8).ok_or_else(|| format!("peuple inconnu : {id}")) }

pub fn load(json: &str) -> Result<(), String> {
    let d: DataIn = serde_json::from_str(json).map_err(|e| format!("données des règles refusées : {e}"))?;
    if d.modes.len() != 3 { return Err(format!("modes différents : {:?}", d.modes)) }
    if d.gene_keys != Genome::KEYS { return Err(format!("gènes de l'IA différents : {:?} contre {:?} dans sim/src/data.rs", d.gene_keys, Genome::KEYS)) }
    let at = |id: &str| d.factions.iter().position(|f| f.id == id).map(|i| i as u8).ok_or_else(|| format!("peuple inconnu : {id}"));
    let playable = d.playable.iter().map(|p| at(p)).collect::<Result<_, _>>()?;
    let none = at("aucun")?;
    let r = Data {
        playable, none, maps: d.maps.into_iter().map(Map::new).collect(), factions: d.factions, card_types: d.card_types,
        creep_armies: d.creep_armies, creep_share: d.creep_share, dealt: d.dealt, mission_size: d.mission_size, offer_size: d.offer_size, rampart_defense: d.rampart_defense, lure_armies: d.lure_armies, lure_turns: d.lure_turns, pact_armies: d.pact_armies, pact_debt: d.pact_debt, pact_due: d.pact_due, save_cost: d.save_cost, save_back: d.save_back, save_turns: d.save_turns, cover_cost: d.cover_cost, cover_back: d.cover_back, potato_cost: d.potato_cost, fuse_turns: d.fuse_turns, hunt_chests: d.hunt_chests, call_max: d.call_max,
        genomes: ByMode { conquete: Genome::from(&d.genomes.conquete), collines: Genome::from(&d.genomes.collines), mission: Genome::from(&d.genomes.mission) }, gain_worth: d.gain_worth, site_pull: d.site_pull,
        outlook: d.outlook, progress: d.progress, worlds: d.worlds, share: d.share, armies: d.armies,
    };
    DATA.set(r).map_err(|_| "données déjà chargées".to_string())
}

/// Réglages d'une partie et carte associée.
#[derive(Clone)]
pub struct Ctx { pub cfg: Settings, pub map: &'static Map, /// Butin imposé par joueur (`chestOverride`), pour les mesures seulement.
    pub loot: Option<Vec<Option<Kind>>> }
impl Ctx {
    pub fn new(cfg: Settings) -> Result<Ctx, String> {
        let map = data().maps.iter().find(|m| m.id == cfg.map_id).ok_or_else(|| format!("carte inconnue : {}", cfg.map_id))?;
        Ok(Ctx { cfg, map, loot: None })
    }
}
