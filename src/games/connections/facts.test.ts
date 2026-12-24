import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { linkFact, linkSubject, mismatchFact, questionText } from "./facts";
import type { ConnectionRelation, ConnectionStep } from "./generator";

const country = (code: string) => getCountryByCca3(code)!;
const step = (relation: ConnectionRelation, anchor: string, answer: string, evidence: string): ConnectionStep => ({ relation, anchor: country(anchor), answer: country(answer), evidence, candidates: [] });

describe("connection facts", () => {
  it("says why a link holds", () => {
    expect(linkFact(step("border", "DEU", "AUT", "border"), "de")).toBe("Eine gemeinsame Grenze. Weitere Nachbarn: Tschechien, Ungarn, Italien, Liechtenstein, Slowakei, Slowenien und Schweiz.");
    expect(linkFact(step("border", "ESP", "PRT", "border"), "de")).toBe("Spanien ist der einzige Nachbar.");
    expect(linkFact(step("language", "FRA", "CIV", "French"), "de")).toContain("Gemeinsame Amtssprache: Französisch. Ebenso: ");
    expect(linkFact(step("currency", "FRA", "ESP", "Euro"), "en")).toBe("Both use the same currency: Euro. Likewise: Germany, Italy, and Netherlands.");
    expect(linkFact(step("subregion", "CUB", "JAM", "Caribbean"), "de")).toBe("Beide liegen in der Karibik. Ebenso: Haiti, Dominikanische Republik und Bahamas.");
  });

  it("says what is true for a wrong option", () => {
    expect(mismatchFact(country("ISL"), "border", "de")).toBe("Island hat keine Landgrenze.");
    expect(mismatchFact(country("CHN"), "border", "de")).toMatch(/^China grenzt an .+ und \d+ weitere\.$/);
    expect(mismatchFact(country("CHE"), "language", "de")).toBe("Schweiz: Deutsch, Französisch, Italienisch und Rätoromanisch.");
    expect(mismatchFact(country("GHA"), "subregion", "de")).toBe("Ghana liegt in Westafrika.");
    expect(mismatchFact(country("CHE"), "currency", "de")).toBe("Schweiz: Schweizer Franken.");
    expect(mismatchFact(country("ECU"), "currency", "de")).toBe("Ecuador: US-Dollar.");
    expect(mismatchFact(country("CAN"), "currency", "de")).toBe("Kanada hat eine eigene Währung (Dollar).");
  });

  it("names the region in the question and stays short in the result list", () => {
    expect(questionText(step("subregion", "CUB", "JAM", "Caribbean"), "de")).toBe("Wer liegt auch in der Karibik?");
    expect(linkSubject(step("border", "DEU", "AUT", "border"), "de")).toBe("Nachbar von Deutschland");
    expect(linkSubject(step("subregion", "CUB", "JAM", "Caribbean"), "de")).toBe("liegt in der Karibik");
  });
});
