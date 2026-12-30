import { describe, expect, it } from "vitest";
import { dayFilm, guessShot, halfShot, racePace } from "./film";
import { layoutOf, showPlan } from "./layout";
import { trueHoop } from "./hoop";
import { PLACES, placeById } from "./places";
import { minutesAt } from "./rounds";
import { FULL_DAY } from "./sun";
import { flowerHour, HOURS } from "./wreath";

const flowers = Array.from({ length: HOURS }, (_, index) => index);
const openIn = (open: (flower: number) => number) => flowers.reduce((sum, flower) => sum + open(flower), 0);

describe("the wreath in the hand", () => {
  it("blooms for as many hours as the player gives it light", () => {
    // One flower on each side for every two hours.
    for (let hours = 0; hours <= 24; hours += 2) expect(openIn(guessShot(hours * 60).open), `${hours} h`).toBeCloseTo(hours, 5);
    for (let minutes = 5; minutes <= FULL_DAY; minutes += 5) expect(openIn(guessShot(minutes).open)).toBeGreaterThanOrEqual(openIn(guessShot(minutes - 5).open));
    expect(guessShot(0).sun).toBeNull();
    expect(guessShot(720).lit(0)).toBe(1);
    expect(guessShot(720).lit(Math.PI)).toBe(0);
  });
});

describe("the real day", () => {
  it("ends with the true length for every place, whatever was guessed", () => {
    for (const place of PLACES) for (const day of ["june", "december"] as const) for (const guess of [0, 600, FULL_DAY]) {
      const minutes = minutesAt(place, day), film = dayFilm(place.lat, day, minutes, guess), end = film.at(film.duration);
      expect(end.counted, place.id).toBeCloseTo(minutes, 6);
      expect(end.moved).toBe(1);
      expect(Math.abs(openIn(end.open) - minutes / 60), place.id).toBeLessThanOrEqual(1);
      expect(film.duration).toBeLessThan(5000);
    }
  });

  it("only ever counts up and starts in the dark", () => {
    for (const id of ["stockholm", "nairobi", "ushuaia", "tromso", "neumayer"]) {
      const place = placeById(id), film = dayFilm(place.lat, "june", minutesAt(place), 720);
      let before = 0;
      for (let ms = 0; ms <= film.duration; ms += 40) { const { counted } = film.at(ms); expect(counted).toBeGreaterThanOrEqual(before); before = counted; }
      if (minutesAt(place) < FULL_DAY) expect(film.at(700).light.dark, id).toBeGreaterThan(0.4);
    }
  });

  it("never shows a sun where it does not rise", () => {
    const place = placeById("mcmurdo"), film = dayFilm(place.lat, "june", 0, 600);
    for (let ms = 400; ms <= film.duration; ms += 50) expect(film.at(ms).sun).toBeNull();
  });
});

describe("the race of two days", () => {
  it("stops each side at its own length", () => {
    const race = racePace([1116.8, 845]);
    expect(race.at(0, 0)).toBe(0);
    expect(race.at(race.duration, 0)).toBeCloseTo(1116.8);
    expect(race.at(race.duration, 1)).toBeCloseTo(845);
    // As long as both run, they run side by side.
    expect(race.at(1200, 0)).toBe(race.at(1200, 1));
    expect(openIn(halfShot(0).open)).toBe(0);
    expect(halfShot(0).lit(flowerHour(12))).toBe(0);
  });
});

describe("the layout", () => {
  const screens = [[360, 640], [390, 664], [390, 844], [844, 390], [768, 1024], [1280, 720], [1440, 900], [320, 568], [1024, 768], [1920, 1080]] as const;
  it("keeps the whole wreath on every screen", () => {
    for (const [width, height] of screens) {
      const layout = layoutOf({ width, height, top: 56, card: 104, foot: 76 }), name = `${width}x${height}`;
      expect(layout.x - layout.radius * 1.2, name).toBeGreaterThanOrEqual(0);
      expect(layout.y - layout.radius * 1.4, name).toBeGreaterThanOrEqual(layout.side ? 56 : 160);
      expect(layout.y + layout.radius * 1.19, name).toBeLessThanOrEqual(layout.side ? height : height - 76);
      expect(layout.radius, name).toBeGreaterThan(width < 340 ? 100 : 115);
    }
  });

  it("shows the whole day of every place above the answer", () => {
    for (const [width, height] of screens) {
      const layout = layoutOf({ width, height, top: 56, card: 104, foot: 76 });
      for (const place of PLACES) {
        const hoop = trueHoop(place.lat, minutesAt(place), "june"), { zoom, horizon } = showPlan(layout, hoop), noon = hoop.slope * (1 + hoop.level) + hoop.lift;
        expect(horizon - noon * layout.radius * zoom, `${place.id} ${width}x${height}`).toBeGreaterThan(layout.show.top);
        expect(horizon, `${place.id} ${width}x${height}`).toBeLessThan(layout.show.bottom - 10);
      }
    }
  });
});
