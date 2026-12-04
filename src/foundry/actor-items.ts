import { isPlainObject } from "../domain/invariants";
import type { CargoLine } from "../domain/ship";
import type { ShipSheetAction } from "../domain/ship-sheet";

type Transfer = Extract<ShipSheetAction, { action: "transferItem" }>;

export function plainText(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content.querySelectorAll("script, style").forEach((node) => node.remove());
  template.content.querySelectorAll("br, p, li").forEach((node) => node.after("\n"));
  return template.content.textContent?.trim() ?? "";
}

function requireOwner(actor: Actor.Implementation, user: User.Implementation): void {
  if (!actor.testUserPermission(user, "OWNER")) throw new Error("Cet acteur doit être possédé");
}

async function ownedActor(uuid: string, user: User.Implementation): Promise<Actor.Implementation> {
  const actor = await fromUuid(uuid);
  if (!(actor instanceof foundry.documents.Actor) || actor.pack)
    throw new Error("Acteur introuvable dans le monde");
  requireOwner(actor, user);
  return actor;
}

function itemQuantity(item: Item.Implementation): unknown {
  const quantity: unknown = foundry.utils.getProperty(item.system, "quantity");
  return quantity === undefined ? 1 : quantity;
}

export async function prepareItemTransfer(command: Transfer, user: User.Implementation) {
  const { actorUuid, itemId, quantity } = command;
  const actor = await ownedActor(actorUuid, user);
  const item = actor.items.get(itemId);
  if (!item) throw new Error("Objet introuvable sur cet acteur");
  const stock = itemQuantity(item);
  if (typeof stock !== "number" || !Number.isSafeInteger(stock) || stock < quantity)
    throw new Error("La quantité demandée dépasse le stock de l’acteur ou le stock est invalide");

  const source = item.toObject();
  const itemData: Record<string, unknown> = { ...source };
  delete itemData._id;
  const description: unknown = foundry.utils.getProperty(item.system, "description");
  const line: CargoLine = {
    id: foundry.utils.randomID(),
    nameSnapshot: item.name,
    imgSnapshot: item.img ?? undefined,
    descriptionSnapshot: typeof description === "string" ? plainText(description) : undefined,
    quantity,
    itemData
  };
  const commit = async () => {
    requireOwner(actor, user);
    if (
      actor.items.get(itemId) !== item ||
      stock !== itemQuantity(item) ||
      !foundry.utils.equals(item.toObject(), source)
    )
      throw new Error("L’objet a changé pendant le transfert");
    const updated =
      stock === quantity
        ? await item.delete()
        : await item.update({ system: { quantity: stock - quantity } });
    if (!updated) throw new Error("Modification de l’inventaire annulée");
  };
  return { line, commit };
}

export async function prepareCargoRetrieval(
  actorUuid: string,
  user: User.Implementation,
  line: CargoLine,
  quantity: number
): Promise<() => Promise<void>> {
  const actor = await ownedActor(actorUuid, user);
  const { name, type, system, ...data } = line.itemData ?? {};
  delete data._id;
  const itemType = game.documentTypes?.Item.find((candidate) => candidate === type);
  if (typeof name !== "string" || !itemType || (system !== undefined && !isPlainObject(system)))
    throw new Error("Les données conservées ne permettent pas de recréer l’objet");
  return async () => {
    requireOwner(actor, user);
    const created = await actor.createEmbeddedDocuments("Item", [
      { ...data, name, type: itemType, system: { ...system, quantity } }
    ]);
    if (!created.length) throw new Error("Création de l’objet annulée");
  };
}
