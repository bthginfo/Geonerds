"use client";

import { useMemo } from "react";
import type { Locale } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { QuizGame, type QuizRound } from "@/games/quiz-core";
import { CountrySign } from "@/components/game/country-sign";
import { FlagImage } from "@/components/flag-image";
import { COUNTRIES, poolForDifficulty, withCapital, countryName, getCountryByCca3 } from "@/data/countries";
import { capitalAccepted, capitalLabel, countryAccepted } from "@/games/aliases";
import { makeChoices, pickQuestions } from "@/games/round-utils";
import { CITIES, V2_CITIES, LEGACY_CITIES, type CityEntry } from "./cities";
import { sample, shuffle, pickOne } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { createSeededRandom } from "@/lib/random";
import { pickFresh } from "@/games/recent";
import { isLegacyGeoSeed, isPreviousGeoSeed } from "@/lib/geo-content-version";

function cityLabel(c: CityEntry, locale: Locale): string {
  return locale === "de" && c.de ? c.de : c.en;
}
function cityAccepted(c: CityEntry): string[] {
  return [c.en, c.de].filter(Boolean) as string[];
}

/** Styled after a town sign: the name of the place is all there is. */
function CitySign({ name, flag }: { name: string; flag?: string }) {
  return (
    <div className="flex min-h-32 w-full max-w-sm items-center justify-center gap-4 rounded-2xl border-[5px] border-slate-900 bg-[#ffd21f] px-5 py-6 text-center text-slate-900 shadow-[0_18px_36px_-18px_oklch(0.2_0.03_255/.6)] ring-4 ring-[#ffd21f] lg:min-h-44 lg:max-w-lg">
      {flag && <FlagImage code={flag} alt="" className="w-16 shrink-0 lg:w-24" />}
      <p className="min-w-0 text-balance break-words font-display text-4xl font-bold leading-none lg:text-6xl">{name}</p>
    </div>
  );
}

export function CapitalsGame({ difficulty, mode, variant, scope, roundCount, timed, practice, seed, challenge, recent, onFinish, onExit }: PlayHandlers) {
  const { locale } = useT();
  const cityMode = variant === "cities";
  const legacyCityMode = cityMode && isLegacyGeoSeed(seed);

  const rounds = useMemo<QuizRound[]>(() => {
    const random = seed ? createSeededRandom(seed) : Math.random;
    if (cityMode) {
      const source = scope ? COUNTRIES.filter((c) => c.region === scope) : poolForDifficulty(difficulty);
      const catalog = legacyCityMode ? LEGACY_CITIES : isPreviousGeoSeed(seed) ? V2_CITIES : CITIES;
      const maxCityTier = difficulty === "easy" ? 1 : difficulty === "medium" ? 2 : 3;
      const citySource = Object.fromEntries(Object.entries(catalog).map(([code, cities]) => [code,
        cities.filter((city) => (city.tier ?? 1) <= maxCityTier),
      ]));
      const pool = source.filter((c) => citySource[c.cca3]?.length);
      if (!legacyCityMode) {
        // Every city is a target, rather than just one randomly selected city per
        // country. Exclude cross-country namesakes so a bare city has one answer.
        const allCities = pool.flatMap((country) => citySource[country.cca3].map((city) => ({ city, country })));
        const owners = new Map<string, Set<string>>();
        for (const entry of allCities) {
          const label = cityLabel(entry.city, locale).toLocaleLowerCase(locale);
          const countries = owners.get(label) ?? new Set<string>();
          countries.add(entry.country.cca3);
          owners.set(label, countries);
        }
        const unambiguous = allCities.filter(({ city }) => owners.get(cityLabel(city, locale).toLocaleLowerCase(locale))?.size === 1);
        const count = roundCount === 0 ? unambiguous.length : Math.min(roundCount, unambiguous.length);
        return pickFresh(unambiguous, ({ city, country }) => `${country.cca3}-${city.en}`, count, random, recent).map(({ city, country: answer }) => ({
          key: `${answer.cca3}-${city.en}`,
          prompt: <CitySign name={cityLabel(city, locale)} />,
          revealPrompt: <CitySign name={cityLabel(city, locale)} flag={answer.flag} />,
          subject: cityLabel(city, locale),
          options: makeChoices(answer, pool, difficulty, 4, random).map((country) => ({ id: country.cca3, label: countryName(country, locale), flag: country.flag })),
          correctId: answer.cca3,
          accepted: countryAccepted(answer),
          answerLabel: countryName(answer, locale),
          factCountry: answer,
        }));
      }
      // Existing geo: invitations retain the exact previous question stream.
      const count = roundCount === 0 ? pool.length : roundCount;
      const questions = pickQuestions(pool, count, random);
      // Flat list of (city, country) for distractors.
      const allCities = pool.flatMap((c) => citySource[c.cca3].map((city) => ({ city, cca3: c.cca3 })));

      return questions.map((answer) => {
        const city = pickOne(citySource[answer.cca3], random);
        const answerText = cityLabel(city, locale);
        const distractors = sample(
          allCities.filter((x) => x.cca3 !== answer.cca3 && cityLabel(x.city, locale) !== answerText),
          3,
          random
        );
        const options = shuffle([
          { id: answer.cca3, label: answerText, flag: answer.flag },
          ...distractors.map((d) => ({ id: `${d.cca3}-${d.city.en}`, label: cityLabel(d.city, locale), flag: getCountryByCca3(d.cca3)?.flag })),
        ], random);
        return {
          key: answer.cca3,
          prompt: <CountrySign name={countryName(answer, locale)} flag={answer.flag} />,
          picture: true,
          subject: countryName(answer, locale),
          options,
          correctId: answer.cca3,
          accepted: citySource[answer.cca3].flatMap(cityAccepted),
          answerLabel: answerText,
          factCountry: answer,
        };
      });
    }

    const source = scope ? COUNTRIES.filter((c) => c.region === scope) : poolForDifficulty(difficulty);
    const pool = withCapital(source);
    const count = roundCount === 0 ? pool.length : roundCount;
    const questions = pickQuestions(pool, count, random, recent);
    return questions.map((answer) => {
      const choices = makeChoices(answer, pool, difficulty, 4, random);
      return {
        key: answer.cca3,
        prompt: <CountrySign name={countryName(answer, locale)} flag={answer.flag} />,
        picture: true,
        subject: countryName(answer, locale),
        options: choices.map((c) => ({ id: c.cca3, label: capitalLabel(c, locale), flag: c.flag })),
        correctId: answer.cca3,
        accepted: capitalAccepted(answer),
        answerLabel: capitalLabel(answer, locale),
        factCountry: answer,
      };
    });
  }, [difficulty, roundCount, cityMode, legacyCityMode, locale, scope, seed, recent]);

  return (
    <QuizGame
      gameId="capitals"
      question={!cityMode ? (locale === "de" ? "Wie heißt die Hauptstadt?" : "What is the capital?") : legacyCityMode ? (locale === "de" ? "Welche Stadt liegt in diesem Land?" : "Which city is in this country?") : locale === "de" ? "In welchem Land liegt diese Stadt?" : "Which country is this city in?"}
      rounds={rounds}
      mode={mode}
      difficulty={difficulty}
      timed={timed}
      practice={practice}
      challenge={challenge}
      onFinish={onFinish}
      onExit={onExit}
      typePlaceholderKey={cityMode ? legacyCityMode ? "type.placeholderCity" : "type.placeholder" : "type.placeholderCapital"}
    />
  );
}
