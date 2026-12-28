//! Moteur de simulation d'ESUR. Dialogue par lignes JSON avec tools/moteur.ts : d'abord les données des règles, puis une demande par ligne.
//! Les demandes sont traitées sur tous les cœurs ; les réponses sortent dans l'ordre des demandes.
mod bot;
mod calc;
mod data;
mod engine;
mod json;
mod memory;
mod think;

use data::*;
use engine::*;
use json::*;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::{BufRead, Write};
use std::sync::{mpsc, Arc, Mutex};
use think::*;

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "lowercase", deny_unknown_fields)]
enum Ask {
    /// Fonctions de calcul, sur une liste de nombres.
    Calc { x: Vec<f64>, y: Vec<f64> },
    Create { count: usize, seed: i32, settings: Settings, factions: Option<Vec<String>>, slots: Option<Vec<usize>> },
    View { state: StateJ, p: usize },
    Sanitize { state: StateJ, p: usize, raw: Value },
    Resolve { state: StateJ, orders: Vec<Value> },
    Outlook { state: StateJ },
    /// Réflexion d'un joueur sur une suite d'états, avec sa mémoire après chacun.
    Mind { states: Vec<StateJ>, p: usize, seed: i32, brain: Budget, genome: Vec<f64> },
    Play(PlayJ),
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PlayJ {
    genomes: Vec<Vec<f64>>, seed: i32, settings: Settings, factions: Option<Vec<String>>, slots: Option<Vec<usize>>, loot: Option<Vec<Option<Kind>>>,
    cap: i32, brains: Vec<Option<Budget>>, settled: f64, #[serde(default)] trace: bool,
}
#[derive(Serialize)]
struct StepJ { orders: Vec<Option<OrdersJ>>, state: StateJ }

fn ids(f: Option<Vec<String>>) -> Result<Option<Vec<u8>>, String> { f.map(|l| l.iter().map(|x| faction_id(x)).collect()).transpose() }
fn answer(line: &str) -> Result<Value, String> {
    let ask: Ask = serde_json::from_str(line).map_err(|e| format!("demande refusée : {e}"))?;
    let v = |x: &dyn erased::Ser| x.value();
    Ok(match ask {
        Ask::Calc { x, y } => json!(x.iter().zip(&y).map(|(&a, &b)| [calc::log(a), calc::exp(b), calc::pow(a, b), calc::jround(b), engine::round(b)]).collect::<Vec<_>>()),
        Ask::Create { count, seed, settings, factions, slots } => { let c = Ctx::new(settings)?; let s = create_game(&c, count, seed, ids(factions)?.as_deref(), slots.as_deref()); v(&state_out(&c, &s)) }
        Ask::View { state, p } => { let (c, s) = state_in(state)?; v(&view_out(&c, view_for(&c, &s, p))) }
        Ask::Sanitize { state, p, raw } => { let (c, s) = state_in(state)?; v(&orders_out(&sanitize(&c, &s, p, &orders_in(&raw)))) }
        Ask::Resolve { state, orders } => {
            let (c, s) = state_in(state)?; let o: Vec<Option<Orders>> = orders.iter().map(|o| if o.is_null() { None } else { Some(orders_in(o)) }).collect();
            let refs: Vec<Option<&Orders>> = o.iter().map(|o| o.as_ref()).collect();
            v(&state_out(&c, &resolve_turn(&c, s, &refs)))
        }
        Ask::Outlook { state } => { let (c, s) = state_in(state)?; json!((0..s.players.len()).map(|p| outlook(&c, &s, p)).collect::<Vec<_>>()) }
        Ask::Mind { states, p, seed, brain, genome } => {
            let mut rand = calc::Rng(seed); let g = Genome::from(&genome); let mut mind = None; let mut out = vec![];
            for state in states {
                let (c, s) = state_in(state)?; let m = mind.get_or_insert_with(|| memory::Memory::new(&c)); let view = view_for(&c, &s, p);
                let reflex = bot::bot_orders(&c, &view, &g, &mut rand, 0.08, None);
                let orders = think_orders(&c, &view, &brain, &mut rand, m, &g);
                out.push(json!({ "reflex": v(&orders_out(&reflex)), "orders": v(&orders_out(&orders)), "owner": m.owner, "armies": m.armies, "seen": m.seen, "plan": m.plan, "worlds": m.worlds.iter().map(|w| v(&state_out(&c, w))).collect::<Vec<_>>() }));
            }
            json!(out)
        }
        Ask::Play(j) => {
            let mut c = Ctx::new(j.settings)?; c.loot = j.loot;
            let g = GameSpec { c, genomes: j.genomes.iter().map(|g| Genome::from(g)).collect(), seed: j.seed, factions: ids(j.factions)?, slots: j.slots, cap: j.cap, brains: j.brains, settled: j.settled };
            let mut steps: Vec<Value> = vec![];
            let r = play_game(&g, |o, s| if j.trace { steps.push(v(&StepJ { orders: o.iter().map(|o| o.as_ref().map(orders_out)).collect(), state: state_out(&g.c, s) })) });
            let odds: Vec<f64> = (0..r.state.players.len()).map(|p| outlook(&g.c, &r.state, p)).collect();
            let mut out = json!({ "winner": r.state.winner, "turns": r.state.turn, "hillsAt": r.hills_at, "income5": r.income5, "orders": r.orders, "cycle0": r.state.cycle[0], "odds": odds });
            if let Some(by) = r.state.win_by { out["by"] = json!(by) }
            if j.trace { out["steps"] = json!(steps) }
            out
        }
    })
}
mod erased { pub trait Ser { fn value(&self) -> serde_json::Value; } impl<T: serde::Serialize> Ser for T { fn value(&self) -> serde_json::Value { serde_json::to_value(self).unwrap() } } }

fn main() {
    let mut input = std::io::stdin().lock(); let mut first = String::new();
    input.read_line(&mut first).unwrap();
    if let Err(e) = load(&first) { println!("{}", json!({ "error": e })); std::process::exit(1) }
    println!("{}", json!({ "ready": true }));
    let threads = std::env::var("ESUR_COEURS").ok().and_then(|x| x.parse().ok()).unwrap_or_else(|| std::thread::available_parallelism().map_or(1, |n| n.get()));
    let (ask, asks) = mpsc::channel::<(usize, String)>(); let asks = Arc::new(Mutex::new(asks));
    let (done, results) = mpsc::channel::<(usize, String)>();
    let workers: Vec<_> = (0..threads).map(|_| { let (asks, done) = (asks.clone(), done.clone()); std::thread::spawn(move || loop {
        let next = asks.lock().unwrap().recv();
        let Ok((i, line)) = next else { break };
        let r = match answer(&line) { Ok(v) => v.to_string(), Err(e) => json!({ "error": e }).to_string() };
        done.send((i, r)).unwrap();
    }) }).collect();
    drop(done);
    let writer = std::thread::spawn(move || {
        let mut out = std::io::stdout().lock(); let mut wait = std::collections::HashMap::new(); let mut next = 0;
        for (i, r) in results { wait.insert(i, r); while let Some(r) = wait.remove(&next) { writeln!(out, "{r}").unwrap(); next += 1 } out.flush().unwrap() }
    });
    for (i, line) in input.lines().map_while(Result::ok).filter(|l| !l.is_empty()).enumerate() { ask.send((i, line)).unwrap() }
    drop(ask);
    for w in workers { w.join().unwrap() }
    writer.join().unwrap();
}
