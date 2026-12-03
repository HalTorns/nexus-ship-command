import { describe, expect, it } from "vitest";
import { resolveRoom } from "../../src/domain/presence";

describe("resolveRoom", () => {
  it("aucune, une, ou conflit", () => {
    expect(resolveRoom([])).toEqual({ kind: "none" });
    expect(resolveRoom(["R1", "R1"])).toEqual({ kind: "room", roomId: "R1" });
    expect(resolveRoom(["R2", "R1"])).toEqual({ kind: "conflict", roomIds: ["R1", "R2"] });
  });
});
