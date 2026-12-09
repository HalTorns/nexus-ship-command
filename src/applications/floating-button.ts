import { MODULE_ID } from "../domain";
import { t } from "../i18n";
import { fabSizePx, fabVisible } from "./fab-settings";
import { notifyError } from "./sheet-controls";

type Position = { left: number; top: number };
type Positions = Partial<Record<string, Position>>;
const SETTING = "buttonPosition";
const DRAG_THRESHOLD = 4;

declare global {
  interface SettingConfig {
    "nexus-ship-command.buttonPosition": Positions;
  }
}

export function registerButtonPosition() {
  game.settings?.register(MODULE_ID, SETTING, {
    scope: "client",
    config: false,
    type: Object,
    default: {}
  });
}

let current: HTMLButtonElement | null = null;
let remount: (() => void) | null = null;

/** Réglages « Afficher » / « Taille » : reconstruit le bouton. */
export const refreshFloatingButton = () => remount?.();

/** « Réinitialiser la position » : oublie la position mémorisée et replace le bouton. */
export function resetFloatingButton() {
  const userId = game.user?.id;
  if (userId && game.settings) {
    const positions = { ...game.settings.get(MODULE_ID, SETTING) };
    delete positions[userId];
    void game.settings.set(MODULE_ID, SETTING, positions).then(refreshFloatingButton, notifyError);
  } else refreshFloatingButton();
}

export function mountFloatingButton(openConsole: () => void) {
  remount = () => mountFloatingButton(openConsole);
  current?.remove();
  current = null;
  if (!fabVisible()) return;
  const LABEL = t("Ouvrir la console du vaisseau");
  const userId = game.user?.id;
  const button = document.createElement("button");
  current = button;
  const size = fabSizePx();
  button.style.width = `${size}px`;
  button.style.height = `${size}px`;
  button.style.fontSize = `${Math.round(size * 0.47)}px`;
  button.type = "button";
  button.className = "nsc nsc-fab";
  button.setAttribute("aria-label", LABEL);
  button.dataset.tooltip = LABEL;
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-shuttle-space";
  icon.setAttribute("aria-hidden", "true");
  button.append(icon);
  document.body.append(button);

  const stored = userId ? game.settings?.get(MODULE_ID, SETTING)?.[userId] : undefined;
  // Défaut : à droite de la barre de macros, une zone libre de l'interface native.
  const hotbar = document.querySelector("#hotbar")?.getBoundingClientRect();
  let position =
    stored && stored.left >= 0 && stored.top >= 0
      ? stored
      : hotbar
        ? { left: hotbar.right + 16, top: hotbar.bottom - button.offsetHeight }
        : { left: 16, top: 16 };

  const place = ({ left, top }: Position) => {
    position = {
      left: Math.max(0, Math.min(left, window.innerWidth - button.offsetWidth)),
      top: Math.max(0, Math.min(top, window.innerHeight - button.offsetHeight))
    };
    button.style.left = `${position.left}px`;
    button.style.top = `${position.top}px`;
  };
  place(position);
  const onResize = () =>
    button.isConnected ? place(position) : window.removeEventListener("resize", onResize);
  window.addEventListener("resize", onResize);

  let drag: { id: number; x: number; y: number; start: Position; moved: boolean } | null = null;
  let suppressClick = false;
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    suppressClick = false;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: position,
      moved: false
    };
    button.setPointerCapture(event.pointerId);
  });
  const move = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.moved ||= Math.hypot(dx, dy) >= DRAG_THRESHOLD;
    if (drag.moved) place({ left: drag.start.left + dx, top: drag.start.top + dy });
  };
  button.addEventListener("pointermove", move);
  button.addEventListener("pointerup", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    move(event);
    suppressClick = drag.moved;
    drag = null;
    if (suppressClick && userId && game.settings) {
      const positions = { ...game.settings.get(MODULE_ID, SETTING), [userId]: position };
      delete positions.left;
      delete positions.top;
      void game.settings.set(MODULE_ID, SETTING, positions).catch(notifyError);
    }
  });
  const cancel = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    place(drag.start);
    drag = null;
  };
  button.addEventListener("pointercancel", cancel);
  button.addEventListener("lostpointercapture", cancel);
  button.addEventListener("click", (event) => {
    if (event.detail === 0 || !suppressClick) openConsole();
    suppressClick = false;
  });
}
