// Pont entre TypeScript et le moteur de simulation en Rust (sim/). Les règles chiffrées, cartes, peuples et poids de l'IA
// restent écrits une seule fois, en TypeScript : ils sont envoyés à Rust au démarrage. Seule la logique existe en double.
import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import * as engine from '../src/engine/engine';
import { DEFAULTS, FACTIONS, MAPS, type CardType, type FactionId, type GameMode, type Settings } from '../src/engine/engine';
import { GAIN_WORTH, GENE_KEYS, SITE_PULL, type Genome } from '../src/ai/bot';
import { genomeFor } from '../src/ai/genomes';
import { ARMIES, SHARE } from '../src/ai/memory';
import { PROGRESS, W, WORLDS, type Budget } from '../src/ai/think';

/** Une copie sans certains champs. Les champs inconnus restent : Rust les refuse, on ne peut donc pas oublier un nouveau pouvoir. */
const without = (o: object, keys: string) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.split(' ').includes(k)));
/** Ce qui ne sert qu'à l'affichage. */
const LOOKS = { faction: 'name desc lore', map: 'name bbox seaLinks wrap bridges', territory: 'id name sci x y r d', region: 'id name sci x y d color', site: 'name kind neutral text pic' };
/** Constantes exportées par le moteur. Une constante ajoutée doit être rangée ici, et envoyée à Rust si elle compte dans une règle. */
const SENT = ['MAPS', 'FACTIONS', 'PLAYABLE', 'CARD_TYPES', 'GAME_MODES', 'CREEP_ARMIES', 'CREEP_SHARE', 'DEALT', 'MISSION_SIZE', 'OFFER_SIZE', 'RAMPART_DEFENSE', 'LURE_ARMIES', 'LURE_TURNS', 'PACT_ARMIES', 'PACT_DEBT', 'PACT_DUE', 'SAVE_COST', 'SAVE_BACK', 'SAVE_TURNS', 'COVER_COST', 'COVER_BACK', 'POTATO_COST', 'FUSE_TURNS', 'HUNT_CHESTS', 'CALL_MAX'];
const NOT_SENT = ['DEFAULTS' /* chaque partie envoie ses réglages complets */, 'OFFERED', 'SIMON', 'NEUTRAL', 'UNKNOWN', 'chestOverride'];

const vector = (g: Genome) => GENE_KEYS.map((k) => { if (typeof g[k] !== 'number') throw new Error(`Poids « ${k} » absent d'une IA : la compléter avec GENES.`); return g[k]; });
const byMode = <T>(f: (m: GameMode) => T) => Object.fromEntries(engine.GAME_MODES.map((m) => [m, f(m)]));
export function rulesData(): string {
  for (const [k, v] of Object.entries(engine)) if (typeof v !== 'function' && !SENT.includes(k) && !NOT_SENT.includes(k)) throw new Error(`Constante « ${k} » ajoutée au moteur : la ranger dans SENT ou NOT_SENT (tools/moteur.ts) et la porter dans sim/src/data.rs si elle compte dans une règle.`);
  return JSON.stringify({
    maps: Object.values(MAPS).map((m) => ({ ...without(m, LOOKS.map), territories: m.territories.map((t) => ({ ...without(t, LOOKS.territory), ...(t.site && { site: without(t.site, LOOKS.site) }) })), regions: m.regions.map((r) => without(r, LOOKS.region)) })),
    factions: Object.entries(FACTIONS).map(([id, f]) => ({ ...without(f, LOOKS.faction), id })),
    playable: engine.PLAYABLE, cardTypes: engine.CARD_TYPES, modes: engine.GAME_MODES,
    creepArmies: engine.CREEP_ARMIES, creepShare: engine.CREEP_SHARE, dealt: engine.DEALT, missionSize: engine.MISSION_SIZE, offerSize: engine.OFFER_SIZE, rampartDefense: engine.RAMPART_DEFENSE, lureArmies: engine.LURE_ARMIES, lureTurns: engine.LURE_TURNS, pactArmies: engine.PACT_ARMIES, pactDebt: engine.PACT_DEBT, pactDue: engine.PACT_DUE, saveCost: engine.SAVE_COST, saveBack: engine.SAVE_BACK, saveTurns: engine.SAVE_TURNS, coverCost: engine.COVER_COST, coverBack: engine.COVER_BACK, potatoCost: engine.POTATO_COST, fuseTurns: engine.FUSE_TURNS, huntChests: engine.HUNT_CHESTS, callMax: engine.CALL_MAX,
    geneKeys: GENE_KEYS, genomes: byMode((m) => vector(genomeFor(m))), gainWorth: GAIN_WORTH, sitePull: SITE_PULL, outlook: W, progress: PROGRESS, worlds: WORLDS, share: SHARE, armies: ARMIES,
  });
}

