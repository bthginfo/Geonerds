import { describe, expect, it } from "vitest";
import { resolveTap } from "./tap-target";
import { boundsVisible, fitView, mapFrame } from "./viewport";

const base = { dots: [], dotRadius: 5, direct: null, around: [], touch: true, canZoom: true };

describe("resolveTap", () => {
  it("accepts a tap on a country that is comfortably large", () => {
    const direct = { ccn3: "250", size: 60 };
    expect(resolveTap({ ...base, direct, around: [direct, { ccn3: "056", size: 12 }] })).toEqual({ kind: "pick", ccn3: "250" });
  });
  it("zooms in when a fingertip covers several small countries", () => {
    const direct = { ccn3: "276", size: 10 };
    const result = resolveTap({ ...base, direct, around: [direct, { ccn3: "203", size: 7 }] });
    expect(result.kind).toBe("zoom");
  });
  it("trusts a mouse, and never loops at maximum zoom", () => {
    const direct = { ccn3: "276", size: 10 };
    const around = [direct, { ccn3: "203", size: 7 }];
    expect(resolveTap({ ...base, direct, around, touch: false })).toEqual({ kind: "pick", ccn3: "276" });
    expect(resolveTap({ ...base, direct, around, canZoom: false })).toEqual({ kind: "pick", ccn3: "276" });
  });
  it("snaps open-sea taps to a lone island dot, but not land taps", () => {
    const dots = [{ ccn3: "462", distance: 18, x: 0, y: 0 }];
    expect(resolveTap({ ...base, dots })).toEqual({ kind: "pick", ccn3: "462" });
    const direct = { ccn3: "356", size: 80 };
    expect(resolveTap({ ...base, dots, direct, around: [direct] })).toEqual({ kind: "pick", ccn3: "356" });
    expect(resolveTap({ ...base, dots: [{ ...dots[0], distance: 30 }] })).toEqual({ kind: "none" });
  });
  it("separates neighbouring island dots before choosing", () => {
    const dots = [{ ccn3: "659", distance: 2, x: 0, y: 0 }, { ccn3: "028", distance: 7, x: 6, y: 4 }];
    expect(resolveTap({ ...base, dots }).kind).toBe("zoom");
    expect(resolveTap({ ...base, dots: [dots[0], { ...dots[1], distance: 60 }] })).toEqual({ kind: "pick", ccn3: "659" });
  });
});

describe("map frame", () => {
  it("uses the full height of a portrait phone", () => {
    const frame = mapFrame(390, 680);
    const tall: [[number, number], [number, number]] = [[400, 100], [500, 400]];
    const view = fitView(tall, frame, { padding: 0.99 });
    expect(view.k).toBeGreaterThan(5);
    expect(boundsVisible(tall, view, frame, 0)).toBe(true);
    expect(boundsVisible(tall, { ...view, x: view.x + 900 }, frame, 0)).toBe(false);
  });
});
