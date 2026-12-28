//! IA qui réfléchit, copie de src/ai/think.ts, et partie complète entre IA (src/ai/play.ts).
use crate::bot::*;
use crate::calc::*;
use crate::data::*;
use crate::engine::*;
use crate::memory::*;
use std::rc::Rc;

/// Sans limite de durée : une simulation doit donner le même résultat sur toutes les machines.
#[derive(Clone, Copy, Debug, serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Budget { pub plans: usize, pub worlds: usize, pub depth: usize, #[serde(default)] pub edits: usize }

fn progress(map: &Map, owner: &[i8], p: usize, mission: &[usize]) -> (f64, f64) {
    let near: Vec<u8> = mission.iter().map(|&g| { let d = map.d(g); owner.iter().zip(d).filter(|x| *x.0 == p as i8).map(|x| *x.1).min().unwrap_or(99).min(99) }).collect();
    (near.iter().fold(0.0, |a, &d| a + 1.0 / (1.0 + d as f64)), (near.iter().filter(|&&d| d == 0).count() + 1 == mission.len()) as i32 as f64)
}
pub fn outlook(c: &Ctx, s: &State, me: usize) -> f64 {
    if let Some(w) = s.winner { return if w as usize == me { 1.0 } else { 0.0 } }
    if !s.players[me].alive { return 0.0 }
    let (d, map, count) = (data(), c.map, s.players.len()); let w = d.outlook.of(c.cfg.mode); let ph = ((s.turn - 1) as f64 / 12.0).max(0.0).min(1.5);
    let (mut terr, mut arm) = ([0i32; 8], [0i64; 8]);
    for (t, &o) in s.owner.iter().enumerate() { if o >= 0 { terr[o as usize] += 1; arm[o as usize] += s.armies[t] as i64 } }
    let n = map.n as f64; let mut z = [f64::NEG_INFINITY; 8];
    for (i, p) in s.players.iter().enumerate() {
        if !p.alive { continue }
        let share = terr[i] as f64 / n;
        let (a, b) = if c.cfg.mode != Mode::Mission {
            let h = if c.cfg.mode == Mode::Collines { map.hills.iter().filter(|&&t| s.owner[t] == i as i8).count() } else { 0 };
            ((h == 1) as i32 as f64, (h == 2) as i32 as f64)
        } else if let (true, Some(m)) = (i == me, &p.mission) { progress(map, &s.owner, i, m) } else { (d.progress[0] + d.progress[1] * log(share * 200.0 + 1.0), 0.0) };
        let f = [log(share * 200.0 + 1.0), log(arm[i] as f64 + 1.0), log(income_of(c, s, i) as f64 + 1.0), a, b, p.cards.len() as f64];
        let mut x = 0.0; for k in 0..6 { x += f[k] * (w[k] + ph * w[k + 6]) }
        z[i] = x;
    }
    let m = z[..count].iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let mut sum = 0.0; let mut mine = 0.0;
    for i in 0..count { let e = exp(z[i] - m); sum += e; if i == me { mine = e } }
    mine / sum
}

type Bias = Option<Rc<Vec<f64>>>;
struct Plan { genome: Genome, bias: Bias, noise: f64 }
fn plans(c: &Ctx, v: &View, g: &Genome, count: usize, rand: &mut Rng, last: Option<&Vec<f64>>) -> Vec<Plan> {
    let (map, mei) = (c.map, v.me as i8); let n = map.n;
    let at = |f: &dyn Fn(usize) -> f64| -> Bias { Some(Rc::new((0..n).map(f).collect())) };
    let mut foes: Vec<i8> = vec![]; for &o in &v.owner { if o >= 0 && o != mei && !foes.contains(&o) { foes.push(o) } }
    let mut out = vec![Plan { genome: *g, bias: None, noise: 0.0 }];
    if let Some(l) = last { out.push(Plan { genome: *g, bias: Some(Rc::new(l.clone())), noise: 0.05 }) }
    out.push(Plan { genome: *g, bias: at(&|t| if v.owner[t] >= 0 { 0.15 } else { 1.0 }), noise: 0.0 });
    out.push(Plan { genome: Genome { guard: g.guard * 2.0, defend_share: g.defend_share * 2.0, threshold: g.threshold * 3.0, ..*g }, bias: None, noise: 0.0 });
    out.push(Plan { genome: Genome { enemy: g.enemy * 2.0, deny: g.deny * 2.0, cost: g.cost * 0.6, push: g.push * 1.3, ..*g }, bias: None, noise: 0.0 });
    for &f in &foes { out.push(Plan { genome: *g, bias: at(&|t| if v.owner[t] == f { 2.5 } else if v.owner[t] >= 0 { 0.3 } else { 1.0 }), noise: 0.0 }) }
    if c.cfg.mode != Mode::Conquete { out.push(Plan { genome: Genome { hill: g.hill * 6.0, hill_pull: g.hill_pull * 6.0, ..*g }, bias: None, noise: 0.0 }) }
    let mine: Vec<usize> = (0..n).filter(|&t| v.owner[t] == mei).collect();
    while out.len() < count {
        let mut r = *g; r.each(|x| *x *= exp((rand.next() + rand.next() + rand.next() - 1.5) * 1.1));
        let k = mine[rand.below(mine.len())]; let reach = 2 + rand.below(4) as u8; let w = 1.0 + rand.next() * 3.0;
        let genome = if rand.next() < 0.5 { r } else { *g };
        let d = map.d(k); let bias = if rand.next() < 0.75 { at(&|t| if d[t] <= reach { w } else { 1.0 }) } else { None };
        out.push(Plan { genome, bias, noise: 0.1 });
    }
    out.truncate(count); out
}

