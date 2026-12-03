import "./styles/main.css";
import { MODULE_ID } from "./domain";
import { createApi } from "./integrations";

Hooks.once("init", () => {
  console.log("Nexus Ship Command | init");
});

Hooks.once("ready", () => {
  const mod = game.modules?.get(MODULE_ID);
  if (mod) mod.api = createApi();
  console.log("Nexus Ship Command | prêt");
});
