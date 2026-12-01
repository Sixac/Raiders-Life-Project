/* Chooses between the desktop and phone layouts, and applies the colour scheme. */
import type { Layout, Theme } from "../types";
import { st } from "../core/state";

/** The automatic setting uses the phone layout on narrow screens, and on short ones (a phone held sideways). */
const PHONE_QUERY = "(max-width: 720px), (max-height: 480px)";
const mq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia(PHONE_QUERY) : null;

export const isPhone = () => st.L.layout === "phone" || (st.L.layout !== "desktop" && !!mq?.matches);

/** Re-render when the screen crosses the phone width, e.g. when a phone is rotated. */
export function watchLayout(onChange: () => void): void {
  mq?.addEventListener?.("change", () => { if (st.L.layout === "auto") onChange(); });
}

export const LAYOUTS: Layout[] = ["auto", "phone", "desktop"];
export const LAYOUT_NAMES: Record<Layout, string> = { auto: "automatic", phone: "phone", desktop: "desktop" };
export const LAYOUT_NOTES: Record<Layout, string> = {
  auto: "phone layout on small screens",
  phone: "big buttons, tabs at the bottom",
  desktop: "everything on one page",
};

export const THEMES: Theme[] = ["system", "light", "dark"];
export const THEME_NAMES: Record<Theme, string> = { system: "system", light: "light", dark: "dark" };
export const THEME_NOTES: Record<Theme, string> = {
  system: "matches your device",
  light: "parchment and slate",
  dark: "night camp",
};

/** Apply the chosen theme to the root element so styles.css picks up data-theme. */
export function applyTheme(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (st.L.theme === "system") delete root.dataset.theme;
  else root.dataset.theme = st.L.theme;
}
