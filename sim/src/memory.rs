//! Mémoire de l'IA, copie de src/ai/memory.ts.
use crate::bot::bot_orders;
use crate::calc::*;
use crate::data::*;
use crate::engine::*;
use std::collections::BTreeMap;

pub struct Memory { pub turn: i32, pub owner: Vec<i8>, pub armies: Vec<i32>, pub seen: Vec<i32>, pub plan: Option<Vec<f64>>, pub worlds: Vec<State>, pub orders: Option<Orders>, pub odd: Option<BTreeMap<usize, (i32, i32)>> }
impl Memory {
    pub fn new(c: &Ctx) -> Memory { let n = c.map.n; Memory { turn: 0, owner: vec![NEUTRAL; n], armies: c.map.neutrals.clone(), seen: vec![0; n], plan: None, worlds: vec![], orders: None, odd: None } }
}
fn remember(m: &mut Memory, v: &View) {
    m.turn = v.turn;
    for (t, &o) in v.owner.iter().enumerate() {
        if o == UNKNOWN { continue }
        m.owner[t] = o; m.seen[t] = v.turn;
        if v.armies[t] != HIDDEN { m.armies[t] = v.armies[t] } else if o >= 0 { m.armies[t] = -1 }
    }
}
/// Se méfie des « neutres » qui ont repoussé une attaque censée réussir. `None` : la vue ne change pas.
pub fn wary(c: &Ctx, m: &mut Memory, v: &View) -> Option<View> {
    let cfg = &c.cfg; let f = v.players[v.me].faction;
    if !cfg.factions || cfg.fog != Fog::Normal { return None }
    if m.turn == v.turn - 1 { if let Some(orders) = &m.orders { for o in &orders.moves {
        let (from, to) = (o.from as usize, o.to as usize);
        if m.owner[to] != NEUTRAL || v.owner[to] != NEUTRAL || v.owner[from] != v.me as i8 { continue }
        if fight(o.n as f64, m.armies[to] as f64, attack_rate(cfg, f, NEUTRAL, None, false), c.map.walled(to, wild_defense_rate(cfg, f)), cfg.guard).captured {
            m.odd.get_or_insert_with(BTreeMap::new).insert(to, (m.armies[to].max(o.n) + 2, v.turn + 5));
        }
    } } }
    let odd = m.odd.as_ref()?;
    let mut w = v.clone();
    for (&t, &(n, until)) in odd { if until > v.turn && v.owner[t] == NEUTRAL && v.armies[t] != HIDDEN { w.armies[t] = v.armies[t].max(n) } }
    Some(w)
}
/// Retire le mensonge moyen des effectifs qu'un peuple gonfle. `None` : la vue ne change pas.
pub fn sober(v: &View) -> Option<View> {
    let lie = |o: i8| if o >= 0 && o as usize != v.me { faction(v.players[o as usize].faction).bluff / 2 } else { 0 };
    if v.turn == 1 || v.winner.is_some() || !v.owner.iter().any(|&o| lie(o) != 0) { return None }
    let mut w = v.clone();
    for t in 0..w.armies.len() { if w.armies[t] != HIDDEN { w.armies[t] = (w.armies[t] - lie(v.owner[t])).max(0) } }
    Some(w)
}
fn at(a: &[f64], t: i32, grow: f64) -> f64 { let l = a.len() as i32; if t <= l { a[t as usize - 1] } else { a[a.len() - 1] * (1.0 + (t - l) as f64 * grow) } }

