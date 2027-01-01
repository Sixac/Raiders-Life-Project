/* Shared types for game state and content. */

export type Stat = "str" | "skl" | "end";
export type GodId = "odin" | "thor" | "freyr";
export type WoundId = "arm" | "head" | "ribs" | "gash";
export type EndingId = "baptism" | "sail" | "danelaw" | "north" | "desert" | "death" | "outlaw";
export type Phase = "camp" | "battle" | "aftermath" | "hunt" | "finale" | "over";
export type IntentId = "overhead" | "thrust" | "hook" | "hold" | "shove" | "charge";
/** How an enemy fights; see FOE_KINDS in content/tables.ts. */
export type FoeKind = "levy" | "spear" | "axe" | "rider" | "elite";
export type Action = "strike" | "heavy" | "berserk" | "rally" | "guard" | "bash" | "flee";
export type Quality = "perfect" | "good" | "poor" | null;
/** Legacy gifts: bought with legacy points, kept for every raider after. See BOONS in content/tables.ts. */
export type BoonId = "str" | "skl" | "end" | "hoard" | "spear" | "jerkin" | "herbs" | "lungs" | "wolf" | "heart";
/** A calling chosen at the start of a run; see BACKGROUNDS in content/tables.ts. */
export type BackgroundId = "hunter" | "brawler" | "farmer";
export type Layout = "auto" | "phone" | "desktop";
export type Theme = "system" | "light" | "dark";
export type LogClass = "" | "head" | "good" | "bad";

export interface Crew { n: string; hp: number; mx: number }
export interface LogLine { t: string; c: LogClass }
export interface Wound { id: WoundId; t: number }

export interface RunResult {
  k: EndingId;
  parts: [string, number][];
  bonus: number;
  total: number;
  pts: number;
  text: string;
  verse: string[] | null;
}

/** One raider's run. Saved as-is, so keep it plain data. */
export interface Game {
  name: string;
  ch: number;
  str: number; skl: number; end: number;
  hp: number; mor: number; rep: number; silver: number;
  wp: number; ar: number;
  kills: number; rank: number;
  nid: boolean;
  wounds: Wound[];
  eye: boolean;
  gods: Record<GodId, number>;
  /** Story flags set by events, e.g. rival, wife, thegn, ford, oath, son. */
  f: Record<string, number>;
  used: string[];
  /** The chapter in which each event was met, so a story can pick up again some chapters later. */
  at?: Record<string, number>;
  log: LogLine[];
  crew: { L: Crew[]; R: Crew[] };
  phase: Phase;
  acts: number;
  jarl: boolean;
  ev: string | null;
  mid: boolean;
  lastEv: string | null;
  /** How well a captain has kitted out the men beside him (a step in CREW_KITS). */
  kit?: number;
  /** The healer has been paid this camp; rings have been given for the coming battle. */
  healed?: boolean;
  rings?: boolean;
  /** The legacy gifts this raider carries. */
  boons?: BoonId[];
  /** The calling chosen when this saga began. Older saves may lack it. */
  bg?: BackgroundId;
  /** Hoard share and jarl's gift waiting on the after-battle screen. */
  loot?: number;
  gift?: number;
  res?: RunResult;
}

export interface Foe { n: string; hp: number; mx: number; atk: number; df: number; champ: boolean; kind: FoeKind }

export interface Swing {
  a: Action;
  pos: number; dir: 1 | -1; t: number;
  zone: [number, number];
  perf: [number, number];
}

export interface Battle {
  foes: Foe[];
  i: number;
  sta: number;
  kills: number;
  lost: string[];
  broken: boolean;
  round: number;
  champKilled: boolean;
  /** Push of the walls, -5 (ours breaks) to +5 (theirs breaks). */
  line: number;
  opened: boolean;
  /** His real next move. */
  intent: IntentId;
  /** Whether you can read him at all this round. */
  read: boolean;
  /** The move he shows you: the real one, or a different one when he feints. */
  shown: IntentId;
  feint: boolean;
  /** Whether you saw through the feint. */
  seen: boolean;
  prompt: string | null;
  prompts: number;
  swing: Swing | null;
  flash: string;
  pn?: string;
}

