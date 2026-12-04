// API publique (spec §13.2). Version incrémentée à chaque rupture de contrat.
export interface NscApi {
  apiVersion: 1;
  /** Ouvre le Ship Manager (MJ seulement ; refusé avec un avertissement sinon). */
  openShipManager: () => void;
  /** Ouvre le Ship Builder, éventuellement sur un vaisseau (MJ seulement). */
  openShipBuilder: (shipId?: string) => void;
  /** Prototypes P0, build de développement seulement : ne fait pas partie du contrat. */
  __p0?: unknown;
}

export const createApi = (
  openShipManager: () => void,
  openShipBuilder: (shipId?: string) => void
): NscApi => ({
  apiVersion: 1,
  openShipManager,
  openShipBuilder
});