/// Zones déjà complétées, pour les Marchands : on connaît leur nombre et celles qu'on tient, le reste est de l'histoire ancienne.
fn zones_of(c: &Ctx, v: &View) -> Option<Vec<i32>> {
    let n = v.zones?;
    let mut l: Vec<i32> = c.map.regions.iter().enumerate().filter(|(_, x)| x.members.iter().all(|&t| v.owner[t] == v.me as i8)).map(|(r, _)| r as i32).collect();
    while l.len() < n { l.push(-1) }
    Some(l)
}
/// Tire un état complet plausible, compatible avec tout ce que le joueur sait.
fn imagine(c: &Ctx, v: &View, m: &Memory, rand: &mut Rng) -> State {
    let (map, d, me) = (c.map, data(), v.me); let n = map.n; let nf = n as f64; let mei = me as i8;
    let (mut owner, mut armies) = (m.owner.clone(), m.armies.clone());
    let sure = |t: usize| v.owner[t] != UNKNOWN;
    let (mut my_t, mut my_a) = (0.0, 0.0);
    for t in 0..n { if v.owner[t] == mei { my_t += 1.0; if v.armies[t] != HIDDEN { my_a += v.armies[t] as f64 } } }
    let others: Vec<usize> = (0..v.players.len()).filter(|&i| v.players[i].alive && i != me).collect();
    for t in 0..n { if !sure(t) && (owner[t] == mei || (owner[t] >= 0 && !v.players[owner[t] as usize].alive)) { owner[t] = if others.is_empty() { NEUTRAL } else { others[rand.below(others.len())] as i8 }; armies[t] = 1 } }
    // Autres joueurs : ils se sont étendus à partir de ce qu'on connaît d'eux, là où l'on ne voit pas.
    let mut have = [0i32; 8]; for &o in &owner { if o >= 0 { have[o as usize] += 1 } }
    let mut edge: Vec<Vec<usize>> = others.iter().map(|&p| (0..n).filter(|&t| owner[t] == p as i8).collect()).collect();
    let share = at(&d.share, v.turn, 0.04);
    let want: Vec<f64> = others.iter().map(|_| ((0.6 * share * nf + 0.4 * my_t) * (0.7 + 0.6 * rand.next())).max(1.0).min(nf * 0.8)).collect();
    if c.cfg.fog != Fog::Aucun {
        let (mut guard, mut moving) = (0, true);
        while moving && guard < n {
            moving = false;
            for (i, &p) in others.iter().enumerate() {
                if have[p] as f64 >= want[i] { continue }
                for _ in 0..6 {
                    let near = if !edge[i].is_empty() && rand.next() > 0.03 { Some(&map.t[edge[i][rand.below(edge[i].len())]].adj) } else { None };
                    let t = match near { Some(a) => a[rand.below(a.len())], None => rand.below(n) };
                    if sure(t) || owner[t] != NEUTRAL { continue }
                    owner[t] = p as i8; armies[t] = 1; have[p] += 1; edge[i].push(t); moving = true; break;
                }
                if !moving && guard < 30 { moving = true }
            }
            guard += 1;
        }
    }
    // Effectifs inconnus : on répartit ce qui manque au total attendu, surtout sur les fronts.
    for (i, &p) in others.iter().enumerate() {
        let (mut known, mut sum) = (0.0, 0.0); let mut blur: Vec<(usize, f64)> = vec![];
        for &t in &edge[i] { if owner[t] == p as i8 {
            if v.armies[t] != HIDDEN { known += armies[t] as f64; continue }
            let front = map.t[t].adj.iter().any(|&a| owner[a] >= 0 && owner[a] != p as i8); let age = v.turn - m.seen[t];
            if m.seen[t] != 0 && armies[t] >= 0 && age <= 2 && !sure(t) { known += armies[t] as f64; continue }
            let x = (if front { 2.5 } else { 1.0 }) * -log(1.0 - rand.next() * 0.98); blur.push((t, x)); sum += x;
        } }
        let total = (0.6 * at(&d.armies, v.turn, 0.16) + 0.4 * my_a) * (0.7 + 0.6 * rand.next()); let rest = (total - known).max(blur.len() as f64 * 0.8);
        let low = if faction(v.players[p].faction).guard { 1.0 } else { 0.0 };
        for (t, w) in blur { armies[t] = jround((rest * w) / sum).max(low) as i32 }
    }
    for a in &mut armies { if *a < 0 { *a = 1 } }
    let per = c.cfg.pieces_per_card; let duel = faction(v.players[me].faction).duel.is_some_and(|x| x != 0.0);
    let seed = rand.seed();
    let creeps = v.creeps.map(|k| k.iter().filter(|&t| if owner[t] != NEUTRAL { false } else { armies[t] = d.creep_armies; true }).collect());
    let players = v.players.iter().enumerate().map(|(i, p)| {
        let f = faction(p.faction); let reborn = if p.reborn { Some(true) } else { None };
        let gains = if i == me { v.gains } else if f.per_gain != 0.0 { Some(jround(3.0 + rand.next() * 6.0) as i32) } else if f.feast != 0 { Some((rand.next() * (f.feast + 1) as f64) as i32) } else { None };
        let base = Player { alive: p.alive, faction: p.faction, cards: vec![], pieces: 0, gains, mission: None, bare: Some(true), zones: None, been: None, owed: None, veil: None, queen: p.queen, marks: None, debt: None, credit: vec![], potato: p.potato, reborn, chests: None, offer: None, guise: None, out: None };
        if i == me { Player { cards: v.cards.clone(), pieces: v.pieces, mission: v.mission.clone(), bare: Some(!v.disguised), zones: zones_of(c, v), owed: v.owed, debt: v.debt, credit: v.credit.clone(), been: v.been, marks: if duel { v.crown.clone() } else { None }, ..base } }
        else {
            let cards = if p.alive && v.turn > per && rand.next() < 1.0 / per as f64 { vec![Card { id: 90000 + i as i32, kind: Kind::Renfort, fragment: true, turn: v.turn, hill: None }] } else { vec![] };
            Player { alive: p.alive && owner.contains(&(i as i8)), cards, pieces: (rand.next() * per as f64) as i32, ..base }
        }
    }).collect();
    State { turn: v.turn, rng: Rng(seed), owner, armies, players, cycle: (0..v.players.len() as u8).collect(), scouting: vec![], creeps, decoy: None, stuck: v.stuck.clone(), lures: v.lures.clone(), fuses: v.fuses.clone(), crown: if duel { None } else { v.crown.clone() }, winner: None, win_by: None }
}

