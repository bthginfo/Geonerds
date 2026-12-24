import type { GeoChallenge } from "@/lib/challenges";
import type { GameId, Locale, RunResult } from "@/lib/types";

const ERRORS: Record<string, Record<Locale, string>> = {
  unauthorized: { de: "Bitte melde dich an, um dein Duell fortzusetzen.", en: "Sign in to continue your duel." },
  not_configured: { de: "Der Online-Dienst ist gerade nicht eingerichtet. Alle normalen Spiele funktionieren wie immer.", en: "The online service is not set up right now. All regular games work as usual." },
  service_unavailable: { de: "Der Online-Dienst ist gerade nicht erreichbar. Bitte versuche es noch einmal.", en: "The online service is out of reach right now. Please try again." },
  network_error: { de: "Keine Verbindung. Prüfe dein Netz und versuche es noch einmal.", en: "No connection. Check your network and try again." },
  submission_pending: { de: "Dein fertiges Ergebnis ist noch da und kann jetzt gesendet werden.", en: "Your finished result is still here and can be sent now." },
  unknown_user: { de: "Dieses Konto gibt es nicht. Prüfe den Benutzernamen.", en: "That account does not exist. Check the username." },
  self_challenge: { de: "Dich selbst kannst du nicht herausfordern. Wähle jemand anderen.", en: "You cannot challenge yourself. Choose somebody else." },
  too_many_challenges: { de: "Du hast schon viele offene Duelle. Spiel erst eins zu Ende.", en: "You already have many open duels. Finish one first." },
  expired: { de: "Dieses Duell ist abgelaufen.", en: "This duel has expired." },
  not_active: { de: "Dieses Duell ist noch nicht angenommen oder schon vorbei.", en: "This duel has not been accepted yet or is already over." },
  already_submitted: { de: "Dein Versuch ist schon gespeichert. Das Ergebnis findest du bei deinen Duellen.", en: "Your attempt is already saved. You find the result among your duels." },
  already_started: { de: "Du hast diesen Versuch schon begonnen, ein Neustart geht nicht. Ein fertiges Ergebnis kannst du noch einmal senden.", en: "You have already started this attempt, so it cannot be restarted. A finished result can be sent again." },
  invalid_transition: { de: "An diesem Duell hat sich etwas geändert. Lade die Übersicht neu.", en: "Something about this duel has changed. Reload the overview." },
  not_found: { de: "Dieses Duell gibt es nicht, oder es gehört nicht zu deinem Konto.", en: "This duel does not exist, or it does not belong to your account." },
  not_participant: { de: "Dieses Duell gehört zu einem anderen Konto.", en: "This duel belongs to a different account." },
  invalid_attempt: { de: "Der Versuch lässt sich nicht bestätigen. Öffne deine Duelle, oder melde dich mit dem ursprünglichen Konto an.", en: "The attempt could not be confirmed. Open your duels, or sign in with the original account." },
  invalid_result: { de: "Das Ergebnis lässt sich nicht bestätigen. Dein Duell bleibt in der Übersicht.", en: "The result could not be confirmed. Your duel stays in the overview." },
  wrong_game: { de: "Dieses Duell gehört zu einem anderen Spiel. Öffne es über die Übersicht.", en: "This duel is for a different game. Open it from the overview." },
  missing_seed: { de: "Die gemeinsamen Fragen sind noch nicht bereit. Lade deine Duelle neu.", en: "The shared questions are not ready yet. Reload your duels." },
  invalid_request: { de: "Prüfe den Benutzernamen und die Einstellungen.", en: "Check the username and the settings." },
  no_random_opponents: { de: "Gerade ist niemand frei. Spiel gegen GeoBot oder öffne ein Duell für alle.", en: "Nobody is free right now. Play GeoBot or open a duel to everyone." },
  invitation_taken: { de: "Dieser Platz ist schon vergeben. Vielleicht passt ein anderes offenes Duell.", en: "This seat is already taken. Another open duel may suit you." },
  invalid_guest_name: { de: "Wähle einen Namen mit 2 bis 20 Zeichen: Buchstaben, Zahlen, Leerzeichen, Punkt, Unterstrich oder Bindestrich.", en: "Choose a name with 2 to 20 characters: letters, numbers, spaces, period, underscore or hyphen." },
  guest_requires_link: { de: "Als Gast kannst du nur Einladungslinks annehmen. Für offene Duelle brauchst du ein Konto.", en: "As a guest you can only accept invitation links. Open duels need an account." },
  already_challenged: { de: "Mit diesem Konto läuft schon ein Duell. Du findest es in deiner Übersicht.", en: "You already have a duel with this account. You find it in your overview." },
  rate_limited: { de: "Das waren viele Anfragen auf einmal. Warte kurz und versuche es dann noch einmal.", en: "That was a lot of requests at once. Wait a moment, then try again." },
  invalid_config: { de: "Diese Einstellungen passen nicht zusammen. Wähle das Spiel noch einmal aus.", en: "These settings do not fit together. Choose the game again." },
};