export interface Hunt {
  arrows: number; hits: number;
  pos: number; dir: 1 | -1; t: number;
  zone: [number, number];
  msg: string;
}

/** Persists across runs. */
export interface Legacy {
  pts: number;
  /** Gifts bought with legacy points (kept for good), and the ones the next raider will carry. */
  own: BoonId[];
  carry: BoonId[];
  /** How many gifts one raider can carry. */
  slots: number;
  seen: Record<string, boolean>;
  best: number;
  runs: number;
  fought: number;
  timing: boolean;
  /** Screen layout: automatic switches to the phone layout on narrow screens. */
  layout: Layout;
  /** Colour scheme: system follows the device preference. */
  theme: Theme;
}

/* ---------- content ---------- */

export type MoodId = "dawn" | "day" | "grey" | "winter" | "dusk" | "night" | "storm";
export type SceneProp = [string, ...(string | number)[]];
export interface SceneSpec {
  mood: MoodId;
  water?: { y: number; kind: "sea" | "river" | "marsh" };
  ground: "hills" | "ridge" | "flat" | "cliff";
  props: SceneProp[];
}
export interface Chapter {
  year: number;
  place: string;
  title: string;
  text: string;
  /** [regular foe, champion]. Written as they read mid-sentence ("the thegn’s hearth-guard"). */
  /** One name per foe, in the order they step up. The last is the champion from chapter 1 on. */
  foes: string[];
  foeCount: number;
  /** How each foe fights, in the same order as `foes`. */
  foeKinds: FoeKind[];
  /** A special rule for this battle, shown when the shield-wall forms. */
  rule?: string;
  map: { x: number; y: number; lx: number; ly: number; anchor: "start" | "middle" | "end" };
  alt: string;
  scene: SceneSpec;
}

/** Conditions for an event or an option. All given fields must hold. */
export interface Cond {
  flags?: Record<string, number>;
  notFlags?: string[];
  minAge?: number;
  minKills?: number;
  maxWeapon?: number;
  minSilver?: number;
  nid?: boolean;
  /** Years since that event was met, from the chapter years. Used so a child is grown before he is asked to fight. */
  minYearsSince?: { event: string; years: number };
}

/** What happens when an option resolves. Text may use {lost}, {god}, {crewFirst}, {name}. */
export interface Outcome {
  text: string;
  rep?: number; mor?: number; hp?: number; silver?: number;
  str?: number; skl?: number; end?: number;
  /** Lose this fraction of your silver; the amount fills {lost}. */
  silverLoss?: number;
  /** Set flags; null removes one. */
  flags?: Record<string, number | null>;
  wound?: WoundId | "random";
  woundChance?: number;
  addCrew?: { name: string; hp: number; place: "leftFront" | "shortSide" };
  weapon?: number;
  favour?: "random";
  /** End the run with this ending. */
  endRun?: EndingId;
}

export interface EventOption {
  label: string;
  /** The option is shown but disabled unless this holds. */
  requires?: Cond;
  /** Silver paid up front. Also implies requires.minSilver. */
  pay?: number;
  /** A stat check; the odds are shown on the button. "fight" averages strength and skill. */
  check?: { stat: Stat | "fight"; diff: number };
  /** A plain percentage roll (not shown). */
  chance?: number;
  /** A deterministic branch: pass if this holds. */
  test?: Cond;
  pass: Outcome;
  fail?: Outcome;
}

export interface GameEvent {
  id: string;
  /** Inclusive chapter range, counting from 0. */
  chapters?: [number, number];
  minRank?: number;
  /** Priority events are drawn before any others when eligible. */
  priority?: boolean;
  repeatable?: boolean;
  when?: Cond;
  /** The next step of a story: it can only come once that event has been met, at least `gap` chapters earlier (1 if not given). */
  after?: string;
  gap?: number;
  /** How strongly this event is favoured over the others that could come. By default, the fewer chapters it belongs to, the more. */
  weight?: number;
  text: string;
  options: EventOption[];
}