/// Premier tour : adversaires posés au hasard, loin des régions connues, comme à la distribution.
fn opening(c: &Ctx, v: &View, m: &Memory, rand: &mut Rng) -> State {
    let mut s = imagine(c, v, m, rand); let map = c.map; let n = map.n; let mut taken: Vec<usize> = vec![];
    for t in 0..n { if v.owner[t] == UNKNOWN { s.owner[t] = NEUTRAL; s.armies[t] = map.t[t].neutral } else if v.owner[t] >= 0 { taken.push(t) } }
    let each = v.owner.iter().filter(|&&o| o == v.me as i8).count();
    for _ in 0..each { for p in 0..v.players.len() {
        if p == v.me { continue }
        let (mut pick, mut far) = (None, -1i32);
        for _ in 0..9 {
            let t = rand.below(n);
            if v.owner[t] != UNKNOWN || v.creeps.is_some_and(|k| k.has(t)) || map.t[t].hill || s.owner[t] != NEUTRAL { continue }
            let d = taken.iter().map(|&u| map.d(t)[u] as i32).fold(5, i32::min); if d > far { far = d; pick = Some(t) }
        }
        if let Some(t) = pick { s.owner[t] = p as i8; s.armies[t] = c.cfg.start_armies; taken.push(t) }
    } }
    if let Some(k) = v.creeps { s.creeps = Some(k); for t in k.iter() { if v.owner[t] == UNKNOWN { s.armies[t] = data().creep_armies } } }
    s
}

