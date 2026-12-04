import "./styles/main.css";
import { ShipBuilder, ShipManager } from "./applications";
import { MODULE_ID } from "./domain";
import { BuilderGuards } from "./foundry/builder-guards";
import { createApi } from "./integrations";
import { JournalRepository } from "./repository/journal-repository";
import { CommandService } from "./services/command-service";

export const shipRepository = new JournalRepository();
export const commandService = new CommandService(shipRepository);
const builderGuards = new BuilderGuards(shipRepository, commandService);

// Prototypes P0 : uniquement en build de développement ; l'import disparaît du build de production.
const p0 = import.meta.env.MODE === "development" ? await import("./prototypes") : null;

let manager: ShipManager | null = null;
function openShipManager() {
  if (!game.user?.isGM) {
    ui.notifications?.warn(game.i18n?.localize("NSC.Manager.GMOnly") ?? "Réservé au MJ");
    return;
  }
  manager ??= new ShipManager(shipRepository, commandService, openShipBuilder);
  void manager.render({ force: true }).then((app) => app.bringToFront());
}

let builder: ShipBuilder | null = null;
function openShipBuilder(shipId?: string) {
  if (!game.user?.isGM) {
    ui.notifications?.warn(game.i18n?.localize("NSC.Builder.GMOnly") ?? "Réservé au MJ");
    return;
  }
  builder ??= new ShipBuilder(shipRepository, builderGuards);
  void builder.open(shipId);
}

Hooks.once("init", () => {
  console.log("Nexus Ship Command | init");
  p0?.registerP0();
});

// Bouton MJ dans les contrôles de scène (groupe Tokens).
Hooks.on("getSceneControlButtons", (controls) => {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  tools.nscShipManager = {
    name: "nscShipManager",
    title: "NSC.Manager.Open",
    icon: "fa-solid fa-shuttle-space",
    order: Object.keys(tools).length,
    button: true,
    visible: game.user?.isGM ?? false,
    onChange: () => openShipManager()
  } as never;
  tools.nscShipBuilder = {
    name: "nscShipBuilder",
    title: "NSC.Builder.Open",
    icon: "fa-solid fa-compass-drafting",
    order: Object.keys(tools).length,
    button: true,
    visible: game.user?.isGM ?? false,
    onChange: () => openShipBuilder()
  } as never;
});

Hooks.once("ready", async () => {
  await shipRepository.migrate();
  commandService.start();
  if (game.user?.isGM) builderGuards.register();
  const mod = game.modules?.get(MODULE_ID);
  const api = createApi(openShipManager, openShipBuilder);
  if (mod) mod.api = p0 ? { ...api, __p0: p0.createP0() } : api;
  console.log(`Nexus Ship Command | prêt${p0 ? " (prototypes P0 chargés)" : ""}`);
});
