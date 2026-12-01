/* The moving markers for the hunt and for timed swings. Only the browser runs this. */
import { st } from "../core/state";
import { huntSpeed } from "../core/camp";
import { swingSpeed } from "../core/combat";
import { isPhone } from "./layout";
import { ui } from "./ui-state";

let raf = 0;
let running: "" | "hunt" | "swing" = "";
let marker: HTMLElement | null = null;
const reducedMq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
const reduced = () => !!reducedMq?.matches;

/** Start or stop the animation loop to match the current state. Called after every render. */
export function syncMotion(): void {
  const visible = !ui.help && (!isPhone() || ui.tab === "saga");
  const want = !visible ? "" : st.H && st.G?.phase === "hunt" ? "hunt" : st.B?.swing ? "swing" : "";
  marker = document.getElementById("marker");
  if (want === running) return;
  cancelAnimationFrame(raf);
  if (!want) {
    if (st.H) st.H.t = 0;
    if (st.B?.swing) st.B.swing.t = 0;
  }
  running = want;
  if (want) raf = requestAnimationFrame(loop);
}

function loop(ts: number): void {
  const o = running === "hunt" ? st.H : st.B?.swing;
  if (!o) { running = ""; return; }
  const speed = (running === "hunt" ? huntSpeed() : swingSpeed(st.B!.swing!.a)) * (reduced() ? 0.5 : 1);
  const dt = o.t ? Math.min(50, ts - o.t) / 1000 : 0;
  o.t = ts;
  o.pos += o.dir * speed * dt;
  if (o.pos >= 100) { o.pos = 100; o.dir = -1; }
  if (o.pos <= 0) { o.pos = 0; o.dir = 1; }
  if (!marker || !marker.isConnected) marker = document.getElementById("marker");
  if (marker) marker.style.transform = `translateX(${o.pos}%)`;
  raf = requestAnimationFrame(loop);
}