export function challengeError(error: string | undefined, locale: Locale): string {
  return ERRORS[error ?? ""]?.[locale] ?? (locale === "de" ? "Das hat nicht geklappt. Bitte versuche es noch einmal." : "That did not work. Please try again.");
}

export function isBotChallenge(challenge: Pick<GeoChallenge, "opponentIsBot" | "invitationType">): boolean {
  return Boolean(challenge.opponentIsBot || challenge.invitationType === "bot");
}

/** How strong GeoBot plays in this duel. */
export function challengeBotLabel(challenge: Pick<GeoChallenge, "botDifficulty">, locale: Locale): string {
  const strength = challenge.botDifficulty ?? "medium";
  const names = { easy: { de: "Leicht", en: "Easy" }, medium: { de: "Mittel", en: "Medium" }, hard: { de: "Schwer", en: "Hard" } };
  return names[strength][locale];
}

/** Never expose the internal full-pool sentinel as "0 rounds". */
export function challengeRoundsLabel(rounds: number, locale: Locale): string {
  if (rounds === 0) return locale === "de" ? "Alle Runden" : "All rounds";
  return `${rounds} ${locale === "de" ? (rounds === 1 ? "Runde" : "Runden") : (rounds === 1 ? "round" : "rounds")}`;
}

export function challengePlayBlock(challenge: GeoChallenge, gameId: GameId, now = Date.now()): string | null {
  if (challenge.gameId !== gameId) return "wrong_game";
  if (challenge.viewerRole === "visitor") return "not_participant";
  const expiry = new Date(challenge.expiresAt).getTime();
  if (challenge.status === "expired" || !Number.isFinite(expiry) || expiry <= now) return "expired";
  if (challenge.viewerAttempted) return "already_submitted";
  if (challenge.status !== "active") return "not_active";
  if (challenge.viewerStarted) return "already_started";
  if (!challenge.seed) return "missing_seed";
  return null;
}

export interface SavedChallengeAttempt {
  attemptToken: string;
  run?: RunResult;
  countryHits?: string[];
  localSaved: boolean;
}

export function attemptStorageKey(userId: string, challengeId: string): string {
  return `geonerds-challenge-attempt:${userId}:${challengeId}`;
}

/** This key is not authority: a guest still needs the server's challenge cookie. */
export function challengeAttemptStorageKey(challenge: GeoChallenge, accountId?: string): string | null {
  if (challenge.viewerRole === "visitor") return null;
  if (accountId) return attemptStorageKey(accountId, challenge.id);
  if (!challenge.viewerIsGuest || challenge.viewerRole !== "opponent" || !challenge.viewerKey) return null;
  return attemptStorageKey(challenge.viewerKey, challenge.id);
}

export function readSavedAttempt(key: string): SavedChallengeAttempt | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as SavedChallengeAttempt;
    if (!value || typeof value.attemptToken !== "string" || !value.attemptToken || typeof value.localSaved !== "boolean") return null;
    if (value.run && ![value.run.score, value.run.correct, value.run.total, value.run.bestStreak, value.run.durationMs, value.run.createdAt].every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0)) return null;
    if (value.countryHits && (!Array.isArray(value.countryHits) || !value.countryHits.every((code) => typeof code === "string"))) return null;
    return value;
  } catch { return null; }
}

export function writeSavedAttempt(key: string, attempt: SavedChallengeAttempt) {
  try { sessionStorage.setItem(key, JSON.stringify(attempt)); } catch { /* In-memory retry still works when browser storage is unavailable. */ }
}
