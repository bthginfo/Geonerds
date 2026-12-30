---
name: GeoNerds
description: "A calm, iOS-inspired frame around loud, tactile geography games."
colors:
  primary: "oklch(0.535 0.21 258)"
  primary-foreground: "oklch(1 0 0)"
  background: "oklch(0.974 0.006 255)"
  foreground: "oklch(0.235 0.018 255)"
  card: "oklch(1 0 0)"
  muted: "oklch(0.94 0.009 255)"
  muted-foreground: "oklch(0.47 0.022 255)"
  border: "oklch(0.885 0.012 255)"
  success: "oklch(0.49 0.135 153)"
  danger: "oklch(0.55 0.21 25)"
  warning: "oklch(0.57 0.13 65)"
  glass: "oklch(0.995 0.003 255 / 0.83)"
  dark-primary: "oklch(0.71 0.155 253)"
  dark-primary-foreground: "oklch(0.18 0.035 255)"
  dark-background: "oklch(0.165 0.012 255)"
  dark-foreground: "oklch(0.965 0.006 255)"
  dark-card: "oklch(0.225 0.014 255)"
  dark-muted: "oklch(0.28 0.015 255)"
  dark-muted-foreground: "oklch(0.735 0.016 255)"
  dark-border: "oklch(0.335 0.016 255)"
  dark-success: "oklch(0.72 0.17 152)"
  dark-danger: "oklch(0.66 0.22 25)"
  dark-warning: "oklch(0.82 0.16 80)"
  dark-glass: "oklch(0.235 0.015 255 / 0.87)"
typography:
  display:
    fontFamily: "Barlow Semi Condensed, Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.6rem"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "normal"
  headline:
    fontFamily: "Barlow Semi Condensed, Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "normal"
  section:
    fontFamily: "Barlow Semi Condensed, Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.4rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.005em"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.25
  caption:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.375
rounded:
  control: "12px"
  segment: "10px"
  segmented-group: "13px"
  surface: "16px"
  answer: "16px"
  dock: "24px"
  hero: "32px"
  floating-nav: "22px"
  sheet-top: "24px"
  pill: "9999px"
spacing:
  compact: "4px"
  tight: "8px"
  control: "12px"
  inset: "16px"
  section: "20px"
  block: "24px"
  wide: "28px"
  spacious: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 20px"
  button-secondary:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 20px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 20px"
  button-outline:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 20px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 20px"
  button-success:
    backgroundColor: "{colors.success}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 20px"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
  navigation:
    backgroundColor: "{colors.glass}"
    rounded: "{rounded.floating-nav}"
    padding: "6px"
  category-chip-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.surface}"
  answer-tile:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.answer}"
    padding: "8px 12px"
  answer-dock:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.dock}"
    padding: "12px 16px"
---

# Design System: GeoNerds

## Overview

**Creative north star: a calm frame around loud games.**

The frame (navigation, settings, lists, results) stays restrained and iOS-inspired: cool neutral grounds, familiar controls, glass only on floating chrome. The boldness is spent in one place, inside the games and on their covers: real maps, real flags, terrain, night skies, a balloon over the Alps. Every picture comes from geography. Nothing is decorated for its own sake.

This is a web interface inspired by iOS, not a claim of native Apple behaviour. The GeoNerds name and the globe logo with sunglasses stay as they are.

What makes it recognisable:

- Headlines set like road signs, in Barlow Semi Condensed.
- One accent hue per game, from its tile to its result.
- A globe on the home page that asks a question at once.
- Paper-cut covers, all from the same light.
- One way to answer, one way to explain an answer, one way to end a run.

## Colour

The front matter holds the light values and their dark counterparts. Components read the custom properties in `src/app/globals.css`. Choose foreground and background from the same theme; white text is not right on every accent in dark mode.

