import "./styles/main.css";
import { registerCargoExpanded, ShipConsole } from "./applications";
import { registerFabSettings } from "./applications/fab-settings";
import {
  mountFloatingButton,
  refreshFloatingButton,
  registerButtonPosition,
  resetFloatingButton
} from "./applications/floating-button";
import {
  autoOpenEnabled,
  newlyVisible,
  registerModuleSettings
} from "./applications/module-settings";
import { notifyError } from "./applications/sheet-controls";
import { MODULE_ID } from "./domain";
import { initLanguage, registerLanguageSetting, registerTemplateHelper } from "./i18n";
import { createApi } from "./integrations";
import { JournalRepository } from "./repository/journal-repository";
import { CommandService } from "./services/command-service";

export const shipRepository = new JournalRepository();
export const commandService = new CommandService(shipRepository);
let consoleWindow: ShipConsole | null = null;
function openShipConsole(shipId?: string) {
  consoleWindow ??= new ShipConsole(shipRepository, commandService);
  if (shipId) consoleWindow.selectShip(shipId);
  if (consoleWindow.rendered) {
    if (shipId) void consoleWindow.render().catch(notifyError);
    void consoleWindow
      .maximize()
      .then(() => consoleWindow?.bringToFront())
      .catch(notifyError);
    return;
  }
  void consoleWindow
    .render({ force: true })
    .then((app) => app.bringToFront())
    .catch(notifyError);
}

Hooks.once("i18nInit", initLanguage);

Hooks.once("init", () => {
  registerLanguageSetting();
  registerTemplateHelper();
  registerFabSettings(refreshFloatingButton, resetFloatingButton);
  registerModuleSettings(() => consoleWindow?.refreshIfOpen());
  registerButtonPosition();
  registerCargoExpanded();
});

Hooks.once("ready", async () => {
  await shipRepository.migrate();
  commandService.start();
  const mod = game.modules?.get(MODULE_ID);
  const api = createApi(() => openShipConsole());
  if (mod) mod.api = api;
  mountFloatingButton(() => openShipConsole());
  watchVisibility();
});

/** SC1 : un joueur voit la console s'ouvrir quand le MJ rend un vaisseau visible. */
function watchVisibility() {
  if (game.user?.isGM) return;
  const visibleIds = () =>
    new Set(
      shipRepository
        .list()
        .filter((ship) => ship.visible)
        .map((ship) => ship.id)
    );
  let known = visibleIds();
  shipRepository.onChange(() => {
    const now = visibleIds();
    const appeared = newlyVisible(known, now);
    known = now;
    if (appeared.length && autoOpenEnabled()) openShipConsole(appeared[appeared.length - 1]);
  });
}
