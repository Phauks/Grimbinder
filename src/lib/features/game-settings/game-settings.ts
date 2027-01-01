/**
 * Settings for one game (Trevor, 2026-10-28: "pre-game settings ... like if they want
 * nomination tracking on or off for a game"): the few settings that change what the table
 * sees, or what the game records, so two games on one device may want them different. Each
 * one's value in Settings is the default a new game starts with.
 *
 * Kept on this device beside the game (like its game mode, game-mode-store.ts), so the game's
 * event log and saved format don't change. A game keeps every value, not only the changed
 * ones, so a later change in Settings never alters it. A value missing or unreadable (a game
 * from before a setting was added, or from before this record existed) is read from Settings,
 * which is how such a game always played.
 */
import { SETUP_LOOKS, type SetupLook } from '#lib/core/rules/game-phase.ts';
import {
	DAY_SECONDS_PER_ALIVE_MAX,
	DAY_SECONDS_PER_ALIVE_MIN,
	timerMinutesOf
} from '#lib/core/rules/day/day-timer.ts';
import {
	cleanNightChoices,
	cleanPrivateWith,
	cleanSeen,
	type TalkChoices
} from '#lib/core/sync/night-talk.ts';
import { parseSlowGame, type SlowGame } from '#lib/core/sync/slow-game.ts';
import type { Preferences } from '#lib/ui/preferences.ts';

/**
 * The Storyteller's choices about talking in the game's call (`TalkChoices`, Room Settings) are
 * there only once changed from what the game says, and have no default in Settings.
 */
export interface GameSettings extends TalkChoices {
	/** Who each player nominated today, and who nominated them. */
	trackNominations: boolean;
	/** What players' phones show beside Setup, before the first night. */
	setupForPlayers: SetupLook;
	/** Players' Day shows today's nominations and executions; off, phones are sent neither. */
	dayForPlayers: boolean;
	/**
	 * A nomination opens a vote on players' phones (features/nomination-vote). Not set, it
	 * follows the game's call, so it has no default in Settings.
	 */
	phoneVotes?: boolean;
	/** Calling the town opens the day's nominations on players' devices too. */
	nominationsWithTown: boolean;
	/**
	 * Played online, the players may choose someone to run the game once its Storyteller has been
	 * away for a few minutes (core/sync/room-stand-in.ts). A slow game has its own (`slow`).
	 */
	standIn: boolean;
	/** The day timer's starting seconds per living player. */
	timerPerPlayer: number;
	/** A fixed starting length in minutes in its place; 0 for the time per living player. */
	timerMinutes: number;
	/** Players' phones and the Public Town show the day timer's time beside its sun. */
	timerShowTime: boolean;
	/** The bag draw's choices. */
	requireName: boolean;
	holdToReveal: boolean;
	tileOrderRandom: boolean;
	slotMachine: boolean;
	/**
	 * The app runs the game, nobody hosts (Host: The app, Trevor 2026-12-17): its board shows
	 * the narrator, never the grimoire. Chosen on New game only, never in Settings.
	 */
	narrated: boolean;
	/** Played slowly, by text (plan M198). Chosen on New game only, never in Settings. */
	slow?: SlowGame;
}

export type GameSettingKey = keyof GameSettings;

/** The key a game's settings are stored under; the version goes up when a value's meaning changes. */
export const gameSettingsKey = (gameId: string) => `grim-games:game-settings:v1:${gameId}`;

/** The values a new game starts with: Settings' (or a profile's). */
export function settingsFrom(prefs: Preferences): GameSettings {
	return {
		trackNominations: prefs.assistance.trackNominations,
		setupForPlayers: prefs.setupForPlayers,
		dayForPlayers: prefs.dayForPlayers,
		nominationsWithTown: prefs.nominationsWithTown,
		standIn: prefs.standIn,
		timerPerPlayer: prefs.timerPerPlayer,
		timerMinutes: prefs.timerMinutes,
		timerShowTime: prefs.timerShowTime,
		requireName: prefs.requireName,
		holdToReveal: prefs.holdToReveal,
		tileOrderRandom: prefs.tileOrderRandom,
		slotMachine: prefs.slotMachine,
		narrated: false
	};
}

/** The same change as Settings stores it. */
export function asPreferences(
	change: Partial<GameSettings>,
	prefs: Preferences
): Partial<Preferences> {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars -- one game's own, never Settings'
	const { trackNominations, narrated, slow, phoneVotes, atNight, privateWith, seen, ...rest } =
		change;
	return {
		...rest,
		...(trackNominations === undefined
			? {}
			: { assistance: { ...prefs.assistance, trackNominations } })
	};
}

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/** A stored record read leniently: each value checked on its own, `fallback`'s where it fails. */
export function parseGameSettings(raw: unknown, fallback: GameSettings): GameSettings {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const seconds = r.timerPerPlayer;
	const atNight = cleanNightChoices(r.atNight);
	const privateWith = cleanPrivateWith(r.privateWith);
	const seen = cleanSeen(r.seen);
	const slow = parseSlowGame(r.slow);
	return {
		trackNominations: bool(r.trackNominations, fallback.trackNominations),
		setupForPlayers: (SETUP_LOOKS as readonly unknown[]).includes(r.setupForPlayers)
			? (r.setupForPlayers as SetupLook)
			: fallback.setupForPlayers,
		dayForPlayers: bool(r.dayForPlayers, fallback.dayForPlayers),
		...(typeof r.phoneVotes === 'boolean' ? { phoneVotes: r.phoneVotes } : {}),
		...(atNight ? { atNight } : {}),
		...(privateWith ? { privateWith } : {}),
		...(seen ? { seen } : {}),
		nominationsWithTown: bool(r.nominationsWithTown, fallback.nominationsWithTown),
		standIn: bool(r.standIn, fallback.standIn),
		timerPerPlayer:
			Number.isInteger(seconds) &&
			(seconds as number) >= DAY_SECONDS_PER_ALIVE_MIN &&
			(seconds as number) <= DAY_SECONDS_PER_ALIVE_MAX
				? (seconds as number)
				: fallback.timerPerPlayer,
		timerMinutes:
			r.timerMinutes === undefined ? fallback.timerMinutes : timerMinutesOf(r.timerMinutes),
		timerShowTime: bool(r.timerShowTime, fallback.timerShowTime),
		requireName: bool(r.requireName, fallback.requireName),
		holdToReveal: bool(r.holdToReveal, fallback.holdToReveal),
		tileOrderRandom: bool(r.tileOrderRandom, fallback.tileOrderRandom),
		slotMachine: bool(r.slotMachine, fallback.slotMachine),
		narrated: bool(r.narrated, fallback.narrated),
		...(slow ? { slow } : {})
	};
}
