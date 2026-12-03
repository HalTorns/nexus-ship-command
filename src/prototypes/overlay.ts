// P0-C : icônes cliquables dans un conteneur propre, ajouté à canvas.interface au canvasReady,
// détruit au canvasTearDown. Aucun patch de Foundry ; seules les icônes autorisées sont créées.
import { MODULE_ID } from "../domain";

export interface IconData {
  id: string;
  x: number;
  y: number;
  label: string;
  /** Icône d'incident caché : jamais copiée dans une projection. */
  secret?: boolean;
}

export const clicks: string[] = [];
let container: PIXI.Container | null = null;

/** Icônes visibles par l'utilisateur courant : MJ = vaisseau privé ; joueur = projection. */
function visibleIcons(): IconData[] {
  const docs = game.journal?.contents ?? [];
  const key = game.user?.isGM ? "ship" : "projection";
  return docs.flatMap((j) => {
    const ship = j.getFlag(MODULE_ID as never, key as never) as
      { sceneId: string; icons: IconData[] } | undefined;
    return ship && ship.sceneId === canvas?.scene?.id ? ship.icons : [];
  });
}

function draw() {
  if (!canvas?.interface) return;
  container = new PIXI.Container();
  container.name = "nsc-overlay";
  container.sortableChildren = true;
  for (const icon of visibleIcons()) {
    const g = new PIXI.Graphics();
    g.beginFill(0x3fd0d4, 0.9).drawCircle(0, 0, 24).endFill();
    g.position.set(icon.x, icon.y);
    g.eventMode = "static";
    g.cursor = "pointer";
    g.name = icon.id;
    g.on("pointerdown", (e: PIXI.FederatedPointerEvent) => {
      e.stopPropagation();
      clicks.push(icon.id);
      ui.notifications?.info(`NSC · ${icon.label}`);
    });
    container.addChild(g);
  }
  canvas.interface.addChild(container);
}

export function registerOverlay() {
  Hooks.on("canvasReady", draw);
  Hooks.on("canvasTearDown", () => {
    container?.destroy({ children: true });
    container = null;
  });
}

export const redraw = () => {
  container?.destroy({ children: true });
  draw();
};
