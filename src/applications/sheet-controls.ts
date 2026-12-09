import { tr } from "../i18n";

export { loc } from "../i18n";
export const newId = () => foundry.utils.randomID();

export function notifyError(error: unknown) {
  // Messages venus du MJ (réseau) en français : traduits ici, à l’affichage.
  ui.notifications?.error(tr(error instanceof Error ? error.message : String(error)));
}

export function confirmRemoval(button: HTMLElement, label: string): boolean {
  if (button.dataset.confirming === "true") return true;
  const icon = button.querySelector("i");
  if (!icon) return false;
  button.dataset.confirming = "true";
  button.classList.add("nsc-danger");
  const originalLabel = button.getAttribute("aria-label") ?? "";
  const originalIcon = icon.className;
  button.setAttribute("aria-label", label);
  button.dataset.tooltip = label;
  icon.className = "fa-solid fa-check";
  button.addEventListener(
    "blur",
    () => {
      delete button.dataset.confirming;
      button.classList.remove("nsc-danger");
      button.setAttribute("aria-label", originalLabel);
      button.dataset.tooltip = originalLabel;
      icon.className = originalIcon;
    },
    { once: true }
  );
  return false;
}
