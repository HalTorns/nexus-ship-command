import "./styles/main.css";
import { MODULE_ID } from "./domain";
import { createApi } from "./integrations";

// Prototypes P0 : uniquement en build de développement ; l'import disparaît du build de production.
const p0 = import.meta.env.MODE === "development" ? await import("./prototypes") : null;

Hooks.once("init", () => {
  console.log("Nexus Ship Command | init");
  p0?.registerP0();
});

Hooks.once("ready", () => {
  const mod = game.modules?.get(MODULE_ID);
  if (mod) mod.api = p0 ? { ...createApi(), __p0: p0.createP0() } : createApi();
  console.log(`Nexus Ship Command | prêt${p0 ? " (prototypes P0 chargés)" : ""}`);
});