- **Action blue** is the accent of the frame: primary buttons, active navigation, links.
- **Game hue.** `src/games/look.ts` gives every game one OKLCH hue. An element with the class `game-scope` and `gameStyle(id)` turns `--primary`, `--primary-foreground` and `--ring` into that hue, with fixed lightness and chroma per theme. Hues between 15 and 40 and between 140 and 165 are not given out: red and green mean wrong and right.
- **Right, wrong, warning** always come with an icon or words, never colour alone.
- **Maps** share one set of tokens in every game: `--map-sea`, `--map-sea-deep`, `--map-land`, `--map-border`, `--map-line`. Terrain games (Country Golf, Balloon Voyage) paint real elevation instead.
- **Knowledge.** `--dex-discovered`, `-researched`, `-unlocked` and `-mastered` show how well a country is known: the more ink, the more knowledge, and gold for mastered.
- **Medals** are bronze, silver and gold, with a different edge for each.
- **Night.** Games that play at night (Midnight Chase, Flag Fireworks, the Geo-Nerd show, Sea of Lights, Ghost Countries) keep their dark sky in both themes (`night-ground`). Some games bring a stage of their own that is just as dark in both themes: the snowy night of Sleigh Drop, the dusk of Lantern Light, the lacquer of The Great Journey Home, the wine-red paper of Halfway Hearts, the violet behind Powder Planet.

## Typography

- **Barlow Semi Condensed** (600, 700; `font-display`, `--font-signs`) for headlines, game names, questions, scores and labels on maps. It is narrow, so long country names fit, and it looks like the signs people know from the road.
- **Geist** for everything that is read rather than recognised: body text, buttons, tiles, settings.
- Sizes: home title `display`, page titles `headline` (3rem from 640px), sections `section`, body 15 to 16px, short texts under a tile 13px. Nothing below 12px except the labels of the bottom navigation and the "New" mark (11px).
- Numbers that change use tabular figures.

Text wraps instead of being cut off. Names in answer tiles may take two lines.

## Layout

- Page container: 1152px, padding 28px 20px 40px, below 640px 20px 16px 32px. Legal and reading pages are narrower.
- Desktop navigation from 1024px, below that a floating bar at the lower edge with safe-area padding. Game routes hide header, footer and bar. The page of a retired game keeps them.
- A game fills the screen exactly (`100dvh`), without scrolling. `play-stage` puts picture above answers on phones and beside them from 1024px. `map-stage` gives the map all the room there is and moves the rest to its side.
- Nothing jumps. An answer, a hint or a longer name never changes the size of the picture, map or board.
- Pages never scroll sideways. Shelves scroll inside their own container.

## Home

1. **Hero.** One line of headline, the daily puzzle and a random game, then the globe with a lit country and four answers. On a phone all of this stands above the navigation. Level and introduction follow. During a festival its colours and ornaments change, never its contents or its order (see Festivals).
2. **Keep playing** (or a good start for new players), **Today** with one large puzzle and the others beside it, seasonal and new games, what is popular this week. A festival with one game shows it large, beside it two or three sentences on what is being celebrated; when several festivals are on, the games of the others stand below that text. A festival with two games shows them as a pair.
3. **Duels, collection, leaderboard, field journal.**
4. **All games** with search and a topic filter that stays below the header. Tiles form a mosaic whose rows are always full; where a tile is wide, name and line move onto the picture.

Tiles are picture first: no card around them, name and one short line (at most 58 characters) below. Lift on hover, press on touch.

## Festivals

`data-season` on `<html>` names the look of the day; it is set before the first paint, so nothing flashes or moves. `src/app/season.css` holds every look, `public/season` the pictures, `hero-sky.tsx` what drifts through the hero. Settings turn the decoration off.

- **What may change:** the garland under the header (it goes up as soon as the page scrolls), something small on the logo, the ground of the hero and the ornaments around its globe. Nothing else on the page is dressed up.
- **One idea each, taken from the feast itself.** Ramadan: the globe rests in a crescent over a town at dusk. Lunar New Year: a dragon carries it. Valentine's Day: an arrow goes through it. Holi: a white Earth in a cloud of powder. Easter: bunny ears in a meadow at dawn. 1 April: south is up, and paper fish swim by. Midsummer: a wreath of flowers above a lake at night. Diwali: a rangoli above a row of lamps. Halloween: the globe is a pumpkin. Advent: a wreath with as many burning candles as there have been Sundays.
- **The globe takes part.** It has its own inks per look, and its ornaments answer: ears prick up or hang, the arrow goes deeper or slips back, the dragon turns (`data-mood`).
- **With respect.** Religious feasts are shown with light, pattern and architecture, never with people, texts or sacred objects as jokes. The greeting is the one people use themselves.
- With reduced motion everything stands still.

## Covers

