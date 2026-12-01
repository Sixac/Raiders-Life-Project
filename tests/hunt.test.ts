/* Hunting minigame: starting a hunt, loosing arrows, rewards, and lethal boar handling. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MemoryStore, useStore } from "../src/save/storage";
import { useRandom } from "../src/core/random";
import { loadLegacy, st } from "../src/core/state";
import { act, loose, newGame } from "../src/core/camp";

function campRaider() {
  newGame("Ketil Ormsson");
  const G = st.G!;
  Object.assign(G, { ev: null, mid: false, acts: 3, mor: 50, silver: 10, rep: 0 });
  return G;
}

beforeEach(() => { useStore(new MemoryStore()); st.interactive = false; loadLegacy(); useRandom(); });
afterEach(() => useRandom());

describe("hunting in camp", () => {
  it("rewards 3 hits with morale, silver and reputation and spends one camp action", () => {
    const G = campRaider();
    act("forage", "hunt");
    expect(G.phase).toBe("hunt");
    expect(st.H?.arrows).toBe(3);
    for (let i = 0; i < 3; i++) {
      st.H!.pos = (st.H!.zone[0] + st.H!.zone[1]) / 2;
      loose();
    }
    expect(st.H).toBeNull();
    expect(G.phase).toBe("camp");
    expect(G.acts).toBe(2);
    expect(G.mor).toBe(62);
    expect(G.silver).toBe(14);
    expect(G.rep).toBe(1);
  });

  it("rewards 1 hit with morale and 2 hits with morale and silver", () => {
    const G1 = campRaider();
    act("forage", "hunt");
    st.H!.pos = st.H!.zone[0]; loose(); // hit
    st.H!.pos = -1; loose();            // miss
    st.H!.pos = -1; loose();            // miss
    expect(G1.mor).toBe(55);
    expect(G1.silver).toBe(10);

    const G2 = campRaider();
    act("forage", "hunt");
    st.H!.pos = st.H!.zone[0]; loose(); // hit
    st.H!.pos = st.H!.zone[0]; loose(); // hit
    st.H!.pos = -1; loose();            // miss
    expect(G2.mor).toBe(58);
    expect(G2.silver).toBe(12);
  });

  it("ends the run cleanly without drawing a mid-camp event if a boar kills you after 0 hits", () => {
    const G = campRaider();
    G.hp = 2;
    G.acts = 2;
    G.mid = true;
    act("forage", "hunt");
    useRandom(() => 0.05); // boar hits (30% chance)
    for (let i = 0; i < 3; i++) { st.H!.pos = -1; loose(); }
    expect(G.phase).toBe("over");
    expect(G.res?.k).toBe("death");
    expect(G.ev).toBeNull();
  });
});