fn graft(a: &Orders, b: &Orders, near: impl Fn(i32) -> bool, budget: i32) -> Orders {
    let mut deploy: Vec<Deploy> = vec![]; let mut left = budget;
    for d in a.deploy.iter().filter(|d| !near(d.t)).chain(b.deploy.iter().filter(|d| near(d.t))) { let n = d.n.min(left); if n > 0 { deploy.push(Deploy { t: d.t, n }); left -= n } }
    if left > 0 {
        let d = deploy.iter().rev().find(|x| near(x.t)).or(deploy.first()).or(a.deploy.first()).or(b.deploy.first()).copied();
        if let Some(d) = d { match deploy.iter_mut().find(|x| x.t == d.t) { Some(e) => e.n += left, None => deploy.push(Deploy { t: d.t, n: left }) } }
    }
    let mut ranked: Vec<(Move, f64)> = vec![];
    for (o, keep) in [(a, false), (b, true)] { for (i, m) in o.moves.iter().enumerate() { if near(m.from) == keep { ranked.push((*m, i as f64 / o.moves.len().max(1) as f64)) } } }
    ranked.sort_by(|x, y| x.1.total_cmp(&y.1));
    Orders { cards: a.cards.clone(), deploy, moves: ranked.into_iter().map(|x| x.0).collect() }
}

struct World { s: State, foes: Vec<Option<Orders>>, seed: i32 }

pub fn think_orders(c: &Ctx, view: &View, b: &Budget, rand: &mut Rng, memory: &mut Memory, base: &Genome) -> Orders {
    let me = view.me; if !view.players[me].alive { return Orders::default() }
    let plain = sober(view); let view = plain.as_ref().unwrap_or(view); let changed = wary(c, memory, view); let v = changed.as_ref().unwrap_or(view);
    let common = data().genomes.of(c.cfg.mode); let map = c.map; let mei = me as i8;
    follow(c, memory, v, common, data().worlds, rand);
    let known = &memory.worlds; let mut turn = rand.below(known.len());
    let mut imagined = |rand: &mut Rng| -> World {
        let mut s = known[turn % known.len()].clone(); turn += 1;
        s.rng = Rng(rand.seed()); let seed = rand.seed();
        let foes = (0..s.players.len()).map(|i| if s.players[i].alive && i != me { let o = bot_orders(c, &view_for(c, &s, i), common, rand, 0.08, None); Some(sanitize(c, &s, i, &o)) } else { None }).collect();
        World { s, foes, seed }
    };
    let play = |w: &World, orders: &Orders, p: &Plan| -> f64 {
        let mut r = Rng(w.seed);
        let refs: Vec<Option<&Orders>> = (0..w.foes.len()).map(|i| if i == me { Some(orders) } else { w.foes[i].as_ref() }).collect();
        let mut x = resolve_turn(c, w.s.clone(), &refs);
        for _ in 1..b.depth {
            if x.winner.is_some() || !x.players[me].alive { break }
            let next: Vec<Option<Orders>> = (0..x.players.len()).map(|i| if !x.players[i].alive { None } else { Some(bot_orders(c, &view_for(c, &x, i), if i == me { &p.genome } else { common }, &mut r, 0.08, if i == me { p.bias.as_ref().map(|b| &b[..]) } else { None })) }).collect();
            let refs: Vec<Option<&Orders>> = next.iter().map(|o| o.as_ref()).collect();
            x = resolve_turn(c, x, &refs);
        }
        outlook(c, &x, me)
    };
    // Effectifs invisibles : on raisonne sur la moyenne des mondes possibles.
    let mut seen = v.clone();
    for t in 0..map.n { if v.armies[t] == HIDDEN && v.owner[t] >= 0 {
        let (mut sum, mut k) = (0i64, 0); for w in known { if w.owner[t] == v.owner[t] { sum += w.armies[t] as i64; k += 1 } }
        if k > 0 { seen.armies[t] = jround(sum as f64 / k as f64) as i32 }
    } }
    struct Try { p: Plan, orders: Orders, sum: f64 }
    let mut list: Vec<Try> = plans(c, v, base, b.plans, rand, memory.plan.as_ref()).into_iter().map(|p| { let orders = bot_orders(c, &seen, &p.genome, rand, p.noise, p.bias.as_ref().map(|b| &b[..])); Try { p, orders, sum: 0.0 } }).collect();
    let mut alive: Vec<usize> = (0..list.len()).collect(); let mut worlds = b.worlds;
    while alive.len() > 1 {
        for _ in 0..worlds { let w = imagined(rand); for &k in &alive { let gain = play(&w, &list[k].orders, &list[k].p); list[k].sum += gain } }
        alive.sort_by(|&x, &y| list[y].sum.total_cmp(&list[x].sum)); alive.truncate(alive.len().div_ceil(2)); worlds *= 2;
    }
    let mut best = alive[0]; for &k in &alive { if list[k].sum > list[best].sum { best = k } }
    let mut orders = list[best].orders.clone();
    if b.edits > 0 {
        let mine: Vec<usize> = (0..map.n).filter(|&t| v.owner[t] == mei).collect();
        let budget = v.income + orders.cards.iter().map(|x| v.cards.iter().find(|k| k.id == x.id).map_or(0, |k| card_armies(&c.cfg, k.kind))).sum::<i32>();
        let tests: Vec<World> = (0..(b.worlds * 3).max(4)).map(|_| imagined(rand)).collect();
        let mut reference: Vec<f64> = tests.iter().map(|w| play(w, &orders, &list[best].p)).collect();
        let mut ranked: Vec<usize> = (0..list.len()).collect(); ranked.sort_by(|&x, &y| list[y].sum.total_cmp(&list[x].sum));
        for e in 0..b.edits {
            let donor = ranked[(pow(rand.next(), 1.5) * ranked.len() as f64) as usize]; if donor == best && e < 4 { continue }
            let k = mine[rand.below(mine.len())]; let reach = 1 + rand.below(4) as u8; let d = map.d(k);
            let child = graft(&orders, &list[donor].orders, |t| d[t as usize] <= reach, budget);
            let mut gain = 0.0; let mut got: Vec<f64> = vec![];
            for k in 0..tests.len() { got.push(play(&tests[k], &child, &list[best].p)); gain += got[k] - reference[k]; if k == 1 && gain < -0.02 { break } }
            if got.len() == tests.len() && gain / tests.len() as f64 > 0.002 { orders = child; reference = got }
        }
    }
    memory.plan = list[best].p.bias.as_ref().map(|b| b.to_vec());
    memory.orders = Some(orders.clone());
    orders
}

