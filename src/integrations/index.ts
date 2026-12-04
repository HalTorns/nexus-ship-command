export interface NscApi {
  apiVersion: 3;
  /** Ouvre la console du vaisseau. */
  openShipConsole: () => void;
}

export const createApi = (openShipConsole: () => void): NscApi => ({
  apiVersion: 3,
  openShipConsole
});
