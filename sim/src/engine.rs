//! Règles du jeu, copie de src/engine/engine.ts sans les journaux de résolution (`watch: false`).
//! Même ordre des tirages au sort, même ordre des calculs : `npm run parite` le vérifie.
use crate::calc::Rng;
use crate::data::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::Arc;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Card { pub id: i32, pub kind: Kind, pub fragment: bool, pub turn: i32, pub hill: Option<u16> }
#[derive(Clone, Debug)]
pub struct Player {
    pub alive: bool, pub mission: Option<Arc<Vec<usize>>>, pub chests: Option<Set>, pub faction: u8, pub offer: Option<Arc<Vec<u8>>>,
    pub cards: Vec<Card>, pub pieces: i32, pub gains: Option<i32>, pub guise: Option<u8>, pub bare: Option<bool>, pub zones: Option<Vec<i32>>, pub been: Option<Set>, pub owed: Option<i32>, pub veil: Option<i32>, pub queen: Option<i32>, pub marks: Option<Vec<u8>>, pub debt: Option<i32>, pub credit: Vec<Credit>, pub potato: Option<i32>, pub reborn: Option<bool>, pub out: Option<i32>,
}
#[derive(Clone, Debug, PartialEq)]
pub struct Decoy { pub n: i32, pub who: Vec<u8> }
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Stuck { pub t: usize, pub n: i32 }
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Lure { pub p: usize, pub t: usize, pub n: i32, pub until: i32, #[serde(default, skip_serializing_if = "std::ops::Not::not")] pub zero: bool }
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Credit { pub turn: i32, pub n: i32, pub from: Kind }
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Fuse { pub t: usize, pub until: i32 }
/// Renforts qu'une carte ajoute ou coûte le tour où on la joue.
pub fn card_armies(cfg: &Settings, k: Kind) -> i32 { let d = data(); match k { Kind::Renfort => cfg.reinforce_value, Kind::Pacte => d.pact_armies, Kind::Placement => -d.save_cost, Kind::Assurance => -d.cover_cost, _ => 0 } }
#[derive(Clone, Debug)]
pub struct State {
    pub turn: i32, pub rng: Rng, pub owner: Vec<i8>, pub armies: Vec<i32>, pub players: Vec<Player>, pub cycle: Vec<u8>, pub scouting: Vec<u8>,
    pub creeps: Option<Set>, pub decoy: Option<BTreeMap<u16, Decoy>>, pub stuck: Option<Vec<Stuck>>, pub lures: Vec<Lure>, pub fuses: Vec<Fuse>, pub crown: Option<Vec<u8>>, pub winner: Option<u8>, pub win_by: Option<WinBy>,
}
/// Une cible absente ou qui n'est pas un entier vaut `NO`, toujours refusée par `sanitize`.
pub const NO: i32 = i32::MIN;
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Played { pub id: i32, pub target: i32, pub target2: i32 }
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Deploy { pub t: i32, pub n: i32 }
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Move { pub from: i32, pub to: i32, pub n: i32 }
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Orders { pub cards: Vec<Played>, pub deploy: Vec<Deploy>, pub moves: Vec<Move> }
#[derive(Clone, Copy, Debug)]
pub struct Seen { pub alive: bool, pub faction: u8, pub out: Option<i32>, pub hush: bool, pub reborn: bool, pub queen: Option<i32>, pub potato: Option<i32> }
#[derive(Clone, Debug)]
pub struct View {
    pub turn: i32, pub me: usize, pub owner: Vec<i8>, pub armies: Vec<i32>, pub players: Vec<Seen>, pub offer: Option<Arc<Vec<u8>>>,
    pub cards: Vec<Card>, pub pieces: i32, pub income: i32, pub mission: Option<Arc<Vec<usize>>>, pub missions: Option<Vec<Vec<usize>>>,
    pub gains: Option<i32>, pub disguised: bool, pub zones: Option<usize>, pub broken: Option<Vec<usize>>, pub owed: Option<i32>, pub debt: Option<i32>, pub due: Option<i32>, pub lures: Vec<Lure>, pub credit: Vec<Credit>, pub fuses: Vec<Fuse>, pub been: Option<Set>, pub stuck: Option<Vec<Stuck>>, pub crown: Option<Vec<u8>>, pub creeps: Option<Set>, pub winner: Option<u8>, pub win_by: Option<WinBy>,
}

#[inline] pub fn round(v: f64) -> f64 { (v + 0.5 + 1e-9).floor() }
fn closest(d: &[u8], h: &[usize]) -> f64 { h.iter().map(|&u| d[u]).min().map_or(f64::INFINITY, |x| x as f64) }
fn spread(v: &[f64]) -> f64 { v.iter().copied().fold(f64::NEG_INFINITY, f64::max) - v.iter().copied().fold(f64::INFINITY, f64::min) }

pub fn offered(cfg: &Settings) -> Vec<u8> { data().playable.iter().copied().filter(|&f| (!faction(f).disguise || cfg.fog == Fog::Normal) && (!(faction(f).haunt || faction(f).spy) || cfg.fog != Fog::Aucun)).collect() }

pub fn deal(map: &Map, count: usize, s: &mut Rng, hills_matter: bool) -> Vec<Vec<usize>> {
    let (n, dealt) = (map.n, data().dealt);
    let all: Vec<usize> = (0..n).filter(|&t| !map.t[t].hill && map.t[t].site.is_none()).collect();
    let (mut best, mut bs) = (vec![], f64::INFINITY);
    for _ in 0..40 {
        let mut hands: Vec<Vec<usize>> = vec![vec![]; count];
        let mut taken: Vec<(usize, usize)> = vec![];
        for i in 0..dealt { for j in 0..count {
            let p = if i % 2 == 1 { count - 1 - j } else { j };
            let (mut pick, mut ps) = (None, -1i32);
            for _ in 0..7 {
                let t = all[s.below(all.len())];
                if taken.iter().any(|&(u, _)| u == t) || hands[p].iter().any(|&u| map.t[u].region == map.t[t].region) { continue }
                let d = taken.iter().filter(|x| x.1 != p).map(|&(u, _)| map.d(t)[u] as i32).fold(5, i32::min);
                if d > ps { ps = d; pick = Some(t) }
            }
            let t = pick.unwrap_or_else(|| *all.iter().find(|&&t| !taken.iter().any(|&(u, _)| u == t)).unwrap());
            hands[p].push(t); taken.push((t, p));
        } }
        let (mut room, mut hill) = (vec![0.0; count], vec![0.0; count]);
        for t in 0..n {
            let d: Vec<f64> = hands.iter().map(|h| closest(map.d(t), h)).collect();
            let m = d.iter().copied().fold(f64::INFINITY, f64::min);
            let w = d.iter().filter(|&&x| x == m).count() as f64;
            for p in 0..count { if d[p] == m { room[p] += 1.0 / (w * (1.0 + m)) } }
        }
        if hills_matter { for p in 0..count { for &c in &map.hills { hill[p] += 1.0 / (1.0 + closest(map.d(c), &hands[p])) } } }
        let gap = |v: &[f64]| { let a = v.iter().fold(0.0, |x, y| x + y) / count as f64; if a != 0.0 { spread(v) / a } else { 0.0 } };
        let mut near = 0i32;
        for &(t, p) in &taken { for &(u, q) in &taken { let d = map.d(t)[u] as i32; if p < q && d < 3 { near += 3 - d } } }
        let score = gap(&room) + gap(&hill) * 0.6 + near as f64 * 0.4;
        if score < bs { bs = score; best = hands }
    }
    best
}

pub fn create_game(c: &Ctx, count: usize, seed: i32, factions: Option<&[u8]>, slots: Option<&[usize]>) -> State {
    let (cfg, map, d) = (&c.cfg, c.map, data());
    let mut rng = Rng(seed);
    let dealt; let starts = match map.starts.get(&count) { Some(s) => s, None => { dealt = deal(map, count, &mut rng, cfg.mode == Mode::Collines); &dealt } };
    let order: Vec<usize> = match slots { Some(s) => s.to_vec(), None => { let mut a: Vec<usize> = (0..starts.len()).collect(); rng.shuffle(&mut a); a } };
    let (mut owner, mut armies) = (vec![NEUTRAL; map.n], map.neutrals.clone());
    for (p, &slot) in order.iter().enumerate() { for &t in &starts[slot] { owner[t] = p as i8; armies[t] = cfg.start_armies } }
    let mut cycle: Vec<u8> = (0..count as u8).collect(); rng.shuffle(&mut cycle);
    let mut players: Vec<Player> = (0..count).map(|i| Player {
        alive: true, faction: if cfg.factions { factions.and_then(|f| f.get(i).copied()).unwrap_or(d.none) } else { d.none },
        mission: None, chests: None, offer: None, cards: vec![], pieces: 0, gains: None, guise: None, bare: None, zones: None, been: None, owed: None, veil: None, queen: None, marks: None, debt: None, credit: vec![], potato: None, reborn: None, out: None,
    }).collect();
    let mut creeps = None;
    if cfg.creep {
        let set = place_creeps(map, starts, &mut rng);
        for t in set.iter() { armies[t] = d.creep_armies }
        for p in &mut players { p.chests = Some(set) }
        creeps = Some(set);
    }
    if cfg.mode == Mode::Mission {
        let homes: Vec<&[usize]> = order.iter().map(|&s| &starts[s][..]).collect();
        for (p, m) in deal_missions(map, &homes, creeps.as_ref(), &mut rng).into_iter().enumerate() { players[p].mission = Some(Arc::new(m)) }
    }
    if cfg.factions && factions.is_none() { for p in &mut players { let mut l = offered(cfg); rng.shuffle(&mut l); l.truncate(d.offer_size); p.offer = Some(Arc::new(l)) } }
    State { turn: 1, rng, owner, armies, players, cycle, scouting: vec![], creeps, decoy: None, stuck: None, lures: vec![], fuses: vec![], crown: None, winner: None, win_by: None }
}

fn deal_missions(map: &Map, homes: &[&[usize]], creeps: Option<&Set>, s: &mut Rng) -> Vec<Vec<usize>> {
    let starts: Set = homes.iter().flat_map(|h| h.iter().copied()).collect();
    let span = (0..map.n).map(|t| *map.d(t).iter().max().unwrap()).max().unwrap() as f64;
    let pool: Vec<usize> = (0..map.n).filter(|&t| !starts.has(t) && !creeps.is_some_and(|c| c.has(t))).collect();
    let to = |h: &[usize], t: usize| closest(map.d(t), h);
    let effort = |p: usize, m: &[usize]| m.iter().fold(0.0, |a, &t| {
        let d = to(homes[p], t);
        let other = homes.iter().enumerate().filter(|x| x.0 != p).map(|(_, h)| to(h, t)).fold(f64::INFINITY, f64::min);
        a + d + (d - other).max(0.0) * 0.5
    });
    let (mut best, mut bs) = (vec![], f64::INFINITY);
    for _ in 0..60 {
        let mut used = Set::default(); let mut out: Vec<Vec<usize>> = vec![];
        for home in homes {
            let mut m: Vec<usize> = vec![];
            let mut gap = crate::calc::jround(span * 0.35).max(2.0) as i32; let mut miss = 0;
            while m.len() < data().mission_size {
                if miss > 60 && gap > 0 { gap -= 1; miss = 0 }
                let t = pool[s.below(pool.len())];
                if used.has(t) || (gap > 0 && (to(home, t) < 2.0 || m.iter().any(|&u| (map.d(t)[u] as i32) < gap || map.t[u].region == map.t[t].region))) { miss += 1; continue }
                m.push(t); used.add(t); miss += 1;
            }
            m.sort(); out.push(m);
        }
        let e: Vec<f64> = out.iter().enumerate().map(|(p, m)| effort(p, m)).collect();
        let score = spread(&e);
        if score < bs { bs = score; best = out }
    }
    best
}
fn mission_winner(s: &State, order: &[usize]) -> Option<usize> {
    let size = |p: usize| { let (mut land, mut arm) = (0i64, 0i64); for (t, &o) in s.owner.iter().enumerate() { if o == p as i8 { land += 1; arm += s.armies[t] as i64 } } land * 1_000_000 + arm };
    let mut l: Vec<usize> = order.iter().copied().filter(|&p| s.players[p].alive && s.players[p].mission.as_ref().is_some_and(|m| m.iter().all(|&t| s.owner[t] == p as i8))).collect();
    l.sort_by_key(|&p| -size(p));
    l.first().copied()
}
pub fn must_choose(s: &State, p: usize) -> bool { let q = &s.players[p]; s.turn == 1 && s.winner.is_none() && q.alive && q.offer.is_some() && q.faction == data().none }
fn hushed(s: &State) -> bool { s.turn == 1 && s.winner.is_none() && s.players.iter().any(|p| p.offer.is_some()) }

fn place_creeps(map: &Map, starts: &[Vec<usize>], s: &mut Rng) -> Set {
    let n = map.n;
    let want = (starts.len() as f64).max(crate::calc::jround(n as f64 * data().creep_share)) as usize;
    let mut near = vec![0.0; starts.len()]; let mut out: Vec<usize> = vec![];
    let from = |t: usize| -> Vec<f64> { starts.iter().map(|h| closest(map.d(t), h)).collect() };
    let low = |d: &[f64]| d.iter().copied().fold(f64::INFINITY, f64::min);
    let mut pool: Vec<usize> = (0..n).filter(|&t| !map.t[t].hill && map.t[t].site.is_none() && low(&from(t)) >= 2.0).collect();
    s.shuffle(&mut pool);
    while out.len() < want && !pool.is_empty() {
        let (mut best, mut bs) = (0, f64::NEG_INFINITY);
        for &t in pool.iter().take(40) {
            let d = from(t); let m = low(&d);
            let gap = out.iter().map(|&u| map.d(t)[u] as f64).fold(4.0, f64::min);
            let share: Vec<f64> = near.iter().enumerate().map(|(p, &v)| v + if d[p] == m { 1.0 / (m * d.iter().filter(|&&x| x == m).count() as f64) } else { 0.0 }).collect();
            let score = gap - 2.0 * spread(&share);
            if score > bs { bs = score; best = t }
        }
        let d = from(best); let m = low(&d); let k = d.iter().filter(|&&x| x == m).count() as f64;
        for (p, &x) in d.iter().enumerate() { if x == m { near[p] += 1.0 / (m * k) } }
        out.push(best);
        let i = pool.iter().position(|&t| t == best).unwrap(); pool.remove(i);
        let k = pool.len().min(40); pool.rotate_left(k);
    }
    out.into_iter().collect()
}

fn holds(c: &Ctx, s: &State, r: usize, p: usize) -> bool { c.map.regions[r].members.iter().all(|&t| s.owner[t] == p as i8) }
/// Le bonus de la zone `r` est-il cassé pour `p` par un peuple qui la borde ?
fn spoiled(c: &Ctx, s: &State, r: usize, p: usize) -> bool {
    let foul = |q: usize| q != p && faction(s.players[q].faction).mire;
    (0..s.players.len()).any(foul) && c.map.regions[r].members.iter().any(|&t| c.map.t[t].adj.iter().any(|&a| s.owner[a] >= 0 && foul(s.owner[a] as usize)))
}
/// Le plus gros bonus de zone touché par un voisin visible de `p`.
fn richest_neighbour(c: &Ctx, s: &State, p: usize) -> i32 {
    let mut near = [false; 8];
    for (t, &o) in s.owner.iter().enumerate() { if o == p as i8 { for &a in &c.map.t[t].adj { if s.owner[a] >= 0 && s.owner[a] != o { near[s.owner[a] as usize] = true } } } }
    let mut best = 0;
    for (r, x) in c.map.regions.iter().enumerate() {
        let o = s.owner[x.members[0]];
        if x.value > best && o >= 0 && near[o as usize] && !disguised(s, o) && holds(c, s, r, o as usize) && !spoiled(c, s, r, o as usize) { best = x.value }
    }
    best
}
/// Neutres voisins de `p`, joueurs déguisés compris.
fn wild_neighbours(c: &Ctx, s: &State, p: usize) -> i32 {
    let me = p as i8; (0..c.map.n).filter(|&t| { let o = s.owner[t]; (o == NEUTRAL || (o != me && disguised(s, o))) && c.map.t[t].adj.iter().any(|&a| s.owner[a] == me) }).count() as i32
}
fn gross_income(c: &Ctx, s: &State, p: usize) -> i32 {
    let (owner, q) = (&s.owner, &s.players[p]);
    let f = faction(q.faction); let gains = q.gains.unwrap_or(0); let me = p as i8;
    let mut v = c.cfg.base_income + f.income - q.owed.unwrap_or(0) + (gains as f64 * f.per_gain).floor() as i32 + f.feast.min(gains);
    v += (gains as f64 * f.grudge).floor() as i32 + gains * f.plunder;
    v -= q.potato.unwrap_or(0) * data().potato_cost; for x in &q.credit { if x.turn == s.turn { v += x.n } }
    if f.peace != 0 && gains == 0 { v += f.peace }
    if f.gore != 0 { v += gains.div_euclid(f.gore) }
    if f.grove != 0 { v += wild_neighbours(c, s, p) / f.grove }
    if f.queen != 0 && q.queen.is_some_and(|t| t >= 0 && owner[t as usize] == me) { v += f.queen }
    if f.pilgrim != 0.0 { v += (c.map.regions.iter().filter(|r| r.members.iter().any(|&t| owner[t] == me)).count() as f64 * f.pilgrim + 1e-9).floor() as i32 }
    if let Some(x) = &f.small { if (owner.iter().filter(|&&o| o == me).count() as i32) < x.under { v += x.income } }
    if !f.no_zones { for (r, x) in c.map.regions.iter().enumerate() { if holds(c, s, r, p) && !spoiled(c, s, r, p) { v += x.value } } }
    if f.leech != 0.0 { v += round(richest_neighbour(c, s, p) as f64 * f.leech) as i32 }
    if c.cfg.mode == Mode::Collines { for &t in &c.map.hills { if owner[t] == me { v += c.cfg.hill_income } } }
    for (t, x) in &c.map.sites { if owner[*t] == me { v += x.income } }
    v.max(0)
}
pub fn due_of(c: &Ctx, s: &State, p: usize) -> i32 { match s.players[p].debt { Some(d) if d != 0 => data().pact_due.min(d).min(gross_income(c, s, p)), _ => 0 } }
pub fn income_of(c: &Ctx, s: &State, p: usize) -> i32 { gross_income(c, s, p) - due_of(c, s, p) }
#[inline] pub fn guard_of(c: &Ctx, f: u8) -> i32 { (c.cfg.guard || faction(f).guard) as i32 }

pub fn flight_path(map: &Map, owner: &[i8], p: usize, from: usize, to: usize) -> bool {
    let p = p as i8;
    if owner[from] != p || owner[to] != p { return false }
    let mut seen = Set::default(); seen.add(from); let mut q = vec![from];
    while let Some(u) = q.pop() { for &a in &map.t[u].adj { if owner[a] == p && !seen.has(a) { if a == to { return true } seen.add(a); q.push(a) } } }
    false
}

#[inline]
pub fn attack_rate(cfg: &Settings, f: u8, owner: i8, crown: Option<&[u8]>, strong: bool) -> f64 {
    let f = faction(f);
    (if owner == NEUTRAL { f.wild } else if owner >= 0 && crown.is_some_and(|c| c.contains(&(owner as u8))) { f.regicide.or(f.duel) } else { None }).or(if strong { f.champion } else { None }).or(f.dice.map(|d| d[0])).or(f.attack).unwrap_or(cfg.attack)
}
fn leaders(s: &State) -> Vec<u8> {
    let mut n = vec![0; s.players.len()];
    for &o in &s.owner { if o >= 0 { n[o as usize] += 1 } }
    for p in 0..n.len() { if disguised(s, p as i8) { n[p] = 0 } }
    let m = *n.iter().max().unwrap();
    if m > 0 { (0..n.len()).filter(|&p| n[p] == m).map(|p| p as u8).collect() } else { vec![] }
}
fn crown_for(lead: &[u8], p: usize) -> &[u8] { if lead.contains(&(p as u8)) { &[] } else { lead } }
/// Les joueurs qui ont plus d'armées que `p`, sauf ceux qui sont déguisés.
fn bigger(s: &State, p: usize) -> Vec<u8> {
    let mut n = vec![0i32; s.players.len()];
    for (t, &o) in s.owner.iter().enumerate() { if o >= 0 { n[o as usize] += s.armies[t] } }
    (0..n.len()).filter(|&q| n[q] > n[p] && !disguised(s, q as i8)).map(|q| q as u8).collect()
}
#[inline] pub fn wild_defense_rate(cfg: &Settings, f: u8) -> f64 { faction(f).wild_defense.unwrap_or(cfg.defense) }

pub struct Fight { pub lost_a: f64, pub lost_d: f64, pub captured: bool }
#[inline]
pub fn fight(n: f64, d: f64, attack: f64, defense: f64, guard: bool) -> Fight {
    let mut lost_d = d.min(round(n * attack)); let lost_a = n.min(round(d * defense));
    let captured = lost_d == d && lost_a < n;
    if guard && lost_d == d && lost_a == n { lost_d = (d - 1.0).max(0.0) }
    Fight { lost_a, lost_d, captured }
}

/// Combat contre une région de `foe`, avec les pouvoirs de défense qui changent les pertes.
#[inline]
pub fn clash(n: f64, d: f64, attack: f64, defense: f64, guard: bool, foe: Option<&Faction>) -> Fight {
    let Some(f) = foe else { return fight(n, d, attack, defense, guard) };
    let pricked = if n >= f.thicket as f64 { n.min(f.thorn as f64) } else { 0.0 }; let mut r = fight(n - pricked, d, attack, defense, guard); r.lost_a += pricked;
    if f.wall != 0 && n < f.wall as f64 { r.lost_d = 0.0; r.captured = false }
    if f.mend != 0.0 && !r.captured { r.lost_d -= (r.lost_d * f.mend + 1e-9).floor() }
    r
}

#[inline]
pub fn disguised(s: &State, p: i8) -> bool { p >= 0 && { let q = &s.players[p as usize]; faction(q.faction).disguise && q.bare != Some(true) && q.alive && s.winner.is_none() } }
fn sham_of(c: &Ctx, s: &State, t: usize) -> Option<Decoy> {
    let o = s.owner[t]; let d = s.decoy.as_ref().and_then(|d| d.get(&(t as u16)));
    if disguised(s, o) { return Some(Decoy { n: d.map_or(c.map.t[t].neutral, |d| d.n), who: vec![o as u8] }) }
    d.cloned()
}
fn fooled(s: &State, p: usize, who: &[u8]) -> bool { s.winner.is_none() && s.players[p].alive && !who.contains(&(p as u8)) }

pub fn visible_set(c: &Ctx, s: &State, p: usize) -> Set {
    let map = c.map;
    if c.cfg.fog == Fog::Aucun || s.winner.is_some() || !s.players[p].alive { return Set::full(map.n) }
    let mut v = look(map, s, p);
    if let Some(q) = spied(s, p) { v.join(&look(map, s, q)) }
    for q in &s.players { if let Some(t) = q.queen { if t >= 0 { v.add(t as usize) } } }
    v
}
/// Ce qu'un joueur voit par lui-même.
fn look(map: &Map, s: &State, p: usize) -> Set {
    let mut v = Set::default();
    for t in 0..map.n { if s.owner[t] == p as i8 { v.add(t); v.join(&map.t[t].near) } }
    if let Some(b) = &s.players[p].been { v.join(b) }
    for (t, x) in &map.sites { if x.sight != 0 && s.owner[*t] == p as i8 { for (a, &d) in map.d(*t).iter().enumerate() { if d <= x.sight { v.add(a) } } } }
    if s.scouting.contains(&(p as u8)) { let near = v; for t in near.iter() { v.join(&map.t[t].near) } }
    v
}
/// Le joueur dont `p` partage la vue.
fn spied(s: &State, p: usize) -> Option<usize> {
    if !faction(s.players[p].faction).spy { return None }
    let l = leaders(s); if l.len() == 1 && l[0] as usize != p { Some(l[0] as usize) } else { None }
}
fn bluffed(s: &State, t: usize, p: usize) -> i32 {
    let o = s.owner[t]; if o < 0 || o as usize == p || s.winner.is_some() || !s.players[p].alive { return 0 }
    let q = &s.players[o as usize]; let most = faction(q.faction).bluff;
    match q.veil { Some(v) if most != 0 => (Rng(v.wrapping_add(t as i32 * 7919)).next() * (most + 1) as f64).floor() as i32, _ => 0 }
}
fn masked(s: &State, who: i8, p: usize) -> bool { who >= 0 && who != p as i8 && s.winner.is_none() && s.players[p].alive && faction(s.players[who as usize].faction).hidden }
/// Armées imaginaires que `p` croit voir en plus sur `t` : Leurre ou Embuscade, puis mensonge des Illusionnistes.
fn swollen(s: &State, t: usize, p: usize) -> i32 {
    let card = s.lures.iter().find(|l| l.t == t && s.owner[t] == l.p as i8 && fooled(s, p, &[l.p as u8]));
    match card { Some(l) if l.zero => -s.armies[t], l => l.map_or(0, |l| l.n) + bluffed(s, t, p) }
}
fn drop_lure(s: &mut State, t: usize) -> i32 { s.lures.iter().position(|l| l.t == t).map_or(0, |i| s.lures.remove(i).n) }
/// Les territoires vides de `p` qu'un Appel aux armes remplit : ceux du front d'abord.
pub fn called(map: &Map, owner: &[i8], armies: &[i32], p: usize) -> Vec<usize> {
    let list = |edge: bool| (0..map.n).filter(move |&t| owner[t] == p as i8 && armies[t] == 0 && map.t[t].adj.iter().any(|&a| owner[a] != p as i8) == edge);
    list(true).chain(list(false)).take(data().call_max).collect()
}
/// L'Embuscade de `t` se découvre.
fn spring(s: &mut State, t: usize) { s.lures.retain(|l| l.t != t || !l.zero) }
/// Un butin de coffre : une carte en main, sauf la Patate chaude.
fn receive(s: &mut State, p: usize, kind: Kind, hill: Option<u16>) {
    if kind == Kind::Patate { *s.players[p].potato.get_or_insert(0) += 1; return }
    let id = card_id(&s.players[p]); let turn = s.turn + 1; s.players[p].cards.push(Card { id, kind, fragment: false, turn, hill });
}
/// Installe les leurres que `p` vient de jouer sur `t`.
fn set_lure(s: &mut State, played: &mut [Lure], p: usize, t: usize) {
    for l in played { if l.t == t && l.p == p && l.n != 0 { let old = drop_lure(s, t); s.lures.push(Lure { n: l.n + old, ..*l }); l.n = 0 } }
}
/// Tue `n` armées hors combat ; s'il n'y en a pas assez de vraies, les imaginaires tombent.
fn cull(s: &mut State, t: usize, n: i32) {
    let k = n.min(s.armies[t]); s.armies[t] -= k;
    if let Some(l) = s.lures.iter_mut().find(|l| l.t == t && !l.zero) { l.n -= n - k; if l.n <= 0 { drop_lure(s, t); } }
}
fn project(c: &Ctx, s: &State, p: usize, vis: &Set, hush: bool) -> (Vec<i8>, Vec<i32>) {
    let (map, light) = (c.map, c.cfg.fog == Fog::Leger); let hills = c.cfg.mode == Mode::Collines;
    let hid: u32 = if hush { 0 } else { (0..s.players.len()).filter(|&i| masked(s, i as i8, p)).fold(0, |a, i| a | 1 << i) };
    let mut owner = if light { s.owner.clone() } else { vec![UNKNOWN; map.n] }; let mut armies = vec![HIDDEN; map.n];
    if hills { for &t in &map.hills { owner[t] = s.owner[t] } }
    for t in vis.iter() { let o = s.owner[t]; owner[t] = o; if o < 0 || hid >> o & 1 == 0 { armies[t] = s.armies[t] + if hush { 0 } else { swollen(s, t, p) } } }
    if !hush && (s.decoy.is_some() || (0..s.players.len()).any(|i| disguised(s, i as i8))) {
        for t in 0..map.n {
            if owner[t] == UNKNOWN { continue }
            let Some(sham) = sham_of(c, s, t) else { continue };
            if !fooled(s, p, &sham.who) { continue }
            owner[t] = NEUTRAL; if vis.has(t) { armies[t] = sham.n }
        }
    }
    (owner, armies)
}

/// `p` voit-il le territoire `t` ? Même réponse que `visible_set`, pour un seul territoire.
fn sees(c: &Ctx, s: &State, p: usize, t: usize) -> bool {
    if c.cfg.fog == Fog::Aucun || s.winner.is_some() || !s.players[p].alive { return true }
    if s.players.iter().any(|q| q.queen == Some(t as i32)) { return true }
    glimpses(c, s, p, t) || spied(s, p).is_some_and(|q| glimpses(c, s, q, t))
}
fn glimpses(c: &Ctx, s: &State, p: usize, t: usize) -> bool {
    let me = p as i8; let been = s.players[p].been.unwrap_or_default(); let near = |t: usize| been.has(t) || s.owner[t] == me || c.map.sites.iter().any(|(a, x)| x.sight != 0 && s.owner[*a] == me && c.map.d(*a)[t] <= x.sight) || c.map.t[t].adj.iter().any(|&a| s.owner[a] == me);
    near(t) || (s.scouting.contains(&(p as u8)) && c.map.t[t].adj.iter().any(|&a| near(a)))
}
/// Seuls les coffres déjà pris demandent un examen : le joueur a-t-il pu voir la prise ?
fn known_chests(c: &Ctx, s: &State, p: usize) -> Set {
    let left = s.creeps.unwrap_or_default();
    let mut known = s.players[p].chests.unwrap_or(left);
    if known.within(&left) { return known }
    for t in known.minus(&left).iter() {
        let keep = !(c.cfg.fog == Fog::Leger || sees(c, s, p, t)) || (p as i8 != s.owner[t] && disguised(s, s.owner[t]) && fooled(s, p, &[]));
        if !keep { known.del(t) }
    }
    known
}
fn note_chests(c: &Ctx, s: &mut State) {
    let Some(left) = s.creeps else { return };
    for p in 0..s.players.len() { if s.players[p].chests.is_some_and(|x| x.len() > left.len()) { let k = known_chests(c, s, p); s.players[p].chests = Some(k) } }
}
fn card_id(q: &Player) -> i32 { q.cards.iter().fold(0, |a, c| a.max(c.id)) + 1 }

pub fn view_for(c: &Ctx, s: &State, p: usize) -> View {
    let vis = visible_set(c, s, p); let hush = hushed(s); let (owner, armies) = project(c, s, p, &vis, hush);
    let me = &s.players[p]; let none = data().none;
    View {
        turn: s.turn, me: p, owner, armies,
        players: s.players.iter().enumerate().map(|(i, q)| if hush && i != p { Seen { alive: q.alive, faction: none, out: q.out, hush: true, reborn: false, queen: None, potato: None } }
            else { Seen { alive: q.alive, faction: if disguised(s, i as i8) && fooled(s, p, &[i as u8]) { q.guise.unwrap_or(none) } else { q.faction }, out: q.out, hush: false, reborn: q.reborn == Some(true), queen: q.queen, potato: q.potato } }).collect(),
        offer: if must_choose(s, p) { me.offer.clone() } else { None },
        cards: me.cards.clone(), pieces: me.pieces, income: if me.alive { income_of(c, s, p) } else { 0 },
        gains: me.gains, disguised: disguised(s, p as i8), zones: me.zones.as_ref().map(|z| z.len()),
        broken: Some((0..c.map.regions.len()).filter(|&r| holds(c, s, r, p) && spoiled(c, s, r, p)).collect::<Vec<_>>()).filter(|b| !b.is_empty()),
        owed: me.owed, debt: me.debt.filter(|&d| d != 0), due: me.debt.filter(|&d| d != 0).map(|_| due_of(c, s, p)), lures: s.lures.iter().copied().filter(|l| l.p == p).collect(), credit: me.credit.clone(), fuses: s.fuses.clone(), been: me.been, stuck: s.stuck.as_ref().map(|l| l.iter().copied().filter(|x| s.owner[x.t] == p as i8).collect::<Vec<_>>()).filter(|l| !l.is_empty()),
        crown: if faction(me.faction).duel.is_some_and(|x| x != 0.0) { Some(bigger(s, p)) } else if faction(me.faction).regicide.is_some_and(|x| x != 0.0) { Some(crown_for(&leaders(s), p).to_vec()) } else { None },
        creeps: Some(known_chests(c, s, p)),
        missions: if me.mission.is_some() && s.winner.is_some() { Some(s.players.iter().map(|q| q.mission.as_ref().map_or(vec![], |m| m.to_vec())).collect()) } else { None },
        mission: me.mission.clone(), winner: s.winner, win_by: s.win_by,
    }
}

pub fn sanitize(c: &Ctx, s: &State, p: usize, o: &Orders) -> Orders {
    let (map, me) = (c.map, &s.players[p]); let n = map.n; let mut out = Orders::default();
    if !me.alive { return out }
    const LIST: usize = 1200;
    let ok = |t: i32| t >= 0 && (t as usize) < n;
    let num = |v: i32| v > 0 && v < 1_000_000;
    let mine = |t: usize| s.owner[t] == p as i8;
    let mut budget = income_of(c, s, p);
    let priced = |x: &Played| me.cards.iter().find(|k| k.id == x.id).is_some_and(|k| card_armies(&c.cfg, k.kind) < 0); let asked = &o.cards[..o.cards.len().min(LIST)];
    for x in asked.iter().filter(|x| !priced(x)).chain(asked.iter().filter(|x| priced(x))) {
        let Some(card) = me.cards.iter().find(|k| k.id == x.id) else { continue };
        if out.cards.iter().any(|k| k.id == card.id) { continue }
        let (a, b) = (x.target, x.target2);
        match card.kind {
            Kind::Bombe if !(ok(a) && !mine(a as usize) && map.t[a as usize].adj.iter().any(|&t| mine(t))) => continue,
            Kind::Rempart | Kind::Leurre | Kind::Embuscade if !(ok(a) && mine(a as usize)) => continue,
            Kind::Echange if !(ok(a) && ok(b) && a != b && mine(a as usize) && mine(b as usize)) => continue,
            Kind::Retard if !ok(a) || s.fuses.iter().any(|f| f.t == a as usize) => continue,
            Kind::Colons if !ok(a) || c.cfg.fog != Fog::Normal || (c.cfg.mode == Mode::Collines && map.t[a as usize].hill) || sees(c, s, p, a as usize) || known_chests(c, s, p).has(a as usize) => continue,
            _ => {}
        }
        if matches!(card.kind, Kind::Retard | Kind::Colons) && out.cards.iter().any(|k| k.target == a && me.cards.iter().any(|x| x.id == k.id && x.kind == card.kind)) { continue }
        let change = card_armies(&c.cfg, card.kind); if budget + change < 0 { continue }
        budget += change;
        out.cards.push(Played { id: card.id, target: if ok(a) { a } else { NO }, target2: if card.kind == Kind::Echange { b } else { NO } });
    }
    for d in o.deploy.iter().take(LIST) {
        if !ok(d.t) || !num(d.n) || !mine(d.t as usize) || d.n > budget { continue }
        budget -= d.n; out.deploy.push(*d);
    }
    let f = faction(me.faction); let mut reach = Set::default();
    for m in o.moves.iter().take(LIST) {
        if !ok(m.from) || !ok(m.to) || !num(m.n) || out.moves.iter().any(|x| x.from == m.from && x.to == m.to) { continue }
        let (a, b) = (m.from as usize, m.to as usize);
        if !map.t[a].near.has(b) && !(f.flying && a != b && flight_path(map, &s.owner, p, a, b)) { continue }
        if !mine(a) && !(f.twice && reach.has(a)) { continue }
        reach.add(b); out.moves.push(*m);
    }
    out
}

/// Fait tomber le déguisement de `p`.
fn unmask(c: &Ctx, s: &mut State, p: usize) {
    if !disguised(s, p as i8) { return }
    let me = p as u8;
    if let Some(d) = &mut s.decoy { let owner = &s.owner; d.retain(|&t, d| !(owner[t as usize] == p as i8 || d.who.iter().all(|&x| x == me))) }
    s.players[p].bare = Some(true);
    note_chests(c, s);
}
/// À appeler avant de changer l'état : `t` perd `hurt` défenseurs apparents, à cause de `p`.
fn keep_up(s: &mut State, p: usize, t: usize, hurt: i32, captured: bool, sham: Option<&Decoy>) {
    let key = t as u16;
    if disguised(s, p as i8) {
        let n = sham.map_or(s.armies[t], |d| d.n);
        let who = if captured { vec![p as u8] } else { let mut w = sham.map_or(vec![], |d| d.who.clone()); w.push(p as u8); w };
        s.decoy.get_or_insert_with(BTreeMap::new).insert(key, Decoy { n, who });
    } else if captured { if let Some(d) = &mut s.decoy { d.remove(&key); } }
    else if let Some(x) = sham { s.decoy.get_or_insert_with(BTreeMap::new).insert(key, Decoy { n: x.n - hurt, who: x.who.clone() }); }
}

/// Résout un tour. L'état donné est consommé : on le clone avant si on en a encore besoin.
pub fn resolve_turn(c: &Ctx, mut s: State, orders_in: &[Option<&Orders>]) -> State {
    let (map, cfg, d) = (c.map, &c.cfg, data()); let count = s.players.len();
    let nothing = Orders::default();
    let orders: Vec<&Orders> = (0..count).map(|p| match orders_in[p] { Some(o) if s.players[p].alive => o, _ => &nothing }).collect();
    let random = cfg.order == Order::Aleatoire;
    let mut order: Vec<usize> = if random { let mut a: Vec<usize> = (0..count).collect(); s.rng.shuffle(&mut a); a } else { s.cycle.iter().map(|&p| p as usize).collect() };
    order.retain(|&p| s.players[p].alive);
    if !random && s.turn % 2 == 0 { order.reverse() }
    let mut captured = [false; 8]; let mut gains = [0i32; 8]; let mut owed = [0i32; 8]; let (mut lost, mut looted, mut kills) = ([0i32; 8], [0u32; 8], [0i32; 8]); let mut caught: Vec<Stuck> = vec![];
    for p in 0..count { if faction(s.players[p].faction).haunt { let mut b = s.players[p].been.unwrap_or_default(); for t in 0..map.n { if s.owner[t] == p as i8 { b.add(t) } } s.players[p].been = Some(b) } } let mut fights: Vec<(usize, usize)> = vec![];
    let (mut left, mut struck, mut rampart) = (Set::default(), Set::default(), Set::default());
    for p in 0..count { if let Some(x) = s.players[p].debt { let rest = x - due_of(c, &s, p); s.players[p].debt = if rest != 0 { Some(rest) } else { None } } }
    let lead = match s.crown.take() { Some(l) => l, None => leaders(&s) };
    let marks: Vec<Vec<u8>> = (0..count).map(|p| { let known = s.players[p].marks.take(); if faction(s.players[p].faction).duel.is_some_and(|x| x != 0.0) { known.unwrap_or_else(|| bigger(&s, p)) } else { crown_for(&lead, p).to_vec() } }).collect();

    // 1. Cartes instantanées
    s.scouting.clear();
    if let Some(k) = s.creeps { for q in &mut s.players { q.chests.get_or_insert(k); } }
    let mut scout_next: Vec<u8> = vec![]; let mut lures: Vec<Lure> = vec![]; let mut times = [1i32; 8]; let mut covers = [0i32; 8]; let mut hunts = 0;
    fn play(s: &mut State, o: &Orders, p: usize, kind: Kind, mut f: impl FnMut(&mut State, &Played)) {
        if s.players[p].cards.is_empty() { return }
        for x in &o.cards {
            let Some(i) = s.players[p].cards.iter().position(|k| k.id == x.id) else { continue };
            if s.players[p].cards[i].kind != kind { continue }
            s.players[p].cards.remove(i); f(s, x);
        }
    }
    for &p in &order {
        play(&mut s, orders[p], p, Kind::Renfort, |_, _| {});
        play(&mut s, orders[p], p, Kind::Eclaireur, |_, _| scout_next.push(p as u8));
        play(&mut s, orders[p], p, Kind::Rempart, |_, x| rampart.add(x.target as usize));
        play(&mut s, orders[p], p, Kind::Appel, |s, _| for t in called(map, &s.owner, &s.armies, p) { s.armies[t] = 1 });
        play(&mut s, orders[p], p, Kind::Embuscade, |s, x| { let t = x.target as usize; drop_lure(s, t); s.lures.push(Lure { p, t, n: 0, until: s.turn + 999, zero: true }) });
        play(&mut s, orders[p], p, Kind::Retard, |s, x| { let t = x.target as usize; if !s.fuses.iter().any(|f| f.t == t) { s.fuses.push(Fuse { t, until: s.turn + d.fuse_turns }) } });
        play(&mut s, orders[p], p, Kind::Placement, |s, _| { let turn = s.turn + d.save_turns; s.players[p].credit.push(Credit { turn, n: d.save_back, from: Kind::Placement }) });
        play(&mut s, orders[p], p, Kind::Assurance, |_, _| covers[p] += 1);
        play(&mut s, orders[p], p, Kind::Tresor, |_, _| hunts += 1);
        play(&mut s, orders[p], p, Kind::Colons, |s, x| {
            let t = x.target as usize;
            if s.owner[t] == NEUTRAL {
                s.owner[t] = p as i8; if let Some(d) = &mut s.decoy { d.remove(&(t as u16)); }
                let haunt = faction(s.players[p].faction).haunt; if let Some(b) = &mut s.players[p].been { if haunt { b.add(t) } }
            } else { times[p] = 0 }
            note_chests(c, s);
        });
        play(&mut s, orders[p], p, Kind::Quitte, |s, _| times[p] *= if s.rng.next() < 0.5 { 2 } else { 0 });
        play(&mut s, orders[p], p, Kind::Pacte, |s, _| s.players[p].debt = Some(s.players[p].debt.unwrap_or(0) + d.pact_debt));
        let until = s.turn + d.lure_turns;
        play(&mut s, orders[p], p, Kind::Leurre, |_, x| lures.push(Lure { p, t: x.target as usize, n: d.lure_armies, until, zero: false }));
    }
    // 2. Déploiements. Les leurres arrivent avec les renforts de leur région.
    for &p in &order {
        if times[p] != 0 { for x in &orders[p].deploy { s.armies[x.t as usize] += x.n * times[p]; set_lure(&mut s, &mut lures, p, x.t as usize) } }
        for i in 0..lures.len() { let l = lures[i]; if l.p == p && l.n != 0 { set_lure(&mut s, &mut lures, p, l.t) } }
    }
    // 3. Bombes, 4. échanges
    for &p in &order { play(&mut s, orders[p], p, Kind::Bombe, |s, x| {
        let t = x.target as usize; let n = (s.armies[t] + 1).div_euclid(2); let def = s.owner[t];
        if def >= 0 && !disguised(s, def) { unmask(c, s, p) }
        spring(s, t);
        let sham = sham_of(c, s, t); let hurt = (sham.as_ref().map_or(0, |d| d.n) + 1).div_euclid(2);
        if sham.is_some() || disguised(s, p as i8) { keep_up(s, p, t, hurt, false, sham.as_ref()) }
        s.armies[t] -= n; let real = s.armies[t];
        if let Some(l) = s.lures.iter_mut().find(|l| l.t == t) { l.n = (real + n + l.n).div_euclid(2) - real }
    }) }
    for &p in &order { play(&mut s, orders[p], p, Kind::Echange, |s, x| { let (a, b) = (x.target as usize, x.target2 as usize); s.armies.swap(a, b); for l in &mut s.lures { l.t = if l.t == a { b } else if l.t == b { a } else { l.t } } }) }

    // 5. Mouvements : un ordre par joueur, puis l'ordre des joueurs s'inverse, etc.
    let mut fresh = s.armies.clone(); for x in s.stuck.iter().flatten() { fresh[x.t] = (fresh[x.t] - x.n).max(0) } let mut again = vec![0i32; map.n];
    let mut top = [0i32; 8]; for (t, &o) in s.owner.iter().enumerate() { if o >= 0 { top[o as usize] = top[o as usize].max(s.armies[t]) } }
    let strong: Set = (0..map.n).filter(|&t| s.owner[t] >= 0 && s.armies[t] == top[s.owner[t] as usize]).collect();
    let mut teams: [Vec<usize>; 3] = Default::default();
    for &p in &order { let f = faction(s.players[p].faction); teams[if f.first { 0 } else if f.last { 2 } else { 1 }].push(p) }
    for team in &teams { for i in 0..team.iter().map(|&p| orders[p].moves.len()).max().unwrap_or(0) { for k in 0..team.len() {
        let p = if i % 2 == 1 { team[team.len() - 1 - k] } else { team[k] }; let me = p as i8;
        let Some(m) = orders[p].moves.get(i) else { continue };
        let (from, to) = (m.from as usize, m.to as usize);
        if s.owner[from] != me { continue }
        let mine = s.players[p].faction; let power = faction(mine);
        if power.flying && !map.t[from].near.has(to) && !flight_path(map, &s.owner, p, from, to) { continue }
        let n = m.n.min(fresh[from] + again[from]).min(s.armies[from] - guard_of(c, mine));
        if n <= 0 { continue }
        let use_again = n.min(again[from]); let use_fresh = n - use_again; let def = s.owner[to];
        spring(&mut s, from); if def != me { spring(&mut s, to) }
        left.add(from); again[from] -= use_again; fresh[from] -= use_fresh;
        if def == me { s.armies[from] -= n; s.armies[to] += n; continue }
        let face = if disguised(&s, def) { NEUTRAL } else { def };
        if face >= 0 || (cfg.mode == Mode::Collines && map.t[to].hill) { unmask(c, &mut s, p) }
        if face >= 0 { fights.push((p, def as usize)) }
        let dn = s.armies[to]; let sham = if s.decoy.is_some() || def >= 0 { sham_of(c, &s, to) } else { None };
        let foe = if face >= 0 { Some(faction(s.players[face as usize].faction)) } else { None };
        let steady = if left.has(to) { None } else { foe.and_then(|f| f.steady).filter(|&x| x != 0.0) };
        let mad = if struck.has(to) { foe.and_then(|f| f.berserk).filter(|&x| x != 0.0) } else { None };
        let rate = map.walled(to, if rampart.has(to) { d.rampart_defense } else { mad.or(steady).or_else(|| foe.and_then(|f| f.oath).filter(|&x| x != 0.0 && holds(c, &s, map.t[to].region, face as usize))).unwrap_or_else(|| match foe { Some(f) => f.defense.unwrap_or(cfg.defense), None => wild_defense_rate(cfg, mine) }) });
        let att = match power.dice { Some([lo, hi]) => { let steps = crate::calc::jround((hi - lo) * 10.0) + 1.0; (crate::calc::jround(lo * 10.0) + (s.rng.next() * steps).floor()) / 10.0 } None => attack_rate(cfg, mine, face, Some(&marks[p]), strong.has(from)) };
        let r = clash(n as f64, dn as f64, att, rate, cfg.guard, foe);
        let (lost_a, lost_d) = (r.lost_a as i32, r.lost_d as i32);
        let hurt = sham.as_ref().map_or(0, |x| if r.captured { x.n } else { fight(n as f64, x.n as f64, att, rate, cfg.guard).lost_d as i32 });
        if sham.is_some() || disguised(&s, me) { keep_up(&mut s, p, to, hurt, r.captured, sham.as_ref()) }
        if face >= 0 { kills[p] += lost_d; kills[face as usize] += lost_a }
        if r.captured {
            s.armies[from] -= n; s.owner[to] = me; s.armies[to] = n - lost_a;
            fresh[to] = 0; again[to] = if power.twice && use_again == 0 { n - lost_a } else { 0 };
            rampart.del(to); drop_lure(&mut s, to); captured[p] = true; gains[p] += 1;
            if def >= 0 { lost[def as usize] += 1; let q = &mut s.players[def as usize]; if q.queen == Some(to as i32) { q.queen = Some(-1) } }
            if let Some(b) = &mut s.players[p].been { if power.haunt { b.add(to) } }
            caught.retain(|x| x.t != to); if foe.is_some_and(|f| f.web) { caught.push(Stuck { t: to, n: n - lost_a }) }
            if s.creeps.is_some_and(|k| k.has(to)) {
                s.creeps.as_mut().unwrap().del(to);
                let kind = draw_chest(c, &mut s, p); receive(&mut s, p, kind, Some(to as u16));
            }
            struck.add(from); struck.add(to);
            if face >= 0 { if let Some(k) = s.players[p].potato.take() { *s.players[face as usize].potato.get_or_insert(0) += k } }
            if let Some(f) = foe {
                let next = &map.t[to].adj;
                let hurt: Vec<usize> = if f.blast != 0 { next.iter().copied().filter(|&a| s.owner[a] >= 0 && s.owner[a] != def && !disguised(&s, s.owner[a]) && s.armies[a] + swollen(&s, a, def as usize) > 0).collect() } else { vec![] };
                let mut kin: Vec<usize> = if f.regrow != 0 { next.iter().copied().filter(|&a| s.owner[a] == def).collect() } else { vec![] };
                kin.sort_by_key(|&a| (s.armies[a], a)); kin.truncate(f.heads.unwrap_or(99));
                for a in hurt { cull(&mut s, a, f.blast); let rest = s.armies[a]; fresh[a] = fresh[a].min(rest); again[a] = again[a].min(rest - fresh[a]) }
                for a in kin { s.armies[a] += f.regrow }
                owed[p] += f.curse; if power.plunder != 0 && looted[p] >> def & 1 == 0 { looted[p] |= 1 << def; owed[def as usize] += power.plunder }
            }
            note_chests(c, &mut s);
        } else {
            struck.add(from);
            s.armies[from] -= lost_a; s.armies[to] -= lost_d;
            let rest = s.armies[to];
            fresh[to] = fresh[to].min(rest); again[to] = again[to].min(rest - fresh[to]);
        }
    } } }

    // 6. Fin de tour
    for p in 0..count {
        let q = &mut s.players[p]; let f = faction(q.faction);
        if f.per_gain != 0.0 { q.gains = Some(gains[p]) }
        if f.feast != 0 { q.gains = Some(f.feast.min(fights.iter().filter(|x| x.0 != p && x.1 != p).count() as i32)) }
        if f.grudge != 0.0 { q.gains = Some(lost[p]) }
        if f.peace != 0 { q.gains = Some(fights.iter().filter(|x| x.0 == p).count() as i32) }
        if f.plunder != 0 { q.gains = Some(looted[p].count_ones() as i32) }
        if f.gore != 0 { q.gains = Some(kills[p]) }
    }
    for p in 0..count {
        let f = faction(s.players[p].faction); if !s.players[p].alive || (f.stab == 0 && f.plague == 0) { continue }
        let me = p as i8;
        let prey: Vec<usize> = (0..map.n).filter(|&t| { let o = s.owner[t]; o >= 0 && o != me && s.armies[t] + swollen(&s, t, p) > 0 && !disguised(&s, o) && map.t[t].adj.iter().any(|&a| s.owner[a] == me) }).collect();
        if f.stab != 0 && !prey.is_empty() { let t = prey.iter().copied().reduce(|a, b| if s.armies[b] + swollen(&s, b, p) > s.armies[a] + swollen(&s, a, p) { b } else { a }).unwrap(); cull(&mut s, t, f.stab) }
        if f.plague != 0 { for &t in &prey { if s.armies[t] + swollen(&s, t, p) >= f.plague { cull(&mut s, t, 1) } } }
    }
    let blown: Vec<usize> = s.fuses.iter().filter(|f| f.until <= s.turn).map(|f| f.t).collect();
    for t in blown {
        let o = s.owner[t]; drop_lure(&mut s, t); if let Some(d) = &mut s.decoy { d.remove(&(t as u16)); } caught.retain(|x| x.t != t); s.armies[t] = 0;
        if o >= 0 && s.owner.iter().filter(|&&x| x == o).count() > 1 { s.owner[t] = NEUTRAL; lost[o as usize] += 1 }
    }
    let now = s.turn; s.fuses.retain(|f| f.until > now);
    for _ in 0..hunts {
        let mut free: Vec<usize> = (0..map.n).filter(|&t| s.owner[t] == NEUTRAL && !map.t[t].hill && !s.creeps.is_some_and(|k| k.has(t)) && !s.decoy.as_ref().is_some_and(|k| k.contains_key(&(t as u16))) && !s.fuses.iter().any(|f| f.t == t)).collect();
        s.rng.shuffle(&mut free); free.truncate(d.hunt_chests); if free.is_empty() { continue }
        let ts: Set = free.iter().copied().collect();
        for &t in &free { s.armies[t] = s.armies[t].max(d.creep_armies) }
        for q in &mut s.players { q.chests.get_or_insert_with(Set::default).join(&ts) } s.creeps.get_or_insert_with(Set::default).join(&ts);
    }
    for p in 0..count {
        if covers[p] * lost[p] != 0 { s.players[p].credit.push(Credit { turn: now + 1, n: covers[p] * lost[p] * d.cover_back, from: Kind::Assurance }) }
        s.players[p].credit.retain(|x| x.turn > now);
    }
    for &p in &order {
        let f = faction(s.players[p].faction); if f.scavenge == 0 && f.convert == 0 { continue }
        let me = p as i8;
        let mine = |s: &State, t: usize| map.t[t].adj.iter().filter(|&&a| s.owner[a] == me).count() as i32; let wild = |s: &State, t: usize| s.owner[t] == NEUTRAL || disguised(s, s.owner[t]);
        let some = |rng: &mut Rng, mut l: Vec<usize>, max: usize| { if l.len() > max { rng.shuffle(&mut l); l.truncate(max); l.sort() } l };
        let empty: Vec<usize> = if f.scavenge != 0 { (0..map.n).filter(|&t| s.owner[t] != me && !wild(&s, t) && s.armies[t] == 0 && mine(&s, t) > 0).collect() } else { vec![] };
        let won: Vec<usize> = if f.convert != 0 { (0..map.n).filter(|&t| s.owner[t] != me && wild(&s, t) && !s.creeps.is_some_and(|k| k.has(t)) && mine(&s, t) >= f.convert).collect() } else { vec![] };
        let empty = some(&mut s.rng, empty, f.scavenge); let won = some(&mut s.rng, won, f.flock.unwrap_or(99));
        for list in [empty, won] { if !list.is_empty() {
            for t in list { s.owner[t] = me; if let Some(d) = &mut s.decoy { d.remove(&(t as u16)); } caught.retain(|x| x.t != t) }
            note_chests(c, &mut s);
        } }
    }
    for p in 0..count { if let Some(goal) = faction(s.players[p].faction).tend { for t in 0..map.n { if s.owner[t] == p as i8 { s.armies[t] += (goal - s.armies[t]).signum() } } } }
    for p in 0..count {
        if faction(s.players[p].faction).queen == 0 { continue }
        match s.players[p].queen {
            None => { let best = (0..map.n).filter(|&t| s.owner[t] == p as i8).reduce(|a, b| if s.armies[b] > s.armies[a] { b } else { a }); s.players[p].queen = best.map(|t| t as i32) }
            Some(t) => if t >= 0 && s.owner[t as usize] != p as i8 { s.players[p].queen = Some(-1) }
        }
    }
    for p in 0..count { s.players[p].owed = if owed[p] != 0 { Some(owed[p]) } else { None } }
    for p in 0..count {
        let every = faction(s.players[p].faction).guild;
        if every == 0 || !s.players[p].alive { continue }
        let mut done = s.players[p].zones.take().unwrap_or_default(); let had = done.len();
        let news: Vec<i32> = (0..map.regions.len()).filter(|&r| !done.contains(&(r as i32)) && holds(c, &s, r, p)).map(|r| r as i32).collect();
        done.extend(news); let now = done.len(); s.players[p].zones = Some(done);
        for k in had + 1..=now { if k % every == 0 {
            let kind = draw_chest(c, &mut s, p); receive(&mut s, p, kind, None);
        } }
    }
    for p in 0..count {
        let n = faction(s.players[p].faction).rebirth;
        if n == 0 || s.players[p].reborn == Some(true) || !s.players[p].alive || s.owner.contains(&(p as i8)) { continue }
        let free: Vec<usize> = (0..map.n).filter(|&t| s.owner[t] == NEUTRAL && !map.t[t].hill && !s.creeps.is_some_and(|k| k.has(t))).collect();
        let calm: Vec<usize> = free.iter().copied().filter(|&t| map.t[t].adj.iter().all(|&a| s.owner[a] == NEUTRAL)).collect();
        let top = leaders(&s); let rich: Vec<usize> = (0..map.n).filter(|&t| s.owner[t] >= 0 && top.contains(&(s.owner[t] as u8)) && !map.t[t].hill).collect();
        let pool = if !calm.is_empty() { calm } else if !free.is_empty() { free } else { rich };
        if pool.is_empty() { continue }
        let t = pool[s.rng.below(pool.len())];
        s.players[p].reborn = Some(true); s.owner[t] = p as i8; s.armies[t] = n;
        if let Some(d) = &mut s.decoy { d.remove(&(t as u16)); }
        caught.retain(|x| x.t != t);
    }
    let (turn, owner) = (s.turn, &s.owner); s.lures.retain(|l| l.until > turn && owner[l.t] == l.p as i8);
    s.stuck = if caught.is_empty() { None } else { Some(caught) };
    for p in 0..count { if s.players[p].alive && !s.owner.contains(&(p as i8)) {
        let turn = s.turn; let q = &mut s.players[p]; q.alive = false; q.out = Some(turn); q.cards.clear();
        if let Some(d) = &mut s.decoy { d.retain(|_, d| !d.who.iter().all(|&x| x == p as u8)) }
    } }
    for p in 0..count { if faction(s.players[p].faction).disguise && s.players[p].guise.is_none() {
        let l: Vec<u8> = d.playable.iter().copied().filter(|&f| !faction(f).disguise && faction(f).queen == 0).collect();
        s.players[p].guise = Some(l[s.rng.below(l.len())]);
    } }
    let alive: Vec<usize> = (0..count).filter(|&p| s.players[p].alive).collect();
    let king = map.hills.first().map_or(NEUTRAL, |&h| s.owner[h]);
    let done = if cfg.mode == Mode::Mission { mission_winner(&s, &order) } else { None };
    if cfg.mode == Mode::Collines && king >= 0 && map.hills.iter().all(|&t| s.owner[t] == king) { s.winner = Some(king as u8); s.win_by = Some(WinBy::Collines) }
    else if let Some(p) = done { s.winner = Some(p as u8); s.win_by = Some(WinBy::Mission) }
    else if alive.len() == 1 { s.winner = Some(alive[0] as u8); s.win_by = Some(WinBy::Elimination) }
    if s.winner.is_none() {
        let turn = s.turn + 1;
        for &p in &alive { if captured[p] {
            let q = &mut s.players[p]; q.pieces += 1;
            if q.pieces >= faction(q.faction).shards.unwrap_or(cfg.pieces_per_card) { q.pieces = 0; let id = card_id(q); q.cards.push(Card { id, kind: Kind::Renfort, fragment: true, turn, hill: None }) }
        } }
        s.scouting = scout_next.into_iter().filter(|&p| s.players[p as usize].alive).collect();
        note_chests(c, &mut s);
        for &p in &alive { if faction(s.players[p].faction).bluff != 0 { let v = (s.rng.next() * 2147483648.0).floor() as i32; s.players[p].veil = Some(v) } }
        s.turn += 1;
    }
    s
}

fn draw_chest(c: &Ctx, s: &mut State, p: usize) -> Kind {
    let blind = faction(s.players[p].faction).hidden;
    let odds = |k: Kind| if (k == Kind::Eclaireur && c.cfg.fog == Fog::Aucun) || (k == Kind::Colons && c.cfg.fog != Fog::Normal) || (matches!(k, Kind::Leurre | Kind::Embuscade) && blind) { 0.0 } else { c.cfg.chest.of(k) };
    let types = &data().card_types;
    let mut x = s.rng.next() * types.iter().fold(0.0, |a, &k| a + odds(k));
    if let Some(Some(k)) = c.loot.as_ref().and_then(|l| l.get(p).copied()) { return k }
    for &k in types { x -= odds(k); if x < 0.0 { return k } }
    Kind::Renfort
}
