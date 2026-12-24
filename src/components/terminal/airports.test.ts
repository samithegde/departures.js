import { describe, expect, it } from "vitest";
import { AIRPORTS } from "./airports";

describe("Airport choices", () => {
  it("lets visitors choose Pearson, Atlanta, and London Heathrow", () => {
    expect(AIRPORTS.map((airport) => airport.id)).toEqual(["YYZ", "ATL", "LHR"]);
    expect(AIRPORTS.map((airport) => airport.city)).toEqual(["Toronto", "Atlanta", "London"]);
  });
});