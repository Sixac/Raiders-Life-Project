/* Browser entry point. A desktop build can call useStore(...) here before loadLegacy(). */
import "./ui/fonts.css";
import "./ui/styles.css";
import { loadLegacy, st } from "./core/state";
import { bindInput } from "./ui/actions";
import { render } from "./ui/render";
import { freshUiName } from "./ui/ui-state";
import { watchLayout } from "./ui/layout";
import { registerOffline } from "./ui/offline";

st.interactive = true;
loadLegacy();
freshUiName();
bindInput();
watchLayout(render);
registerOffline();
render();
