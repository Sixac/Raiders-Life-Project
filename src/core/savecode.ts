/*
 * Save codes: the whole save (legacy and any saga in progress) as text a player can copy,
 * to keep a backup or carry on playing on another device. A code is checked field by field
 * before it is used, so a damaged or edited code is refused instead of breaking the game.
 * The saga kept in the browser goes through the same checks when it is loaded (checkLocalRun).
 * No browser-only code here, so the tests can run it.
 */
import type { Battle, Game, IntentId, Legacy } from "../types";
import { ARMOUR, BACKGROUNDS, BOON_EFFECT, BOON_SLOTS, BOONS, CH, CREW_KITS, EVENT_BY_ID, FOE_KINDS, INTENTS, RANKS, WEAPONS, WOUNDS } from "../content/tables";
import { cl } from "./random";
import { soundLegacy } from "./state";
import { SAVE_VERSION } from "../save/storage";
import { PROMPTS } from "./combat";

export interface SavedRun { v: number; G: Game; B: Battle | null }
export interface SaveBundle { legacy: Legacy; run: SavedRun | null }

/** RL1: compressed, RL0: plain (for browsers that cannot compress). Both are base64url. */
const ZIPPED = "RL1:";
const PLAIN = "RL0:";
const MAX_CODE_CHARS = 100_000;
const MAX_DECODED_BYTES = 256 * 1024;

export class SaveCodeError extends Error {}
const damaged = () => new SaveCodeError("The save code is damaged or incomplete. Copy the whole code and try again.");

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(text: string): Uint8Array {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function through(bytes: Uint8Array, stream: GenericTransformStream, maxBytes = Infinity): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as TransformStream<Uint8Array, Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); throw damaged(); }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.byteLength; }
  return out;
}

export async function encodeSave(bundle: SaveBundle): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(bundle));
  if (typeof CompressionStream === "function") {
    try { return ZIPPED + toBase64Url(await through(json, new CompressionStream("deflate-raw"))); } catch { /* use the plain form */ }
  }
  return PLAIN + toBase64Url(json);
}

export async function decodeSave(code: string): Promise<SaveBundle> {
  const text = code.replace(/\s+/g, "");
  if (!text.startsWith(ZIPPED) && !text.startsWith(PLAIN)) {
    throw new SaveCodeError("That isn’t a save code. Save codes start with RL1: or RL0:.");
  }
  if (text.length > MAX_CODE_CHARS) throw damaged();
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(text.slice(4));
    if (text.startsWith(ZIPPED)) {
      if (typeof DecompressionStream !== "function") throw new SaveCodeError("This browser can’t open compressed save codes. Try a newer browser.");
      bytes = await through(bytes, new DecompressionStream("deflate-raw"), MAX_DECODED_BYTES);
    }
  } catch (e) {
    throw e instanceof SaveCodeError ? e : damaged();
  }
  let data: unknown;
  try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw damaged(); }
  return checkBundle(data);
}

/* ---------- checks ---------- */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isRange = (x: unknown, lo: number, hi: number) => isNum(x) && x >= lo && x <= hi;
const isInt = (x: unknown, lo: number, hi: number) => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
const isStr = (x: unknown, max = 1000): x is string => typeof x === "string" && x.length <= max;
const isBool = (x: unknown): x is boolean => typeof x === "boolean";
const wrong = () => new SaveCodeError("This save code is from a different game or a newer version, so it can’t be loaded.");
function need(ok: boolean): void { if (!ok) throw wrong(); }

function checkLegacy(x: unknown): Legacy {
  need(isObj(x));
  const L = x as Obj;
  need(isNum(L.pts) && L.pts >= 0 && isNum(L.best) && isNum(L.runs) && isNum(L.fought) && isObj(L.seen));
  need(Object.values(L.seen as Obj).every(isBool));
  if (L.own !== undefined) {
    const own = L.own, carry = L.carry;
    if (!isGifts(own) || !isGifts(carry)) throw wrong();
    need(carry.every((id) => own.includes(id)) && isInt(L.slots, BOON_SLOTS.base, BOON_SLOTS.most) && carry.length <= (L.slots as number));
  } else {
    // A code made under the first legacy rules: four perks with levels.
    const up = L.up as Obj;
    need(isObj(up) && ["str", "skl", "end", "hoard"].every((k) => up[k] === undefined || isInt(up[k], 0, 3)));
  }
  return soundLegacy(L);
}
/** A list of legacy gifts, each a real one and none twice. */
const isGifts = (x: unknown): x is string[] => Array.isArray(x) && x.every((id) => isStr(id) && id in BOONS) && new Set(x).size === x.length;

const PHASES = ["camp", "battle", "aftermath", "hunt", "finale"];
const LOG_CLASSES = ["", "head", "good", "bad"];

/** Fields an older save may lack, with the value they had before the field existed. */
const olderDefaults = (): Obj => ({ nid: false, eye: false, jarl: false, mid: false, ev: null, lastEv: null, acts: 0, used: [], f: {}, wounds: [] });

