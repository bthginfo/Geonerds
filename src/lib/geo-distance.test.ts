import { describe, expect, it } from "vitest";
import { distanceToCountryKm } from "./geo";

describe("distanceToCountryKm", () => {
  // A long, thin country (clockwise, as d3 expects): its middle is over 2,000 km from its ends.
  const thin: GeoJSON.Polygon = { type: "Polygon", coordinates: [[[-72, -55], [-72, -37], [-72, -18], [-70, -18], [-70, -37], [-70, -55], [-72, -55]]] };
  it("is zero inside and measured to the edge outside", () => {
    expect(distanceToCountryKm(thin, [-71, -30])).toBe(0);
    expect(distanceToCountryKm(thin, [-73, -18])).toBeLessThan(120);
    expect(distanceToCountryKm(thin, [-73, -18])).toBeGreaterThan(90);
  });
});
