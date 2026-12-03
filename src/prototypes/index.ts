// Prototypes P0 : jamais dans l'API publique ; chargés seulement par un build de développement.
import { CargoWindow, addToCargo, resolveCargo } from "./cargo";
import { clicks, redraw, registerOverlay } from "./overlay";
import { events, registerPresenceProbe, roomOfToken } from "./presence";
import * as storage from "./storage";

export function registerP0() {
  storage.registerAuthority();
  storage.registerSocketProbe();
  registerPresenceProbe();
  registerOverlay();
}

export const createP0 = () => ({
  storage,
  presence: { roomOfToken, events },
  overlay: { clicks, redraw },
  cargo: { CargoWindow, addToCargo, resolveCargo }
});