/** A saga with every field present and possible. Throws SaveCodeError otherwise. */
function checkGame(x: unknown): Game {
  need(isObj(x));
  const G: Obj = { ...olderDefaults(), ...(x as Obj) };
  need(isStr(G.name, 60) && isInt(G.ch, 0, CH.length - 1) && PHASES.includes(G.phase as string));
  need(isRange(G.str, 1, 50) && isRange(G.skl, 1, 50) && isRange(G.end, 1, 50));
  need(isRange(G.hp, 1, 200) && isRange(G.mor, -50, 150) && isRange(G.rep, -1000, 10000));
  need(isRange(G.silver, 0, 100000) && isInt(G.kills, 0, 10000) && isInt(G.acts, 0, 20));
  need(isInt(G.wp, 0, WEAPONS.length - 1) && isInt(G.ar, 0, ARMOUR.length - 1) && isInt(G.rank, 0, RANKS.length - 1));
  need(isBool(G.nid) && isBool(G.eye) && isBool(G.jarl) && isBool(G.mid));
  need(G.ev === null || (isStr(G.ev) && G.ev in EVENT_BY_ID));
  need(G.lastEv === null || G.lastEv === undefined || isStr(G.lastEv));
  need(Array.isArray(G.wounds) && G.wounds.every((w) => isObj(w) && (w.id as string) in WOUNDS && isNum(w.t)));
  need(isObj(G.gods) && ["odin", "thor", "freyr"].every((k) => isInt((G.gods as Obj)[k], 0, 3)));
  need(isObj(G.f) && Object.values(G.f as Obj).every(isNum));
  need(Array.isArray(G.used) && G.used.every((u) => isStr(u)));
  need(G.boons === undefined || isGifts(G.boons));
  need(G.bg === undefined || (isStr(G.bg) && G.bg in BACKGROUNDS));
  need((G.kit === undefined || isInt(G.kit, 0, CREW_KITS.length - 1)) && [G.healed, G.rings].every((v) => v === undefined || isBool(v)));
  need(G.at === undefined || (isObj(G.at) && Object.values(G.at).every((ch) => isInt(ch, 0, CH.length - 1))));
  need(Array.isArray(G.log) && G.log.length <= 200 && G.log.every((l) => isObj(l) && isStr(l.t, 2000) && LOG_CLASSES.includes(l.c as string)));
  const crew = G.crew as Obj;
  need(isObj(crew) && [crew.L, crew.R].every((side) => Array.isArray(side) && side.length <= 8
    && side.every((c) => isObj(c) && isStr(c.n, 60) && isRange(c.hp, 0, 100) && isRange(c.mx, 1, 100))));
  need((G.loot === undefined || isRange(G.loot, 0, 10000)) && (G.gift === undefined || isRange(G.gift, 0, 10000)));
  const game = { ...G } as unknown as Game;
  game.mor = cl(game.mor, game.boons?.includes("heart") ? BOON_EFFECT.morale : 0, 100);
  delete game.res;
  return game;
}

/** A saga without its battle picks up in camp, just before that fight. */
function backToCamp(game: Game): Game {
  if (game.phase === "battle") { game.phase = "camp"; game.acts = 0; game.ev = null; }
  return game;
}

/** A battle in progress, if every part of it is sound; otherwise null, and the fight starts again. */
function checkBattle(x: unknown): Battle | null {
  if (!isObj(x)) return null;
  const B = x, foes = B.foes;
  const sound = Array.isArray(foes) && foes.length > 0 && foes.length <= 12
    && foes.every((f) => isObj(f) && isStr(f.n, 60) && isNum(f.hp) && isNum(f.mx) && f.mx > 0 && isNum(f.atk) && isNum(f.df)
      && isBool(f.champ) && (f.kind === undefined || (isStr(f.kind) && f.kind in FOE_KINDS)))
    && isInt(B.i, 0, foes.length - 1)
    && [B.sta, B.kills, B.round, B.line, B.prompts].every(isNum)
    && Array.isArray(B.lost) && B.lost.every((n) => isStr(n, 60))
    && [B.broken, B.champKilled, B.opened, B.read].every(isBool)
    && isStr(B.intent) && B.intent in INTENTS
    && (B.shown === undefined || (isStr(B.shown) && B.shown in INTENTS))
    && [B.feint, B.seen].every((v) => v === undefined || isBool(v))
    && (B.prompt === null || B.prompt === undefined || (isStr(B.prompt) && B.prompt in PROMPTS && (B.prompt !== "cover" || isStr(B.pn, 60))))
    && (B.flash === undefined || isStr(B.flash, 200));
  if (!sound) return null;
  return { ...(B as unknown as Battle), shown: (B.shown ?? B.intent) as IntentId, feint: B.feint === true, seen: B.seen === true,
    prompt: (B.prompt ?? null) as string | null, flash: (B.flash ?? "") as string, swing: null };
}

/**
 * The saga kept in this browser, as read from storage. Returns null when it cannot be used.
 * Unlike a save code, a battle in progress is kept when it is sound and was saved by this version.
 */
export function checkLocalRun(x: unknown): SavedRun | null {
  try {
    if (!isObj(x)) return null;
    const G = checkGame(x.G);
    const B = G.phase === "battle" && x.v === SAVE_VERSION ? checkBattle(x.B) : null;
    if (!B) backToCamp(G);
    // A hunt cannot be resumed: back to camp with the action returned.
    if (G.phase === "hunt") { G.phase = "camp"; G.acts++; }
    return { v: SAVE_VERSION, G, B };
  } catch {
    return null;
  }
}

function checkBundle(x: unknown): SaveBundle {
  if (!isObj(x)) throw wrong();
  const legacy = checkLegacy(x.legacy);
  let run: SavedRun | null = null;
  if (x.run !== null && x.run !== undefined) {
    need(isObj(x.run));
    // A code carries no battle: a saga saved mid-battle or mid-hunt picks up in camp.
    const G = backToCamp(checkGame((x.run as Obj).G));
    if (G.phase === "hunt") { G.phase = "camp"; G.acts++; }
    run = { v: SAVE_VERSION, G, B: null };
  }
  return { legacy, run };
}
