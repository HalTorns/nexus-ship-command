import type { NscApi } from "../integrations";

declare module "fvtt-types/configuration" {
  interface ModuleConfig {
    "nexus-ship-command": { api: NscApi };
  }
  interface RequiredModules {
    "nexus-ship-command": true;
  }
}
