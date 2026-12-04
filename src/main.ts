import "./styles/main.css";
import { registerCargoExpanded, ShipConsole } from "./applications";
import { mountFloatingButton, registerButtonPosition } from "./applications/floating-button";
import { notifyError } from "./applications/sheet-controls";
import { MODULE_ID } from "./domain";
import { createApi } from "./integrations";
import { JournalRepository } from "./repository/journal-repository";
import { CommandService } from "./services/command-service";

export const shipRepository = new JournalRepository();
export const commandService = new CommandService(shipRepository);
let consoleWindow: ShipConsole | null = null;
function openShipConsole() {
  consoleWindow ??= new ShipConsole(shipRepository, commandService);
  if (consoleWindow.rendered) {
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

Hooks.once("init", registerButtonPosition);
Hooks.once("init", registerCargoExpanded);

Hooks.once("ready", async () => {
  await shipRepository.migrate();
  commandService.start();
  const mod = game.modules?.get(MODULE_ID);
  const api = createApi(openShipConsole);
  if (mod) mod.api = api;
  mountFloatingButton(openShipConsole);
});
