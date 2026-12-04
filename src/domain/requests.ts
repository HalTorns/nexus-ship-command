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