pub struct GameSpec { pub c: Ctx, pub genomes: Vec<Genome>, pub seed: i32, pub factions: Option<Vec<u8>>, pub slots: Option<Vec<usize>>, pub cap: i32, pub brains: Vec<Option<Budget>>, pub settled: f64 }
pub struct GameLog { pub state: State, pub hills_at: Vec<Vec<i8>>, pub income5: Vec<i32>, pub orders: usize }
/// Joue une partie. `watch` reçoit chaque tour : les ordres, puis l'état obtenu.
pub fn play_game(g: &GameSpec, mut watch: impl FnMut(&[Option<Orders>], &State)) -> GameLog {
    let c = &g.c; let count = g.genomes.len();
    let mut s = create_game(c, count, g.seed, g.factions.as_deref(), g.slots.as_deref());
    let mut rand = Rng(g.seed ^ 0x5bd1e995);
    choose_missing(&mut s, &mut rand);
    let mut minds: Vec<Memory> = (0..count).map(|_| Memory::new(c)).collect();
    let (mut hills_at, mut income5, mut total) = (vec![], vec![], 0); let mut brains = g.brains.clone();
    while s.winner.is_none() && s.turn <= g.cap {
        if g.settled < 1.0 && !brains.is_empty() && (0..count).any(|p| outlook(c, &s, p) > g.settled) { brains.clear() }
        let orders: Vec<Option<Orders>> = (0..count).map(|p| if !s.players[p].alive { None } else {
            let v = view_for(c, &s, p);
            let o = match brains.get(p) { Some(Some(b)) => think_orders(c, &v, b, &mut rand, &mut minds[p], &g.genomes[p]), _ => bot_orders(c, &v, &g.genomes[p], &mut rand, 0.08, None) };
            Some(sanitize(c, &s, p, &o))
        }).collect();
        for o in orders.iter().flatten() { total += o.moves.len() + o.deploy.len() }
        if s.turn == 5 { income5 = (0..count).map(|p| if s.players[p].alive { income_of(c, &s, p) } else { 0 }).collect() }
        let refs: Vec<Option<&Orders>> = orders.iter().map(|o| o.as_ref()).collect();
        s = resolve_turn(c, s, &refs);
        hills_at.push(c.map.hills.iter().map(|&h| s.owner[h]).collect());
        watch(&orders, &s);
    }
    GameLog { state: s, hills_at, income5, orders: total }
}
