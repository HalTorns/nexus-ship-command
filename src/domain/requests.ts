// Intentions joueur (spec §5.2) : forme validée à la frontière de confiance, déduplication bornée.

export interface AllocateIntent {
  requestId: string;
  action: "allocate";
  shipId: string;
  consumerId: string;
  amount: number;
  revision: number;
  tokenId: string;
}

const isId = (v: unknown): v is string => typeof v === "string" && /^[\w.-]{1,64}$/.test(v);

/** Valide une intention brute venue d'un client ; renvoie null si la forme est invalide. */
export const parseIntent = (raw: unknown): AllocateIntent | null => {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.action !== "allocate") return null;
  if (![r.requestId, r.shipId, r.consumerId, r.tokenId].every(isId)) return null;
  if (!Number.isInteger(r.amount) || !Number.isInteger(r.revision)) return null;
  return {
    requestId: r.requestId as string,
    action: "allocate",
    shipId: r.shipId as string,
    consumerId: r.consumerId as string,
    amount: r.amount as number,
    revision: r.revision as number,
    tokenId: r.tokenId as string
  };
};

/** Cache technique borné des requestId déjà traités (pas d'historique métier). */
export class RequestDeduper {
  readonly #seen = new Set<string>();
  constructor(readonly limit = 500) {}

  /** true si la requête est nouvelle (et la mémorise), false si déjà vue. */
  claim(requestId: string): boolean {
    if (this.#seen.has(requestId)) return false;
    this.#seen.add(requestId);
    if (this.#seen.size > this.limit) {
      const oldest = this.#seen.values().next().value;
      if (oldest !== undefined) this.#seen.delete(oldest);
    }
    return true;
  }
}
