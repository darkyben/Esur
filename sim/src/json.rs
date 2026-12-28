//! Les formes JSON de src/engine/types.ts. `deny_unknown_fields` partout : un champ ajouté au jeu et oublié ici arrête tout.
use crate::calc::Rng;
use crate::data::*;
use crate::engine::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::Arc;

type R<T> = Result<T, String>;

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum From { Fragments, Coffre }
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CardJ { id: i32, #[serde(rename = "type")] kind: Kind, from: From, turn: i32, #[serde(skip_serializing_if = "Option::is_none")] hill: Option<u16> }
fn cards_out(c: &[Card]) -> Vec<CardJ> { c.iter().map(|k| CardJ { id: k.id, kind: k.kind, from: if k.fragment { From::Fragments } else { From::Coffre }, turn: k.turn, hill: k.hill }).collect() }

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlayerJ { alive: bool, #[serde(skip_serializing_if = "Option::is_none")] mission: Option<Vec<usize>>, #[serde(skip_serializing_if = "Option::is_none")] chests: Option<Vec<usize>>, faction: String, #[serde(skip_serializing_if = "Option::is_none")] offer: Option<Vec<String>>, cards: Vec<CardJ>, pieces: i32, #[serde(skip_serializing_if = "Option::is_none")] gains: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] guise: Option<String>, #[serde(skip_serializing_if = "Option::is_none")] bare: Option<bool>, #[serde(skip_serializing_if = "Option::is_none")] zones: Option<Vec<i32>>, #[serde(skip_serializing_if = "Option::is_none")] been: Option<Vec<usize>>, #[serde(skip_serializing_if = "Option::is_none")] owed: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] veil: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] queen: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] marks: Option<Vec<u8>>, #[serde(skip_serializing_if = "Option::is_none")] debt: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] credit: Option<Vec<Credit>>, #[serde(skip_serializing_if = "Option::is_none")] potato: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] reborn: Option<bool>, #[serde(skip_serializing_if = "Option::is_none")] out: Option<i32> }
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct DecoyJ { n: i32, who: Vec<u8> }
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StateJ {
    pub settings: Settings, turn: i32, rng: i32, owner: Vec<i8>, armies: Vec<i32>, players: Vec<PlayerJ>, cycle: Vec<u8>, scouting: Vec<u8>,
    #[serde(skip_serializing_if = "Option::is_none")] creeps: Option<Vec<usize>>, #[serde(skip_serializing_if = "Option::is_none")] decoy: Option<BTreeMap<String, DecoyJ>>, #[serde(skip_serializing_if = "Option::is_none")] lures: Option<Vec<Lure>>, #[serde(skip_serializing_if = "Option::is_none")] fuses: Option<Vec<Fuse>>, #[serde(skip_serializing_if = "Option::is_none")] stuck: Option<Vec<Stuck>>, #[serde(skip_serializing_if = "Option::is_none")] crown: Option<Vec<u8>>, winner: Option<u8>, #[serde(skip_serializing_if = "Option::is_none")] win_by: Option<WinBy>,
}

fn name(f: u8) -> String { faction(f).id.clone() }
fn some<T>(l: Vec<T>) -> Option<Vec<T>> { if l.is_empty() { None } else { Some(l) } }
fn list(s: Set) -> Vec<usize> { s.iter().collect() }
fn set(l: Vec<usize>) -> Set { l.into_iter().collect() }

pub fn state_out(c: &Ctx, s: &State) -> StateJ {
    StateJ {
        settings: c.cfg.clone(), turn: s.turn, rng: s.rng.0, owner: s.owner.clone(), armies: s.armies.clone(), cycle: s.cycle.clone(), scouting: s.scouting.clone(),
        creeps: s.creeps.map(list), decoy: s.decoy.as_ref().map(|d| d.iter().map(|(&t, d)| (t.to_string(), DecoyJ { n: d.n, who: d.who.clone() })).collect()), stuck: s.stuck.clone(), lures: some(s.lures.clone()), fuses: some(s.fuses.clone()), crown: s.crown.clone(), winner: s.winner, win_by: s.win_by,
        players: s.players.iter().map(|p| PlayerJ {
            alive: p.alive, mission: p.mission.as_ref().map(|m| m.to_vec()), chests: p.chests.map(list), faction: name(p.faction), offer: p.offer.as_ref().map(|o| o.iter().map(|&f| name(f)).collect()),
            cards: cards_out(&p.cards), pieces: p.pieces, gains: p.gains, guise: p.guise.map(name), bare: p.bare, zones: p.zones.clone(), been: p.been.map(list), owed: p.owed, veil: p.veil, queen: p.queen, marks: p.marks.clone(), debt: p.debt, credit: some(p.credit.clone()), potato: p.potato, reborn: p.reborn, out: p.out,
        }).collect(),
    }
}
pub fn state_in(j: StateJ) -> R<(Ctx, State)> {
    let c = Ctx::new(j.settings)?;
    let players = j.players.into_iter().map(|p| Ok(Player {
        alive: p.alive, mission: p.mission.map(Arc::new), chests: p.chests.map(set), faction: faction_id(&p.faction)?,
        offer: p.offer.map(|o| o.iter().map(|f| faction_id(f)).collect::<R<Vec<u8>>>()).transpose()?.map(Arc::new),
        cards: p.cards.into_iter().map(|k| Card { id: k.id, kind: k.kind, fragment: matches!(k.from, From::Fragments), turn: k.turn, hill: k.hill }).collect(),
        pieces: p.pieces, gains: p.gains, guise: p.guise.map(|g| faction_id(&g)).transpose()?, bare: p.bare, zones: p.zones, been: p.been.map(set), owed: p.owed, veil: p.veil, queen: p.queen, marks: p.marks, debt: p.debt, credit: p.credit.unwrap_or_default(), potato: p.potato, reborn: p.reborn, out: p.out,
    })).collect::<R<Vec<_>>>()?;
    let decoy = j.decoy.map(|d| d.into_iter().map(|(t, d)| Ok((t.parse().map_err(|_| format!("territoire illisible : {t}"))?, Decoy { n: d.n, who: d.who }))).collect::<R<BTreeMap<_, _>>>()).transpose()?;
    Ok((c, State { turn: j.turn, rng: Rng(j.rng), owner: j.owner, armies: j.armies, players, cycle: j.cycle, scouting: j.scouting, creeps: j.creeps.map(set), decoy, stuck: j.stuck, lures: j.lures.unwrap_or_default(), fuses: j.fuses.unwrap_or_default(), crown: j.crown, winner: j.winner, win_by: j.win_by }))
}

/// Ordres bruts, tels qu'un client pourrait les envoyer : tout ce qui n'est pas un entier devient `NO`.
pub fn orders_in(v: &Value) -> Orders {
    let items = |k: &str| -> Vec<&Value> { v.get(k).and_then(|x| x.as_array()).map_or(vec![], |a| a.iter().take(1200).filter(|e| e.is_object()).collect()) };
    let int = |e: &Value, k: &str| -> i32 { e.get(k).and_then(|x| x.as_f64()).filter(|x| x.fract() == 0.0 && x.abs() < 2e9).map_or(NO, |x| x as i32) };
    Orders {
        cards: items("cards").iter().map(|e| Played { id: int(e, "id"), target: int(e, "target"), target2: int(e, "target2") }).collect(),
        deploy: items("deploy").iter().map(|e| Deploy { t: int(e, "t"), n: int(e, "n") }).collect(),
        moves: items("moves").iter().map(|e| Move { from: int(e, "from"), to: int(e, "to"), n: int(e, "n") }).collect(),
    }
}
#[derive(Serialize)]
struct PlayedJ { id: i32, #[serde(skip_serializing_if = "Option::is_none")] target: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] target2: Option<i32> }
#[derive(Serialize)]
struct DeployJ { t: i32, n: i32 }
#[derive(Serialize)]
struct MoveJ { from: i32, to: i32, n: i32 }
#[derive(Serialize)]
pub struct OrdersJ { cards: Vec<PlayedJ>, deploy: Vec<DeployJ>, moves: Vec<MoveJ> }
pub fn orders_out(o: &Orders) -> OrdersJ {
    let opt = |x: i32| if x == NO { None } else { Some(x) };
    OrdersJ {
        cards: o.cards.iter().map(|c| PlayedJ { id: c.id, target: opt(c.target), target2: opt(c.target2) }).collect(),
        deploy: o.deploy.iter().map(|d| DeployJ { t: d.t, n: d.n }).collect(), moves: o.moves.iter().map(|m| MoveJ { from: m.from, to: m.to, n: m.n }).collect(),
    }
}

#[derive(Serialize)]
struct SeenJ { alive: bool, faction: String, #[serde(skip_serializing_if = "Option::is_none")] potato: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] out: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] hush: Option<bool>, #[serde(skip_serializing_if = "Option::is_none")] reborn: Option<bool>, #[serde(skip_serializing_if = "Option::is_none")] queen: Option<i32> }
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ViewJ {
    settings: Settings, turn: i32, me: usize, owner: Vec<i8>, armies: Vec<Option<i32>>, players: Vec<SeenJ>,
    #[serde(skip_serializing_if = "Option::is_none")] offer: Option<Vec<String>>, cards: Vec<CardJ>, pieces: i32, income: i32,
    #[serde(skip_serializing_if = "Option::is_none")] mission: Option<Vec<usize>>, #[serde(skip_serializing_if = "Option::is_none")] missions: Option<Vec<Vec<usize>>>,
    #[serde(skip_serializing_if = "Option::is_none")] gains: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] disguised: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] zones: Option<usize>, #[serde(skip_serializing_if = "Option::is_none")] broken: Option<Vec<usize>>, #[serde(skip_serializing_if = "Option::is_none")] owed: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] debt: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] due: Option<i32>, #[serde(skip_serializing_if = "Option::is_none")] lures: Option<Vec<Lure>>, #[serde(skip_serializing_if = "Option::is_none")] credit: Option<Vec<Credit>>, #[serde(skip_serializing_if = "Option::is_none")] fuses: Option<Vec<Fuse>>, #[serde(skip_serializing_if = "Option::is_none")] been: Option<Vec<usize>>, #[serde(skip_serializing_if = "Option::is_none")] stuck: Option<Vec<Stuck>>,
    #[serde(skip_serializing_if = "Option::is_none")] crown: Option<Vec<u8>>, #[serde(skip_serializing_if = "Option::is_none")] creeps: Option<Vec<usize>>,
    winner: Option<u8>, #[serde(skip_serializing_if = "Option::is_none")] win_by: Option<WinBy>,
}
pub fn view_out(c: &Ctx, v: View) -> ViewJ {
    let yes = |b: bool| if b { Some(true) } else { None };
    ViewJ {
        settings: c.cfg.clone(), turn: v.turn, me: v.me, owner: v.owner, armies: v.armies.iter().map(|&a| if a == HIDDEN { None } else { Some(a) }).collect(),
        players: v.players.iter().map(|p| SeenJ { alive: p.alive, faction: name(p.faction), potato: p.potato, out: p.out, hush: yes(p.hush), reborn: yes(p.reborn), queen: p.queen }).collect(),
        offer: v.offer.map(|o| o.iter().map(|&f| name(f)).collect()), cards: cards_out(&v.cards), pieces: v.pieces, income: v.income,
        mission: v.mission.map(|m| m.to_vec()), missions: v.missions, gains: v.gains, disguised: yes(v.disguised), zones: v.zones, broken: v.broken, owed: v.owed, debt: v.debt, due: v.due, lures: some(v.lures), credit: some(v.credit), fuses: some(v.fuses), been: v.been.map(list), stuck: v.stuck, crown: v.crown, creeps: v.creeps.map(list), winner: v.winner, win_by: v.win_by,
    }
}
