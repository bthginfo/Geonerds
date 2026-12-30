import { describe, expect, it } from "vitest";
import { pageMetadata } from "./page-metadata";

describe("section pages", () => {
  it("are shared with their own title and a picture", () => {
    const page = pageMetadata("/badges", "Badges", "All of them.");
    expect(page.alternates?.canonical).toBe("/badges");
    for (const card of [page.openGraph, page.twitter]) {
      expect(card?.title).toBe("Badges · GeoNerds");
      expect(card?.description).toBe("All of them.");
      expect(card?.images).toMatchObject([{ url: "/opengraph-image" }]);
    }
  });
});
