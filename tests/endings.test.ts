/* Endings, scoring, skald verse, crossing the sea, and life/wounds/promotion helpers. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MemoryStore, useStore } from "../src/save/storage";
import { useRandom } from "../src/core/random";
import { crewAll, loadLegacy, maxhp, st } from "../src/core/state";
import { crossSea, newGame } from "../src/core/camp";
import { ending, ENDINGS, finish, fordBonus, scoreParts } from "../src/core/endings";
import { addWound, fix, promote, refillCrew } from "../src/core/life";
import { EDINGTON, RANKS } from "../src/content/tables";

beforeEach(() => { useStore(new MemoryStore()); st.interactive = false; loadLegacy(); useRandom(); newGame("Ketil Ormsson"); });
afterEach(() => useRandom());

describe("endings and scoring", () => {
  it("computes score parts, ford bonus only at Edington, and legacy points", () => {
    const G = st.G!;
    Object.assign(G, { ch: EDINGTON, kills: 10, rep: 50, silver: 40, rank: 2, phase: "finale", f: { ford: 1 } });
    expect(fordBonus("danelaw")).toBe(10);
    expect(fordBonus("death")).toBe(0);
    const partsSum = scoreParts().reduce((sum, [, v]) => sum + v, 0);
    const expectedBonus = ENDINGS.danelaw.bonus() + 10;
    ending("danelaw");
    expect(G.phase).toBe("over");
    expect(G.res?.total).toBe(partsSum + expectedBonus);
    expect(G.res?.pts).toBe(Math.floor((partsSum + expectedBonus) / 5));
    expect(G.res?.text).toContain("Wulfstan kept his word");
    expect(G.res?.verse).toHaveLength(4);
  });

  it("mentions a living son in the baptism ending, but not a son who fell in battle", () => {
    const G = st.G!;
    Object.assign(G, { ch: 15, phase: "finale", f: { promise: 1, son: 1 } });
    expect(ENDINGS.baptism.d()).toContain("Your son learns to plough");
    G.f.son = 2; // Eadric fell in battle
    expect(ENDINGS.baptism.d()).not.toContain("Your son learns to plough");
  });

  it("omits the skald's verse for deserters, outlaws, or low-reputation raiders", () => {
    const G = st.G!;
    G.rep = 5;
    finish("death");
    expect(G.res?.verse).toBeNull();
    newGame("Ketil Ormsson");
    st.G!.rep = 50;
    finish("desert");
    expect(st.G!.res?.verse).toBeNull();
  });

  it("advances to chapter 8 when crossing the sea after Edington", () => {
    const G = st.G!;
    Object.assign(G, { ch: EDINGTON, phase: "finale", mor: 60 });
    crossSea();
    expect(G.ch).toBe(EDINGTON + 1);
    expect(G.phase).toBe("camp");
  });
});

describe("life, wounds, crew and promotion", () => {
  it("stacks repeated named wounds instead of duplicating entries", () => {
    const G = st.G!;
    addWound("arm");
    const initial = G.wounds[0].t;
    addWound("arm");
    expect(G.wounds).toHaveLength(1);
    expect(G.wounds[0].t).toBe(initial + 1);
  });

  it("promotes across ranks once reputation and kills meet thresholds, unless níðingr", () => {
    const G = st.G!;
    Object.assign(G, { rep: RANKS[2].rep, kills: RANKS[2].kills, nid: true });
    promote();
    expect(G.rank).toBe(0);
    G.nid = false;
    promote();
    expect(G.rank).toBe(2);
  });

  it("refills crew up to three per side for a hersir and heals survivors", () => {
    const G = st.G!;
    G.rank = 4;
    G.crew.L[0].hp = 3;
    G.crew.R = [];
    refillCrew();
    expect(G.crew.L).toHaveLength(3);
    expect(G.crew.R).toHaveLength(3);
    expect(crewAll().every((c) => c.hp === c.mx)).toBe(true);
  });

  it("clamps health, morale, and silver and triggers death when hp <= 0", () => {
    const G = st.G!;
    G.hp = maxhp() + 20; G.mor = 150; G.silver = -10;
    expect(fix()).toBe(false);
    expect(G.hp).toBe(maxhp());
    expect(G.mor).toBe(100);
    expect(G.silver).toBe(0);
    G.hp = 0;
    expect(fix()).toBe(true);
    expect(G.phase).toBe("over");
    expect(G.res?.k).toBe("death");
  });
});
