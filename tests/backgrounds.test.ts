/* Callings chosen at the start of a run. */
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryStore, useStore } from "../src/save/storage";
import { loadLegacy, maxhp, st } from "../src/core/state";
import { newGame } from "../src/core/camp";
import { BACKGROUNDS } from "../src/content/tables";

beforeEach(() => { useStore(new MemoryStore()); st.interactive = false; loadLegacy(); });

describe("backgrounds", () => {
  it("leaves the old start when none is chosen, so older tests and saves stay as they were", () => {
    newGame("Ketil Ormsson");
    expect([st.G!.str, st.G!.skl, st.G!.end]).toEqual([3, 3, 3]);
    expect(st.G!.bg).toBeUndefined();
  });
  it("lifts the matching starting stat and records the calling", () => {
    newGame("Ketil Ormsson", "hunter");
    expect(st.G!.skl).toBe(3 + (BACKGROUNDS.hunter.skl ?? 0));
    expect(st.G!.bg).toBe("hunter");
    newGame("Ketil Ormsson", "brawler");
    expect(st.G!.str).toBe(4);
    newGame("Ketil Ormsson", "farmer");
    expect(st.G!.end).toBe(4);
    expect(st.G!.hp).toBe(maxhp());
  });
  it("stacks with a carried legacy gift of the same kind", () => {
    Object.assign(st.L, { own: ["skl"], carry: ["skl"] });
    newGame("Ketil Ormsson", "hunter");
    expect(st.G!.skl).toBe(5);
  });
});
