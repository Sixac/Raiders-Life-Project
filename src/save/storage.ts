/**
 * The save layer. Everything the game persists goes through `store`, so a
 * desktop build only has to provide another SaveStore (for example one that
 * writes JSON files through Tauri) and call useStore() at startup.
 */
export interface SaveStore {
  load<T>(key: string): T | null;
  /** Writes the value. Returns false when the write did not stick (full, blocked, or unavailable). */
  save(key: string, value: unknown): boolean;
  remove(key: string): void;
  /** The raw text stored under this key, or null. Used to notice another tab's write. */
  peek(key: string): string | null;
}

/** Browser storage. Fails quietly where storage is blocked (private windows, sandboxes). */
export class BrowserStore implements SaveStore {
  load<T>(key: string): T | null {
    try { return JSON.parse(localStorage.getItem(key) || "null") as T | null; } catch { return null; }
  }
  save(key: string, value: unknown): boolean {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
  remove(key: string): void {
    try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
  }
  peek(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }
}

/** In-memory storage for tests and simulations. */
export class MemoryStore implements SaveStore {
  private data = new Map<string, string>();
  /** When true, every write fails, as a full or blocked browser store would. */
  fail = false;
  load<T>(key: string): T | null { const v = this.data.get(key); return v ? (JSON.parse(v) as T) : null; }
  save(key: string, value: unknown): boolean {
    if (this.fail) return false;
    this.data.set(key, JSON.stringify(value));
    return true;
  }
  remove(key: string): void { this.data.delete(key); }
  peek(key: string): string | null { return this.data.get(key) ?? null; }
}

export let store: SaveStore = typeof localStorage !== "undefined" ? new BrowserStore() : new MemoryStore();
export function useStore(s: SaveStore): void { store = s; seen.legacy = undefined; seen.run = undefined; }

/**
 * The keys are unchanged from the single-file game, so existing saves keep working. The version goes up
 * when a battle in progress can no longer be resumed; such a save picks up in camp before that battle.
 */
export const KEYS = { legacy: "raider-legacy", run: "raider-run" } as const;
export const SAVE_VERSION = 4;

/** Last raw text this tab loaded or wrote, so a later write can tell if another tab moved first. */
const seen: { legacy: string | null | undefined; run: string | null | undefined } = { legacy: undefined, run: undefined };

const slot = (key: string): "legacy" | "run" | null =>
  key === KEYS.legacy ? "legacy" : key === KEYS.run ? "run" : null;

/** Record what this tab currently believes is in storage. */
export function rememberSaves(): void {
  seen.legacy = store.peek(KEYS.legacy);
  seen.run = store.peek(KEYS.run);
}

/** True when storage no longer matches what this tab last loaded or wrote. */
export function savesMoved(): boolean {
  if (seen.legacy === undefined && seen.run === undefined) rememberSaves();
  return store.peek(KEYS.legacy) !== seen.legacy || store.peek(KEYS.run) !== seen.run;
}

/** After a successful write or remove of one of our keys, remember the new text. */
export function noteSave(key: string): void {
  const s = slot(key);
  if (s) seen[s] = store.peek(key);
}
