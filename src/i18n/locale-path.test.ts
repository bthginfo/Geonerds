import { describe, expect, it } from "vitest";
import { basePath, localeFromPath, localizedHref } from "./locale-path";

describe("German section paths", () => {
  it("recognises only the language prefix", () => {
    expect(localeFromPath("/de")).toBe("de");
    expect(localeFromPath("/de/play/flags")).toBe("de");
    expect(localeFromPath("/")).toBeNull();
    expect(localeFromPath("/dex")).toBeNull();
  });
  it("maps between sections", () => {
    expect(basePath("/de")).toBe("/");
    expect(basePath("/de/play/flags")).toBe("/play/flags");
    expect(basePath("/play/flags")).toBe("/play/flags");
    expect(localizedHref("/play/flags", "/de")).toBe("/de/play/flags");
    expect(localizedHref("/", "/de/play/flags")).toBe("/de");
    expect(localizedHref("/daily", "/de")).toBe("/daily");
    expect(localizedHref("/play/flags", "/")).toBe("/play/flags");
  });
});