/** Une partie à simuler. */
export interface Job { genomes: Genome[]; seed: number; slots?: number[]; opts?: Partial<Settings>; factions?: FactionId[]; loot?: (CardType | null)[]; cap?: number; brains?: (Budget | null)[]; settled?: number }
export const fullSettings = (opts: Partial<Settings> = {}): Settings => ({ ...DEFAULTS, ...opts, chest: { ...DEFAULTS.chest, ...opts.chest } });
export const playAsk = (j: Job, trace = false) => ({ op: 'play', genomes: j.genomes.map(vector), seed: j.seed | 0, settings: fullSettings(j.opts), factions: j.factions, slots: j.slots, loot: j.loot, cap: j.cap ?? 60, brains: j.brains ?? [], settled: j.settled ?? 2, trace });

const SIM = path.resolve('sim');
let built = false;
/** Compile le moteur s'il a changé (cargo ne refait rien sinon). */
function build() {
  if (built) return;
  try { execFileSync('cargo', ['build', '--release', '--quiet', '--locked'], { cwd: SIM, stdio: ['ignore', 'inherit', 'inherit'] }); } catch (e: any) {
    throw new Error(e.code === 'ENOENT' ? 'Rust est nécessaire aux simulations : https://rustup.rs' : 'Le moteur Rust ne compile pas (sim/).');
  }
  built = true;
}

/** Le moteur Rust, chargé avec les règles du moment. `ask` accepte des milliers de demandes à la fois et répond dans l'ordre. */
export class RustEngine {
  private p: ChildProcessWithoutNullStreams; private wait: { ok: (v: any) => void; no: (e: Error) => void }[] = [];
  constructor(readonly data = rulesData()) {
    build();
    this.p = spawn(path.join(SIM, 'target/release/esur-sim')) as ChildProcessWithoutNullStreams;
    this.wait.push({ ok: () => {}, no: (e) => { this.failed = e; } });
    let err = ''; this.p.stderr.on('data', (d) => { err += d; process.stderr.write(d); });
    readline.createInterface({ input: this.p.stdout, crlfDelay: Infinity }).on('line', (l) => { const w = this.wait.shift()!, v = JSON.parse(l); if (v?.error) w.no(new Error(v.error)); else w.ok(v); });
    this.p.stdin.on('error', () => {}); // la vraie cause arrive par « close »
    this.p.on('close', (code) => { const e = this.failed ?? new Error(`Le moteur Rust s'est arrêté (code ${code}). ${err}`); this.failed = e; for (const w of this.wait.splice(0)) w.no(e); });
    this.p.stdin.write(data + '\n');
  }
  private failed?: Error;
  ask(list: object[]): Promise<any[]> {
    if (this.failed) return Promise.reject(this.failed);
    const all = Promise.all(list.map((_, i) => new Promise<any>((ok, no) => this.wait.push({ ok, no: (e) => no(Object.assign(e, { index: i })) }))));
    for (let i = 0; i < list.length; i += 200) this.p.stdin.write(list.slice(i, i + 200).map((r) => JSON.stringify(r) + '\n').join(''));
    return all;
  }
  close() { this.p.stdin.end(); }
}

/** Première différence entre deux résultats, ou null. Les champs `undefined` comptent comme absents. */
export function difference(ts: any, rust: any, at = ''): string | null {
  if (Object.is(ts, rust) || (ts === 0 && rust === 0)) return null;
  if (ts && rust && typeof ts === 'object' && typeof rust === 'object' && Array.isArray(ts) === Array.isArray(rust)) {
    if (Array.isArray(ts) && ts.length !== rust.length) return `${at}.length : ${ts.length} en TypeScript, ${rust.length} en Rust`;
    for (const k of new Set([...Object.keys(ts), ...Object.keys(rust)])) { const d = difference(ts[k], rust[k], Array.isArray(ts) ? `${at}[${k}]` : at ? `${at}.${k}` : k); if (d) return d; }
    return null;
  }
  return `${at} : ${JSON.stringify(ts)} en TypeScript, ${JSON.stringify(rust)} en Rust`;
}
