import { describe, expect, it } from "vitest";
import { parseIntent, RequestDeduper } from "../../src/domain/requests";

const valid = {
  requestId: "r1",
  action: "allocate",
  shipId: "S1",
  consumerId: "engines",
  amount: 2,
  revision: 3,
  tokenId: "T1"
};

describe("parseIntent", () => {
  it("accepte une intention bien formée et ne garde que les champs connus", () => {
    expect(parseIntent({ ...valid, userId: "forgé" })).toEqual(valid);
  });

  it("refuse action inconnue, identifiants invalides, nombres non entiers", () => {
    expect(parseIntent({ ...valid, action: "delete" })).toBeNull();
    expect(parseIntent({ ...valid, shipId: "<script>" })).toBeNull();
    expect(parseIntent({ ...valid, tokenId: 42 })).toBeNull();
    expect(parseIntent({ ...valid, amount: 1.5 })).toBeNull();
    expect(parseIntent({ ...valid, revision: "3" })).toBeNull();
    expect(parseIntent(null)).toBeNull();
    expect(parseIntent("allocate")).toBeNull();
  });
});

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