/// Corrige un monde imaginé avec ce que le joueur voit vraiment. Renvoie l'ampleur de l'erreur.
fn correct(c: &Ctx, s: &mut State, v: &View, rand: &mut Rng) -> f64 {
    let map = c.map; let me = v.me; let mei = me as i8; let mut miss = 0.0;
    for t in 0..map.n {
        let o = v.owner[t];
        if o != UNKNOWN {
            let a = v.armies[t];
            if s.owner[t] != o { if o >= 0 || s.owner[t] >= 0 { miss += 1.0 } s.owner[t] = o; s.armies[t] = if a != HIDDEN { a } else { 1 + rand.below(3) as i32 } }
            else if a != HIDDEN { miss += (a - s.armies[t]).abs().min(3) as f64 * 0.2; s.armies[t] = a }
        } else if s.owner[t] == mei {
            let mut foes: Vec<i8> = map.t[t].adj.iter().map(|&x| v.owner[x]).filter(|&x| x >= 0 && x != mei).collect();
            if foes.is_empty() { foes = (0..v.players.len()).filter(|&i| v.players[i].alive && i != me).map(|i| i as i8).collect() }
            s.owner[t] = if foes.is_empty() { NEUTRAL } else { foes[rand.below(foes.len())] }; s.armies[t] = 1; miss += 0.5;
        } else if s.owner[t] >= 0 && !v.players[s.owner[t] as usize].alive { s.owner[t] = NEUTRAL }
    }
    s.turn = v.turn; s.winner = None; s.scouting.clear();
    if let Some(k) = v.creeps { let had = s.creeps.unwrap_or_default(); s.creeps = Some(k.iter().filter(|&t| v.owner[t] != UNKNOWN || had.has(t)).collect()); for p in &mut s.players { p.chests = None } }
    for i in 0..s.players.len() {
        let p = &mut s.players[i]; let q = &v.players[i];
        p.alive = q.alive; p.faction = q.faction; p.potato = q.potato; p.reborn = if q.reborn { Some(true) } else { None }; p.queen = q.queen; if i != me { p.bare = Some(true) }
        if p.alive && !s.owner.contains(&(i as i8)) {
            let hid: Vec<usize> = (0..map.n).filter(|&t| v.owner[t] == UNKNOWN).collect();
            if !hid.is_empty() { let t = hid[rand.below(hid.len())]; s.owner[t] = i as i8; s.armies[t] = 2 }
        }
    }
    let p = &mut s.players[me]; p.cards = v.cards.clone(); p.pieces = v.pieces; p.gains = v.gains; p.bare = Some(!v.disguised); p.zones = zones_of(c, v); p.owed = v.owed; p.debt = v.debt; p.credit = v.credit.clone(); p.been = v.been;
    let mut l = v.stuck.clone().unwrap_or_default(); l.extend(s.stuck.take().unwrap_or_default().into_iter().filter(|x| s.owner[x.t] != mei)); s.stuck = Some(l); s.lures = v.lures.clone(); s.fuses = v.fuses.clone();
    let duel = faction(v.players[me].faction).duel.is_some_and(|x| x != 0.0);
    s.crown = if duel { None } else { v.crown.clone() }; s.players[me].marks = if duel { v.crown.clone() } else { None };
    miss
}

/// Met à jour les mondes possibles au début d'un tour.
pub fn follow(c: &Ctx, m: &mut Memory, v: &View, g: &Genome, count: usize, rand: &mut Rng) {
    if m.turn == v.turn && !m.worlds.is_empty() { return }
    let next = m.turn == v.turn - 1 && !m.worlds.is_empty();
    remember(m, v);
    if !next { m.worlds = (0..count).map(|_| if v.turn == 1 { opening(c, v, m, rand) } else { imagine(c, v, m, rand) }).collect(); return }
    let worlds = std::mem::take(&mut m.worlds);
    let mut list: Vec<(State, f64)> = worlds.into_iter().map(|w| {
        let orders: Vec<Option<Orders>> = (0..w.players.len()).map(|i| {
            if !w.players[i].alive { None } else if i == v.me { m.orders.as_ref().map(|o| sanitize(c, &w, i, o)) } else { Some(bot_orders(c, &view_for(c, &w, i), g, rand, 0.3, None)) }
        }).collect();
        let refs: Vec<Option<&Orders>> = orders.iter().map(|o| o.as_ref()).collect();
        let mut r = resolve_turn(c, w, &refs); let miss = correct(c, &mut r, v, rand); (r, miss)
    }).collect();
    list.sort_by(|a, b| a.1.total_cmp(&b.1));
    let (cut, l) = (list.len() / 4, list.len());
    for i in 0..cut { list[l - 1 - i] = (list[i].0.clone(), 0.0) }
    m.worlds = list.into_iter().map(|(mut s, _)| { s.rng = Rng(rand.seed()); s }).collect();
}
