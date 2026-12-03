// API publique (spec §13.2). Version incrémentée à chaque rupture de contrat.
export interface NscApi {
  apiVersion: 1;
  /** Prototypes P0, build de développement seulement : ne fait pas partie du contrat. */
  __p0?: unknown;
}

export const createApi = (): NscApi => ({ apiVersion: 1 });