Every game, the daily and the weekly run have a cover of their own, rendered by `scripts/build-covers.mjs` from a scene in `scripts/covers/scenes/` (Country Golf and Balloon Voyage paint theirs with the game's own renderer, `cover.ts`). They look like cut paper and small models: strong single colour, one motif, light from the upper left, real country shapes and flags. No text except where the motif is a sign or letters. Two sizes, `-480.webp` and `-960.webp`; raise `COVER_VERSION` in `src/components/home/game-art.tsx` when a live cover changes. Covers are decorative for screen readers. A shared link shows the same cover with the name on it, and Home a wall of covers; both are made while building (`src/lib/og-image.tsx`).

## A run

**Before.** The setup page shows the cover, one paragraph on what to do, then the choices as segmented controls. The last choice is remembered per game. Start is always in view. The page is sent complete, and only the start button waits for the script. Daily puzzles come first where a game has them.

**During.** The bar holds leave, name, status and help, in the same order in every game: progress, time, lives, streak, score. Leaving asks before points are lost. Choice answers are the same tiles everywhere (`answers.tsx`), two by two on phones, a list with key numbers beside a large picture on desktops.

**After an answer.** The answer dock rises from the lower edge: right or wrong, the right answer with its flag, a small globe that turns there, one fact worth knowing, and the way on. A wrong answer waits for the player. "Quick continue" in Settings moves on by itself after right answers only.

**At the end.** The result leads with the map of the run where it has places, then headline, stars, score against the own best, level, and three figures. "Play again" is the main action, practising the mistakes the second. Below come the text to share, badges, new countries, every answer and three games to try next.

## Components

- **Buttons:** 44px minimum, 52px for the main action, 12px radius. Primary, danger and success brighten on hover; all press to 0.98.
- **Segmented control:** inset track, solid selected segment, 180ms.
- **Switch:** one component (`ui/switch.tsx`) for settings, setup and help.
- **Fields:** solid, 44px, visible focus.
- **Modal:** bottom sheet on phones, centred panel from 640px, at most 90dvh, focus kept inside, Escape closes, focus returns.
- **Player card:** night-blue paper with the lines of a globe, for profiles.
- **How to play:** one format for all games (`how-to-text.tsx`). The first line says what to do. Every further line is `Label: rule`, with a label of at most 12 characters.

## Glass, depth and shape

Glass (blur 24px, saturation 1.6) belongs to header, navigation, game bar and controls floating on a map. Questions and answers stand on solid ground. With reduced transparency, or where blur is missing, glass becomes solid.

Shadows separate things that move or float: tiles, dock, pieces being dragged. Lists and settings have none. Radii follow size: 10px inside segments, 12px controls, 16px tiles and cards, 24px dock and sheets, 32px hero. Pills are for filters and status.

## Motion

- Answers to an action are quick: 140 to 220ms.
- One staged moment per screen at most: the globe turning, a drawing sliding onto the map, the score counting up.
- Nothing moves on scroll, and nothing pulses for attention except a piece the player has to act on.
- With reduced motion, everything jumps to its end state and stays understandable.

## Words

- Sentence case, plain verbs, one idea per sentence. No labels in capitals above headings, no strings joined with dots, no arrows on links, no dashes as a pause.
- "Duel" and "Duell", not "challenge". The series keep their names (Daily Challenge, Weekly Challenge).
- A round ("Runde") is one question. A run is what gets a score.
- Say what happened and what to do next. Errors do not apologise.
- German and English are written separately, not translated word by word.
- Promise only what is measured. No total number of Adastra photographs.

## Accessibility

- Touch and keyboard reach everything. Dragging always has a second way: tap and tap, or arrow keys.
- Number keys pick answers, Enter goes on, Escape leaves a dialog. Focus is always visible.
- Screen readers get the question, the result and the state of a board in words. What only repeats it visually is hidden from them.
- Zoom is never blocked. Reduced motion and reduced transparency are honoured.

This document describes the implementation. It is no certificate for contrast or for every browser.
The sidecar `.impeccable/design.json` was generated on 17 November 2026 and shows the state before this version.

## Don'ts

- No glass behind reading text, no gradient as decoration, no aurora backgrounds.
- No identical card grids where size could show what matters.
- No picture that only looks like geography. Use the real outline, the real flag, the real place, and name the source.
- No layout that depends on German or English being short.
