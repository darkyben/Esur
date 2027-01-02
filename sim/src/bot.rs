//! IA réflexe, copie de src/ai/bot.ts.
use crate::calc::*;
use crate::data::*;
use crate::engine::*;

struct Target { to: usize, from: usize, n: f64, left: f64 }
#[derive(Clone, Copy)]
struct Pick { t: usize, i: usize, k: f64, add: f64, loss: f64, s: f64 }

pub fn bot_orders(c: &Ctx, v: &View, g: &Genome, rand: &mut Rng, noise: f64, bias: Option<&[f64]>) -> Orders {
    let (map, cfg, me, n) = (c.map, &c.cfg, v.me, map_n(c)); let terr = &map.t; let mei = me as i8;
    let mut out = Orders::default();
    if !v.players[me].alive { return out }
    let mine = v.players[me].faction; let stay = guard_of(c, mine) as f64;
    let hills: &[usize] = if cfg.mode == Mode::Collines { &map.hills } else { &[] };
    let goals: &[usize] = v.mission.as_ref().map_or(hills, |m| &m[..]);
    let goal: Set = goals.iter().copied().collect(); let held = goals.iter().filter(|&&t| v.owner[t] == mei).count();
    let power = faction(mine); let (twice, flying, no_zones, per_gain) = (power.twice, power.flying, power.no_zones, power.per_gain);
    let attack_on = |t: usize| attack_rate(cfg, mine, v.owner[t], v.crown.as_deref(), false);
    let wild_defense = wild_defense_rate(cfg, mine);
    let enemy_at = |t: usize| v.owner[t] >= 0 && v.owner[t] != mei;
    let guess = g.guess + v.turn as f64 * g.guess_grow;
    let mut army: Vec<f64> = (0..n).map(|t| {
        let (a, o) = (v.armies[t], v.owner[t]);
        if a != HIDDEN { a as f64 } else if o >= 0 { guess * if faction(v.players[o as usize].faction).hidden { g.hidden } else { 1.0 } } else { terr[t].neutral as f64 }
    }).collect();
    let own: Vec<usize> = (0..n).filter(|&t| v.owner[t] == mei).collect();
    let own_set: Set = own.iter().copied().collect();
    let def_rate = |t: usize| map.walled(t, if enemy_at(t) { let f = faction(v.players[v.owner[t] as usize].faction); f.steady.or_else(|| f.oath.filter(|&x| x != 0.0 && map.regions[terr[t].region].members.iter().all(|&x| v.owner[x] == v.owner[t]))).or(f.defense).unwrap_or(cfg.defense) } else { wild_defense });

    let queen = v.players[me].queen; let foe_of = |t: usize| if enemy_at(t) { Some(faction(v.players[v.owner[t] as usize].faction)) } else { None };

    let mut budget = v.income as f64;
    for k in &v.cards {
        let go = match k.kind {
            Kind::Renfort | Kind::Pacte | Kind::Eclaireur | Kind::Tresor => true,
            Kind::Quitte => v.turn > 5 && v.income <= cfg.base_income + 2 && !v.cards.iter().any(|x| card_armies(cfg, x.kind) > 0),
            Kind::Appel => called(map, &v.owner, &v.armies, me).len() >= 4,
            _ => false,
        };
        if go { out.cards.push(Played { id: k.id, target: NO, target2: NO }); budget += card_armies(cfg, k.kind) as f64; if k.kind == Kind::Appel { for t in called(map, &v.owner, &v.armies, me) { army[t] = 1.0 } } }
    }
    for k in &v.cards { if k.kind == Kind::Placement && budget >= data().save_cost as f64 * 2.0 { out.cards.push(Played { id: k.id, target: NO, target2: NO }); budget -= data().save_cost as f64 } }
    if let Some(k) = v.cards.iter().find(|k| v.turn <= 4 && k.kind == Kind::Colons) {
        let (mut b, mut bs) = (None, u8::MAX as usize);
        for t in 0..n { if v.owner[t] == UNKNOWN && !v.creeps.is_some_and(|x| x.has(t)) { for &o in &own { let d = map.d(t)[o] as usize; if d < bs { bs = d; b = Some(t) } } } }
        if let Some(t) = b { out.cards.push(Played { id: k.id, target: t as i32, target2: NO }) }
    }

    // Menace sur chaque territoire possédé
    let mut threat = vec![0.0; n];
    for &t in &own {
        let (mut m, mut sum) = (0.0f64, 0.0);
        for &a in &terr[t].adj { if enemy_at(a) { let x = army[a] - stay; m = m.max(x); sum += x } }
        if sum > 0.0 || m > 0.0 { threat[t] = (m + 0.4 * (sum - m)) + g.expect * 5.0 }
    }

    for k in &v.cards { if k.kind == Kind::Assurance && budget >= data().cover_cost as f64 && own.iter().filter(|&&t| threat[t] > army[t]).count() >= 3 {
        out.cards.push(Played { id: k.id, target: NO, target2: NO }); budget -= data().cover_cost as f64;
    } }
    // Territoires rasés à la fin de ce tour : inutile d'y mourir
    let doomed: Set = v.fuses.iter().filter(|x| x.until <= v.turn).map(|x| x.t).collect();

    // Valeur de chaque cible
    let mut hill_owner = [0i32; 8];
    for &h in hills { if v.owner[h] >= 0 { hill_owner[v.owner[h] as usize] += 1 } }
    let hills_of = |o: i8| if o >= 0 { hill_owner[o as usize] } else { 0 };
    let mut value = vec![0.0; n];
    let prey: Set = (0..n).filter(|&t| v.owner[t] != mei && v.owner[t] != UNKNOWN).collect();
    let region: Vec<(f64, bool)> = map.regions.iter().map(|r| {
        if !r.set.meets(&prey) { return (0.0, false) } // aucune cible connue ici : la valeur ne servira pas
        let pull = if no_zones { 0.0 } else {
            let left = r.members.iter().fold(0.0, |a, &t| a + if v.owner[t] == mei { 0.0 } else { 1.0 + army[t] * 0.25 });
            (g.region * r.value as f64) / pow(left.max(1.0), g.region_focus)
        };
        let o = v.owner[r.members[0]];
        (pull, o >= 0 && o != mei && r.members.iter().all(|&t| v.owner[t] == o))
    }).collect();
    for t in prey.iter() {
        let o = v.owner[t];
        let r = terr[t].region;
        let mut x = g.territory + if o == NEUTRAL { g.neutral } else { g.enemy };
        x += per_gain * data().gain_worth;
        if enemy_at(t) { x += (power.plunder as f64 - power.peace as f64 / 2.0 + (v.players[me].potato.unwrap_or(0) * data().potato_cost) as f64) * data().gain_worth }
        if enemy_at(t) && v.players[o as usize].queen == Some(t as i32) { x += g.deny * faction(v.players[o as usize].faction).queen as f64 }
        if power.pilgrim != 0.0 && map.regions[r].members.iter().all(|&a| v.owner[a] != mei) { x += power.pilgrim * data().gain_worth }
        x += region[r].0;
        if region[r].1 { x += g.deny * map.regions[r].value as f64 }
        if v.creeps.is_some_and(|k| k.has(t)) { x += g.creep }
        if let Some(k) = &terr[t].site { x += (g.region + if enemy_at(t) { g.deny } else { 0.0 }) * k.income as f64 + data().site_pull }
        if doomed.has(t) { x *= 0.2 }
        let mut pull = 0.0f64;
        for &h in goals {
            if v.owner[h] == mei { continue }
            let k = hills_of(v.owner[h]);
            let heat = if k >= 2 { 2.0 } else { 1.0 };
            pull = pull.max((g.hill_pull * heat) / (1.0 + map.d(t)[h] as f64));
            if h == t {
                x += g.hill;
                if held + 1 == goals.len() { x += g.hill_finish }
                if k >= 2 { x += g.hill_block * (k - 1) as f64 }
            }
        }
        value[t] = (x + pull) * bias.map_or(1.0, |b| b[t]) * (1.0 + noise * (rand.next() * 2.0 - 1.0));
    }

    // Bombe : sur la plus grosse pile adjacente, pondérée par l'intérêt de la cible
    for k in &v.cards { if k.kind == Kind::Bombe {
        let (mut b, mut bs) = (None, g.bomb);
        for &t in &own { for &a in &terr[t].adj { if v.owner[a] != mei { let s = army[a] * 0.5 + if army[a] >= 4.0 { value[a] * 0.4 } else { 0.0 }; if s > bs { bs = s; b = Some(a) } } } }
        if let Some(b) = b { out.cards.push(Played { id: k.id, target: b as i32, target2: NO }); army[b] = (army[b] / 2.0).floor() }
    } }

    let mut stock = army.clone();
    let mut free = vec![0.0; n];
    for &t in &own { free[t] = army[t] - stay }
    for x in v.stuck.iter().flatten() { free[x.t] -= x.n as f64 }
    let mut deployed = vec![0.0; n];
    let mut targets: Vec<Target> = vec![]; let mut aimed = Set::default();
    let need = |t: usize, extra: f64| {
        let d = jround(army[t] + extra).max(0.0); let (attack, def) = (attack_on(t), def_rate(t)); let foe = foe_of(t);
        let mut k = ((d / attack).floor() - 1.0).max(1.0);
        loop { let f = clash(k, d, attack, def, cfg.guard, foe); if f.captured { return (k, f.lost_a) } k += 1.0 }
    };
    let wants = |t: usize| if doomed.has(t) { 0.0 } else { (if goal.has(t) || queen == Some(t as i32) { g.guard_hill } else { g.guard }) * threat[t] };

    let idle = own.iter().fold(0.0, |a, &t| a + free[t]);
    let patience = jmax(0.0, 1.0 - idle / (v.income as f64 * 5.0));
    let mut costs: Vec<(f64, f64)> = vec![(-1.0, 0.0); n];
    let mut best_from = |i: usize, aimed: &Set, stock: &[f64], free: &[f64], budget: f64| -> Option<Pick> {
        let from = own[i]; let mut best: Option<Pick> = None; let w = wants(from);
        for &t in &terr[from].adj {
            if v.owner[t] == mei || aimed.has(t) { continue }
            if costs[t].0 < 0.0 { let e = enemy_at(t); let nd = need(t, if e { g.expect * 5.0 } else { 0.0 }); costs[t] = (nd.0 + if e { jround(g.margin * 2.0) } else { 0.0 }, nd.1) }
            let (k, loss) = costs[t]; let add = (k - free[from]).max(0.0);
            if add > budget { continue }
            let after = stock[from] + add - k;
            let risk = (w - after).max(0.0);
            let s = value[t] - g.cost * loss - g.deploy_cost * add - 0.15 * risk * patience;
            if best.map_or(true, |b| s > b.s) { best = Some(Pick { t, i, k, add, loss, s }) }
        }
        best
    };
    let mut picks: Vec<Option<Pick>> = (0..own.len()).map(|i| best_from(i, &aimed, &stock, &free, budget)).collect();
    let floor = g.threshold * patience - (1.0 - patience) * 0.5;
    for _ in 0..40 {
        let mut best: Option<Pick> = None; let mut bs = floor - if targets.is_empty() { g.first_capture } else { 0.0 };
        for i in 0..own.len() {
            let Some(mut k) = picks[i] else { continue };
            if aimed.has(k.t) || k.add > budget { picks[i] = best_from(i, &aimed, &stock, &free, budget); match picks[i] { Some(x) => k = x, None => continue } }
            if k.s > bs { bs = k.s; best = Some(k) }
        }
        let Some(b) = best else { break };
        let from = own[b.i];
        budget -= b.add; deployed[from] += b.add; stock[from] += b.add - b.k; free[from] += b.add - b.k;
        targets.push(Target { to: b.t, from, n: b.k, left: b.k - b.loss }); aimed.add(b.t);
        picks[b.i] = best_from(b.i, &aimed, &stock, &free, budget);
    }

    // Défense puis poussée avec le reste du déploiement
    let urgency = |t: usize| (if goal.has(t) { 100.0 } else { 0.0 }) + threat[t];
    let mut def = jround(budget * g.defend_share);
    if def > 0.0 && budget > 0.0 {
        let mut need2: Vec<usize> = own.iter().copied().filter(|&t| threat[t] > 0.0 && !doomed.has(t)).collect();
        need2.sort_by(|&a, &b| urgency(b).total_cmp(&urgency(a)));
        for t in need2 { let x = def.min(budget).min((wants(t) - stock[t]).ceil().max(0.0)); if x > 0.0 { deployed[t] += x; stock[t] += x; budget -= x; def -= x } }
    }
    if budget > 0.0 && !own.is_empty() {
        let (mut b, mut bs) = (own[0], -1e9);
        for &t in &own { let mut s = threat[t] * g.threat; for &a in &terr[t].adj { if v.owner[a] != mei { s = s.max(s * 0.5 + value[a]) } } if s > bs { bs = s; b = t } }
        deployed[b] += budget; stock[b] += budget; free[b] += budget;
    }
    for &t in &own { if deployed[t] != 0.0 { out.deploy.push(Deploy { t: t as i32, n: deployed[t] as i32 }) } }

    // Les surplus suivent l'attaque quand la base n'est pas menacée
    for a in &mut targets {
        let spare = free[a.from].min((stock[a.from] - stay - wants(a.from).max(0.0)).floor());
        let x = (spare * g.push.min(1.0)).floor();
        if x > 0.0 && value[a.to] > 0.0 { a.n += x; a.left += x; free[a.from] -= x; stock[a.from] -= x }
    }
    let key = |t: usize| (if enemy_at(t) { g.enemy_first - 0.5 } else { 0.0 }) * 20.0 + value[t];
    let mut attacks = targets; attacks.sort_by(|a, b| key(b.to).partial_cmp(&key(a.to)).unwrap_or(std::cmp::Ordering::Equal));
    let push = |out: &mut Orders, from: usize, to: usize, n: f64| out.moves.push(Move { from: from as i32, to: to as i32, n: n as i32 });
    for a in &attacks { push(&mut out, a.from, a.to, a.n) }

    if twice { for a in &attacks {
        let (mut b, mut bs) = (None, g.threshold + g.chain);
        for &t in &terr[a.to].adj { if v.owner[t] != mei && v.owner[t] != UNKNOWN && !aimed.has(t) {
            let nd = need(t, if enemy_at(t) { g.expect * 5.0 } else { 0.0 });
            let s = value[t] - g.cost * nd.1;
            if nd.0 <= a.left - stay && s > bs { bs = s; b = Some(t) }
        } }
        if let Some(b) = b { aimed.add(b); push(&mut out, a.to, b, a.left - stay) }
    } }

    // Une armée de front sans emploi rejoint un front voisin plus prometteur
    let reach: Vec<f64> = (0..n).map(|t| if own_set.has(t) { terr[t].adj.iter().fold(0.0, |s: f64, &a| if v.owner[a] != mei { s.max(value[a]) } else { s }) } else { 0.0 }).collect();
    for &t in &own {
        if free[t] <= 0.0 { continue }
        let spare = free[t].min(stock[t] - stay - wants(t).max(0.0)).floor(); let here = reach[t];
        if doomed.has(t) {
            if let Some(&a) = terr[t].adj.iter().find(|&&x| v.owner[x] == mei && !doomed.has(x)) { if spare > 0.0 { push(&mut out, t, a, spare); free[t] -= spare; stock[t] -= spare } }
            continue
        }
        if spare <= 0.0 || here == 0.0 { continue }
        let (mut b, mut bs) = (None, here * (1.0 + g.regroup * 0.2) + g.regroup);
        for &a in &terr[t].adj { if v.owner[a] == mei && reach[a] > bs { bs = reach[a]; b = Some(a) } }
        if let Some(b) = b { push(&mut out, t, b, spare); free[t] -= spare; stock[t] -= spare }
    }

    // Les armées de l'intérieur rejoignent le front le plus utile
    let mut fronts: Option<Vec<(usize, f64)>> = None;
    for &t in &own {
        if free[t] <= 0.0 || !terr[t].near.within(&own_set) { continue }
        let fronts = fronts.get_or_insert_with(|| own.iter().filter(|&&f| !terr[f].near.within(&own_set)).map(|&f| {
            (f, terr[f].adj.iter().fold(threat[f] * g.threat * 0.5, |s, &a| if v.owner[a] != mei { s.max(value[a]) } else { s }))
        }).collect());
        let d = map.d(t); let (mut b, mut bs) = (None, -1e9);
        for &(f, x) in fronts.iter() { let s = x - d[f] as f64 * g.haul; if s > bs { bs = s; b = Some(f) } }
        let Some(b) = b else { continue };
        if flying && flight_path(map, &v.owner, me, t, b) { if free[t] >= 1.0 { push(&mut out, t, b, free[t].floor()) } continue }
        if let Some(&step) = terr[t].adj.iter().filter(|&&a| v.owner[a] == mei).min_by_key(|&&a| map.d(a)[b]) { push(&mut out, t, step, free[t].floor()) }
    }

    let mut lured: Set = v.lures.iter().map(|l| l.t).collect();
    for k in &v.cards {
        if k.kind == Kind::Rempart || k.kind == Kind::Leurre {
            let (mut b, mut bs) = (None, g.rampart);
            for &t in &own { if k.kind == Kind::Leurre && lured.has(t) { continue } let s = (threat[t] - stock[t] * 0.3) * if goal.has(t) { 2.0 } else { 0.6 }; if s > bs { bs = s; b = Some(t) } }
            if let Some(b) = b { out.cards.push(Played { id: k.id, target: b as i32, target2: NO }); if k.kind == Kind::Leurre { lured.add(b) } }
        }
        if k.kind == Kind::Embuscade {
            let (mut b, mut bs) = (None, 3.0);
            for &t in &own { if threat[t] > 0.0 && !lured.has(t) && stock[t] > bs { bs = stock[t]; b = Some(t) } }
            if let Some(b) = b { out.cards.push(Played { id: k.id, target: b as i32, target2: NO }); lured.add(b) }
        }
        if k.kind == Kind::Retard {
            let (mut b, mut bs) = (None, 0.0);
            for t in 0..n { if enemy_at(t) && !v.fuses.iter().any(|x| x.t == t) { let s = value[t] + army[t] * 0.3; if s > bs { bs = s; b = Some(t) } } }
            if let Some(b) = b { out.cards.push(Played { id: k.id, target: b as i32, target2: NO }) }
        }
        if k.kind == Kind::Echange && !out.moves.is_empty() {
            let busy: Set = out.moves.iter().map(|m| m.from as usize).collect();
            let (mut big, mut weak): (Option<usize>, Option<usize>) = (None, None);
            for &t in &own { if !busy.has(t) {
                if threat[t] == 0.0 && big.map_or(true, |b| stock[t] > stock[b]) { big = Some(t) }
                if threat[t] > 0.0 && weak.map_or(true, |w| threat[t] - stock[t] > threat[w] - stock[w]) { weak = Some(t) }
            } }
            if let (Some(a), Some(b)) = (big, weak) { if stock[a] - stock[b] >= g.swap { out.cards.push(Played { id: k.id, target: a as i32, target2: b as i32 }) } }
        }
    }
    out
}
#[inline] fn map_n(c: &Ctx) -> usize { c.map.n }

/// `chooseMissing` : les IA prennent un peuple au hasard parmi ceux proposés.
pub fn choose_missing(s: &mut State, rand: &mut Rng) {
    for p in 0..s.players.len() { if must_choose(s, p) { let l = s.players[p].offer.clone().unwrap(); s.players[p].faction = l[rand.below(l.len())] } }
}
