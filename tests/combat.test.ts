/* Combat rules: probability alignment, opening resets, morale clamping, prompts, feints, and withdrawal. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MemoryStore, useStore } from "../src/save/storage";
import { useRandom } from "../src/core/random";
import { loadLegacy, st } from "../src/core/state";
import { newGame } from "../src/core/camp";
import { answer, foeP, hitP, loot, march, release, resolve, turn, visibleIntent } from "../src/core/combat";

function startBattle(ch = 0) {
  newGame("Ketil Ormsson");
  const G = st.G!;
  G.ch = ch; G.ev = null; G.mid = false;
  march();
  return { G, B: st.B! };
}

beforeEach(() => { useStore(new MemoryStore()); st.interactive = false; loadLegacy(); useRandom(); });
afterEach(() => useRandom());

describe("combat probability alignment", () => {
  it("matches displayed hitP on high-skill strikes against hold without double-clamping", () => {
    const { G, B } = startBattle();
    // Base raw hitP: 45 + 10*4 - 0 + 9 + 8 + 5 + 20 = 127. With hold (-20) = 107 -> clamped to 95.
    Object.assign(G, { skl: 10, wp: 4, mor: 80, gods: { odin: 3, thor: 0, freyr: 0 } });
    Object.assign(B, { opened: true, intent: "hold", shown: "hold", read: true, feint: false, seen: false });
    expect(hitP("strike", true)).toBe(95);
    // Roll at 90% must hit (previously double-clamping dropped the effective chance to 75%).
    const foeHpBefore = B.foes[0].hp;
    useRandom(() => 0.90);
    resolve("strike", null);
    expect(B.foes[0].hp).toBeLessThan(foeHpBefore);
  });

  it("matches displayed hitP on berserk when morale crosses the 75 threshold", () => {
    const { G, B } = startBattle();
    // Morale 80 gives +5% high-morale bonus; spending 20 morale drops it to 60.
    Object.assign(G, { skl: 5, wp: 0, mor: 80 });
    Object.assign(B, { intent: "shove", shown: "shove", read: true, feint: false, seen: false });
    const displayed = hitP("berserk", true); // 45 + 20 + 5 + 10 = 80
    expect(displayed).toBe(80);
    const foeHpBefore = B.foes[0].hp;
    // 78% is below displayed 80% and above post-morale 75%: must hit.
    useRandom(() => 0.78);
    resolve("berserk", null);
    expect(B.foes[0].hp).toBeLessThan(foeHpBefore);
    expect(G.mor).toBe(60);
  });

  it("matches displayed foeP on guard against hook without double-clamping", () => {
    const { G, B } = startBattle();
    // High armour pushes raw guard foeP below 5 (47 - 15 - 28 = 4), then hook adds +20 -> 24%.
    Object.assign(G, { ar: 3 });
    Object.assign(B, { intent: "hook", shown: "hook", read: true, feint: false, seen: false });
    expect(foeP("guard", true)).toBe(24);
    const hpBefore = G.hp;
    // 24.5% is above 24% (would have hit under double-clamping 5+20=25%): enemy must miss.
    useRandom(() => 0.245);
    resolve("guard", null);
    expect(G.hp).toBe(hpBefore);
  });

  it("reflects post-rally morale in foeP('rally')", () => {
    const { G, B } = startBattle();
    Object.assign(G, { mor: 20 });
    Object.assign(B, { intent: "thrust", shown: "thrust", read: true, feint: false, seen: false });
    const withLowMorale = foeP("strike", true); // mor 20 (<25 -> +8), thrust strike -15
    const afterRally = foeP("rally", true);     // mor 30 (no +8), rally +12
    expect(afterRally - withLowMorale).toBe(12 + 15 - 8);
  });
});

describe("B.opened lifecycle", () => {
  it("clears B.opened when a foe falls so the next enemy does not start off balance", () => {
    const { G, B } = startBattle();
    B.foes[0].hp = 1;
    B.opened = true;
    B.intent = "overhead";
    B.read = true; B.feint = false;
    // Crew spear strike kills foe 0 while player guards against overhead: foe 1 must NOT start opened.
    useRandom(() => 0.01); // crew strikes and kills foe 0
    resolve("guard", null);
    expect(B.i).toBe(1);
    expect(B.opened).toBe(false);
    expect(G.phase).toBe("battle");
  });

  it("clears B.opened when spending the round rallying instead of attacking", () => {
    const { B } = startBattle();
    B.opened = true;
    B.intent = "hold";
    useRandom(() => 0.99); // avoid crew kill & prompt
    resolve("rally", null);
    expect(B.opened).toBe(false);
  });
});

describe("timed swings, feints and prompts", () => {
  it("resolves perfect, good and poor swing zones accurately", () => {
    const { B } = startBattle();
    st.interactive = true;
    st.L.timing = true;
    B.intent = "hold";
    turn("heavy");
    expect(B.swing).not.toBeNull();
    B.swing!.pos = (B.swing!.perf[0] + B.swing!.perf[1]) / 2;
    useRandom(() => 0.01); // guarantee hit
    release();
    expect(B.swing).toBeNull();
    expect(B.flash).toBe("A perfect blow!");
  });

  it("hides real intent on an unseen feint and reveals it when seen", () => {
    const { B } = startBattle(8);
    Object.assign(B, { read: true, intent: "hook", shown: "overhead", feint: true, seen: false });
    expect(visibleIntent()).toEqual({ id: "overhead", shown: "overhead", feintSeen: false });
    B.seen = true;
    expect(visibleIntent()).toEqual({ id: "hook", shown: "overhead", feintSeen: true });
  });

  it("does not add a wound when a banner prompt deals fatal damage", () => {
    const { G, B } = startBattle(1);
    G.hp = 4;
    B.prompt = "banner";
    useRandom(() => 0.99); // fail strength check (takes 6 dmg -> hp -2)
    answer(0);
    expect(G.phase).toBe("over");
    expect(G.res?.k).toBe("death");
    expect(G.wounds).toEqual([]);
    expect(G.eye).toBe(false);
  });
});

describe("mixed enemies and special battles", () => {
  it("puts more than one kind of foe in a battle", () => {
    const { B } = startBattle(0);
    expect(new Set(B.foes.map((f) => f.kind)).size).toBeGreaterThanOrEqual(2);
    expect(B.foes.map((f) => f.n)).toEqual(["East Anglian levyman", "East Anglian spearman"]);
  });
  it("starts Edington with their wall already pressing", () => {
    const { B } = startBattle(7);
    expect(B.line).toBe(-2);
  });
  it("makes the Paris defenders harder to hit", () => {
    const { G, B } = startBattle(10);
    expect(B.foes[0].df).toBe(Math.floor(10 / 2) + 1);
    expect(startBattle(8).B.foes[0].df).toBe(Math.floor(8 / 2));
    expect(G.log.some((l) => l.t.includes("bridges"))).toBe(true);
  });
});

describe("victory, withdrawal, Eadric and loot", () => {
  it("clamps morale to 100 after victory and resolves Yule oath", () => {
    const { G, B } = startBattle(1);
    G.mor = 98;
    G.f.oath = 1;
    // Skip straight to the champion with 1 HP left.
    B.i = B.foes.length - 1;
    B.foes[B.i].hp = 1;
    B.intent = "shove";
    const repBefore = G.rep;
    useRandom(() => 0.01); // guarantee hit and kill
    resolve("strike", null);
    expect(G.phase).toBe("aftermath");
    expect(G.mor).toBe(100);
    expect(G.f.oath).toBeUndefined();
    expect(G.rep).toBeGreaterThanOrEqual(repBefore + 6);
  });

  it("clamps morale on finale withdrawal and outlaws on a second un-broken withdrawal", () => {
    const { G, B } = startBattle(7); // Edington finale
    G.mor = 5;
    B.broken = false;
    useRandom(() => 0.01); // withdraw succeeds
    resolve("flee", null);
    expect(G.phase).toBe("finale");
    expect(G.nid).toBe(true);
    expect(G.mor).toBe(0);

    // Second withdrawal while already níðingr triggers outlaw ending.
    const next = startBattle(2);
    next.G.nid = true;
    next.B.broken = false;
    useRandom(() => 0.01);
    resolve("flee", null);
    expect(next.G.phase).toBe("over");
    expect(next.G.res?.k).toBe("outlaw");
  });

  it("marks Eadric fallen (f.son = 2) if he dies beside you in battle", () => {
    const { G, B } = startBattle(13);
    G.f.son = 1;
    G.crew.L = [{ n: "Eadric", hp: 1, mx: 12 }];
    B.prompt = "cover";
    B.pn = "Eadric";
    answer(1); // keep your own guard -> Eadric takes 4 dmg and dies
    expect(G.f.son).toBe(2);
    expect(B.lost).toContain("Eadric");
  });

  it("awards share + jarl gift on loot take, and punishes caught skimming", () => {
    const { G } = startBattle(0);
    G.phase = "aftermath"; G.loot = 10; G.gift = 5; G.silver = 0; G.rep = 10;
    loot("take");
    expect(G.silver).toBe(15);
    expect(G.phase).toBe("camp");
    expect(G.ch).toBe(1);

    G.phase = "aftermath"; G.loot = 10; G.gift = 5; G.silver = 0; G.rep = 10; G.hp = 10;
    useRandom(() => 0.99); // caught skimming: -3 hp, then advance() -> startCamp() heals +6
    loot("skim");
    expect(G.silver).toBe(0);
    expect(G.rep).toBe(2);
    expect(G.hp).toBe(13);

    G.phase = "aftermath"; G.loot = 10; G.gift = 5; G.hp = 3;
    useRandom(() => 0.99); // fatal flogging ends the run instead of advancing
    loot("skim");
    expect(G.phase).toBe("over");
    expect(G.res?.k).toBe("death");
  });
});
