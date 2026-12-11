import { MODULE_ID } from "../domain";
import { t } from "../i18n";

declare global {
  interface SettingConfig {
    "nexus-ship-command.autoOpen": boolean;
    "nexus-ship-command.playerTransfer": boolean;
  }
}

/** Réglages monde validés par HalTorns (2026-12-09) : SC1 ouverture automatique, SC2 transferts. */
export function registerModuleSettings(onTransferChange: () => void) {
  game.settings?.register(MODULE_ID, "autoOpen", {
    name: t("Ouvrir la console quand un vaisseau devient visible"),
    hint: t(
      "Quand le MJ rend un vaisseau visible, sa console s'ouvre automatiquement chez les joueurs."
    ),
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });
  game.settings?.register(MODULE_ID, "playerTransfer", {
    name: t("Les joueurs peuvent transférer la cargaison"),
    hint: t(
      "Autorise les joueurs à déposer des objets de leur fiche dans la cargaison et à les récupérer."
    ),
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: onTransferChange
  });
}

const read = (key: "autoOpen" | "playerTransfer", fallback: boolean): boolean => {
  try {
    return (game.settings?.get(MODULE_ID, key) as boolean | undefined) ?? fallback;
  } catch {
    return fallback;
  }
};
export const autoOpenEnabled = () => read("autoOpen", false);
export const playerTransferAllowed = () => read("playerTransfer", true);

/** Identifiants des vaisseaux devenus visibles entre deux états (SC1). */
export const newlyVisible = (before: ReadonlySet<string>, after: ReadonlySet<string>) =>
  [...after].filter((id) => !before.has(id));
