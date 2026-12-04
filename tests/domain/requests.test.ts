import { describe, expect, it } from "vitest";
import { RequestDeduper } from "../../src/domain/requests";

describe("RequestDeduper", () => {
  it("n'accepte un requestId qu'une fois", () => {
    const d = new RequestDeduper();
    expect(d.claim("a")).toBe(true);
    expect(d.claim("a")).toBe(false);
  });

  it("reste borné en oubliant les plus anciens", () => {
    const d = new RequestDeduper(2);
    d.claim("a");
    d.claim("b");
    d.claim("c");
    expect(d.claim("b")).toBe(false);
    expect(d.claim("a")).toBe(true);
  });
});
