// API publique (spec §13.2). Version incrémentée à chaque rupture de contrat.
export interface NscApi {
  apiVersion: 1;
}

export const createApi = (): NscApi => ({ apiVersion: 1 });
