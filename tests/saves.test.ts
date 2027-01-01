/* Failed writes, exporting the saga still in memory, and not overwriting another tab. */
import { beforeEach, describe, expect, it } from "vitest";
import { KEYS, MemoryStore, SAVE_VERSION, rememberSaves, savesMoved, store, useStore } from "../src/save/storage";
import { keepLegacy, loadLegacy, runInMemory, saveRun, st } from "../src/core/state";
import { newGame } from "../src/core/camp";
import { encodeSave, decodeSave } from "../src/core/savecode";

beforeEach(() => {
  useStore(new MemoryStore());
  st.interactive = false;
  st.saveFailed = false;
  st.storageClash = false;
  st.heldRun = null;
  loadLegacy();
  newGame("Ketil Ormsson");
});

describe("save failures", () => {
  it("reports a failed write and keeps the saga in memory for export", async () => {
    (store as MemoryStore).fail = true;
    expect(saveRun()).toBe(false);
    expect(st.saveFailed).toBe(true);
    expect(st.heldRun?.G.name).toBe("Ketil Ormsson");
    expect(store.load(KEYS.run)).toBeNull();
    const code = await encodeSave({ legacy: st.L, run: runInMemory() });
    expect((await decodeSave(code)).run?.G.name).toBe("Ketil Ormsson");
  });
  it("clears the held saga once a write succeeds", () => {
    (store as MemoryStore).fail = true;
    saveRun();
    (store as MemoryStore).fail = false;
    expect(saveRun()).toBe(true);
    expect(st.heldRun).toBeNull();
    expect(store.load<{ G: { name: string } }>(KEYS.run)?.G.name).toBe("Ketil Ormsson");
  });
  it("reports a failed legacy write", () => {
    (store as MemoryStore).fail = true;
    expect(keepLegacy()).toBe(false);
    expect(st.saveFailed).toBe(true);
  });
});

describe("another tab's write", () => {
  it("notices when storage no longer matches what this tab last saw", () => {
    saveRun();
    rememberSaves();
    expect(savesMoved()).toBe(false);
    store.save(KEYS.run, { v: SAVE_VERSION, G: { ...st.G!, name: "Other Tab" }, B: null });
    expect(savesMoved()).toBe(true);
  });
  it("refuses to overwrite a newer saga from another tab", () => {
    saveRun();
    store.save(KEYS.run, { v: SAVE_VERSION, G: { ...st.G!, name: "Other Tab", silver: 99 }, B: null });
    expect(saveRun()).toBe(false);
    expect(st.storageClash).toBe(true);
    expect(store.load<{ G: { name: string; silver: number } }>(KEYS.run)?.G.name).toBe("Other Tab");
    expect(store.load<{ G: { silver: number } }>(KEYS.run)?.G.silver).toBe(99);
  });
  it("refuses to overwrite newer legacy points from another tab", () => {
    keepLegacy();
    store.save(KEYS.legacy, { ...st.L, pts: 80 });
    st.L.pts = 10;
    expect(keepLegacy()).toBe(false);
    expect(st.storageClash).toBe(true);
    expect(store.load<{ pts: number }>(KEYS.legacy)?.pts).toBe(80);
  });
});
