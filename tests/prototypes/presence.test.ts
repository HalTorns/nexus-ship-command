import { describe, expect, it, vi } from "vitest";
import { roomOfToken } from "../../src/prototypes/presence";

describe("roomOfToken", () => {
  it("utilise le centre source même pendant une animation et ignore _regions", () => {
    const source = { x: 1800, y: 1000, elevation: 0, level: "deck", _regions: ["engine"] };
    const testPoint = vi.fn(() => false);
    const getSize = vi.fn(() => ({ width: 100, height: 100 }));
    const token = {
      _source: source,
      object: { center: { x: 350, y: 350 } },
      getSize,
      parent: {
        regions: [{ id: "engine", getFlag: () => ({}), includedInLevel: () => true, testPoint }]
      }
    };
    expect(roomOfToken(token as unknown as TokenDocument.Implementation)).toEqual({ kind: "none" });
    expect(getSize).toHaveBeenCalledWith(source);
    expect(testPoint).toHaveBeenCalledWith({ x: 1850, y: 1050, elevation: 0 });
  });
});
