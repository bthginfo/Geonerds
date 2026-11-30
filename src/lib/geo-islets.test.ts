import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { feature } from "topojson-client";
import { geoArea } from "d3-geo";
import { dropInvertedIslets } from "./geo";

describe("inverted islets in Natural Earth geometry", () => {
  it("removes reversed-winding Maldives islets at 1:10m and keeps real land", () => {
    const topo = JSON.parse(readFileSync("public/geo/countries-10m.json", "utf8"));
    const features = (feature(topo, topo.objects.countries) as unknown as { features: { id?: string; geometry: GeoJSON.Geometry }[] }).features;
    const maldives = features.find((f) => String(f.id) === "462");
    expect(maldives).toBeDefined();
    const before = geoArea(maldives!.geometry as GeoJSON.Geometry);
    const after = geoArea(dropInvertedIslets(maldives!.geometry));
    expect(before).toBeGreaterThan(2 * Math.PI);
    expect(after).toBeLessThan(0.001);
    for (const f of features) expect(geoArea(dropInvertedIslets(f.geometry))).toBeLessThan(2 * Math.PI);
  });
});
