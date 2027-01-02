/**
 * Game alerts (M173, Trevor, 2026-12-23): the public games an account wants to hear about, and
 * the push that says one opened. A game is weighed by when it starts, so one listed at noon for
 * the evening reaches those who play evenings; the hours are the account's own time zone's.
 */
import { PUBLIC_GAMES_API, PUBLIC_LANGUAGES, type PublicLanguage } from './public-games.ts';
import { timeZone } from '../schedule/schedule.ts';

/** `GET` answers a `GameAlertState`; `PUT {alert}` keeps one, or with null lets it go. */
export const GAME_ALERTS_API = `${PUBLIC_GAMES_API}/alerts`;

const DAY_MINUTES = 24 * 60;
const MAX_GAMES = 50;

export interface GameAlert {
	/** Ruleset ids; none for any game. */
	games: string[];
	/** None for any language. */
	languages: PublicLanguage[];
	/** Days of the week, 0 for Sunday; none for any day. */
	days: number[];
	/**
	 * Minutes after midnight. Until before From goes past midnight, as part of the day it began
	 * on; the same time for both is the whole day.
	 */
	from: number;
	until: number;
	/** The IANA time zone the days and times are in. */
	zone: string;
}

export interface GameAlertState {
	alert: GameAlert | null;
}

const isMinute = (value: unknown): value is number =>
	Number.isInteger(value) && (value as number) >= 0 && (value as number) < DAY_MINUTES;

/** An alert as a device sent it, checked; undefined when anything is wrong. */
export function parseGameAlert(value: unknown): GameAlert | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { games, languages, days, from, until, zone } = value as Record<string, unknown>;
	if (!Array.isArray(games) || !Array.isArray(languages) || !Array.isArray(days)) return undefined;
	if (games.length > MAX_GAMES) return undefined;
	if (!games.every((id) => typeof id === 'string' && /^[a-z0-9_-]{1,64}$/i.test(id))) {
		return undefined;
	}
	if (!languages.every((language) => PUBLIC_LANGUAGES.includes(language))) return undefined;
	if (!days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)) return undefined;
	const checked = timeZone(zone);
	if (!isMinute(from) || !isMinute(until) || !checked) return undefined;
	return {
		games: [...new Set(games as string[])],
		languages: PUBLIC_LANGUAGES.filter((language) => languages.includes(language)),
		days: [...new Set(days as number[])].sort(),
		from,
		until,
		zone: checked
	};
}

/** The day of the week and the minutes after midnight at `at` in a time zone. */
function clockIn(zone: string, at: number): { day: number; minutes: number } {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: zone,
		weekday: 'short',
		hour: 'numeric',
		minute: 'numeric',
		hourCycle: 'h23'
	}).formatToParts(at);
	const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
	return {
		day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(part('weekday')),
		minutes: Number(part('hour')) * 60 + Number(part('minute'))
	};
}

/** Whether an alert is for a game, by its ruleset, its language and when it starts. */
export function alertWants(
	alert: GameAlert,
	game: { id: string | undefined; language: PublicLanguage; startsAt: number }
): boolean {
	if (alert.games.length && !(game.id && alert.games.includes(game.id))) return false;
	if (alert.languages.length && !alert.languages.includes(game.language)) return false;
	const { day, minutes } = clockIn(alert.zone, game.startsAt);
	const onDay = (d: number) => alert.days.length === 0 || alert.days.includes(d);
	const { from, until } = alert;
	if (from === until) return onDay(day);
	if (from < until) return onDay(day) && minutes >= from && minutes <= until;
	return (minutes >= from && onDay(day)) || (minutes <= until && onDay((day + 6) % 7));
}

/**
 * A public game opened. Only what its place in the open list shows: its code, name and game.
 * Sent only to devices turned on for game alerts, so to app versions that know it.
 */
export interface PublicGamePushMessage {
	type: 'public-game';
	code: string;
	name: string;
	/** The game it plays, by name. */
	game: string;
}

/** Worth hearing until it starts, and for half an hour when that is now. */
export const publicGameTtl = (startsAt: number, now: number) =>
	Math.max(30 * 60, Math.round((startsAt - now) / 1000));

/** Where a notification opens: the game's own page. */
export const publicGamePagePath = (code: string) => `/public-games/${code}`;

export const isPublicGamePagePath = (path: unknown): path is string =>
	typeof path === 'string' && /^\/public-games\/[0-9]{6}$/.test(path);
