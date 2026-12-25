/**
 * The Workshop achievements file (Trevor, 2026-12-18): a set of achievements for one game, as
 * plain JSON anyone can write by hand:
 *
 *     { "kind": "achievements", "format": 1, "id": "milestones", "name": "Milestones",
 *       "game": "botc",
 *       "achievements": [
 *         { "id": "regular", "name": "Regular", "check": { "kind": "gamesPlayed", "count": 10 } },
 *         { "id": "listener", "name": "Good listener", "character": "empath",
 *           "check": { "kind": "playedAs", "character": "empath" } } ] }
 *
 * A check is one of the fixed kinds in `types.ts`, read here field by field: anything else in a
 * file is left out, so a set is only ever data for the app's own checks (shared files are data,
 * never code).
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { Achievement, AchievementSet, Check, GameFacts } from './types.ts';

export const ACHIEVEMENTS_KIND = 'achievements';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const ACHIEVEMENTS_FORMAT = 1;
export const MAX_ACHIEVEMENTS = 200;
export const MAX_SET_NAME = 60;
export const MAX_SET_AUTHOR = 60;
export const MAX_SET_ABOUT = 2000;
export const MAX_ACHIEVEMENT_NAME = 60;
export const MAX_ACHIEVEMENT_ABOUT = 200;
/** The most games a check may ask for. */
export const MAX_GAMES = 10_000;
/** The most players or days a fact may ask for. */
const MAX_FACT_NUMBER = 1000;
/** An achievement id: lower-case letters, digits and hyphens. */
export const ACHIEVEMENT_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
/** A game (ruleset) id, as the Workshop writes them. */
const GAME_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
/** A character, type or team id as scripts and rulesets write them. */
const TERM_ID = /^[A-Za-z0-9_-]{1,80}$/;
/** An end reason as records name them (`demon-dead`, `character:saint`). */
const END_REASON = /^[a-z0-9-]{1,40}(:[A-Za-z0-9_-]{1,80})?$/;

export type AchievementsProblem =
	| 'not-achievements'
	| 'other-format'
	| 'no-id'
	| 'no-name'
	| 'too-long'
	| 'no-game'
	| 'none'
	| 'too-many'
	| 'bad-achievement'
	| 'same-id';

export type AchievementsRead =
	{ ok: true; set: AchievementSet } | { ok: false; problem: AchievementsProblem; where?: string };

/** Whether parsed JSON says it is an achievements file (of any format). */
export function isAchievementsFile(json: unknown): boolean {
	return isObject(json) && json.kind === ACHIEVEMENTS_KIND;
}

const fail = (problem: AchievementsProblem, where?: string): AchievementsRead => ({
	ok: false,
	problem,
	...(where ? { where } : {})
});

const count = (value: unknown, min: number, max: number): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const term = (value: unknown): value is string => typeof value === 'string' && TERM_ID.test(value);

function text(value: unknown, max: number): string | undefined | false {
	if (value === undefined) return undefined;
	if (typeof value !== 'string') return false;
	const trimmed = value.trim();
	if (trimmed.length > max) return false;
	return trimmed || undefined;
}

/** Facts from a file, or undefined when any is wrong (none at all is wrong too). */
function readFacts(value: unknown): GameFacts | undefined {
	if (!isObject(value)) return undefined;
	const facts: GameFacts = {};
	for (const [key, fact] of Object.entries(value)) {
		switch (key) {
			case 'ruleCharacter':
			case 'characterInPlay':
				if (!term(fact)) return undefined;
				facts[key] = fact;
				break;
			case 'endReason':
				if (typeof fact !== 'string' || !END_REASON.test(fact)) return undefined;
				facts.endReason = fact;
				break;
			case 'finalThree':
				if (fact !== true) return undefined;
				facts.finalThree = true;
				break;
			case 'minPlayers':
			case 'minDays':
				if (!count(fact, 0, MAX_FACT_NUMBER)) return undefined;
				facts[key] = fact;
				break;
			default:
				return undefined;
		}
	}
	return Object.keys(facts).length ? facts : undefined;
}

/** `won` is either left out or true. */
const wonOf = (value: unknown): { won?: true } | undefined =>
	value === undefined ? {} : value === true ? { won: true } : undefined;

/** A check from a file, or undefined when it isn't one of the app's own checks. */
function readCheck(value: unknown): Check | undefined {
	if (!isObject(value)) return undefined;
	const allowed = (...keys: string[]) =>
		Object.keys(value).every((k) => ['kind', ...keys].includes(k));
	switch (value.kind) {
		case 'playedAs':
			return allowed('character') && term(value.character)
				? { kind: 'playedAs', character: value.character }
				: undefined;
		case 'playedType': {
			const won = wonOf(value.won);
			return allowed('type', 'won') && term(value.type) && won
				? { kind: 'playedType', type: value.type, ...won }
				: undefined;
		}
		case 'playedTeam': {
			const won = wonOf(value.won);
			return allowed('team', 'won') && term(value.team) && won
				? { kind: 'playedTeam', team: value.team, ...won }
				: undefined;
		}
		case 'changed':
			return allowed('what') && (value.what === 'character' || value.what === 'alignment')
				? { kind: 'changed', what: value.what }
				: undefined;
		case 'inGame': {
			const where = readFacts(value.where);
			return allowed('where') && where ? { kind: 'inGame', where } : undefined;
		}
		case 'gamesPlayed': {
			if (!allowed('count', 'as', 'where') || !count(value.count, 1, MAX_GAMES)) return undefined;
			const as = value.as;
			if (as !== undefined && as !== 'player' && as !== 'storyteller') return undefined;
			const where = value.where === undefined ? undefined : readFacts(value.where);
			if (value.where !== undefined && !where) return undefined;
			return {
				kind: 'gamesPlayed',
				count: value.count,
				...(as ? { as } : {}),
				...(where ? { where } : {})
			};
		}
		default:
			return undefined;
	}
}

function readAchievement(value: unknown): Achievement | undefined {
	if (!isObject(value)) return undefined;
	if (typeof value.id !== 'string' || !ACHIEVEMENT_ID.test(value.id)) return undefined;
	const name = text(value.name, MAX_ACHIEVEMENT_NAME);
	const about = text(value.about, MAX_ACHIEVEMENT_ABOUT);
	if (!name || about === false) return undefined;
	if (value.character !== undefined && !term(value.character)) return undefined;
	if (value.hidden !== undefined && typeof value.hidden !== 'boolean') return undefined;
	const check = readCheck(value.check);
	if (!check) return undefined;
	return {
		id: value.id,
		name,
		...(about ? { about } : {}),
		...(value.character === undefined ? {} : { character: value.character }),
		...(value.hidden ? { hidden: true } : {}),
		check
	};
}

/** A set from parsed JSON, or what is wrong with it (`where` names the achievement). */
export function readAchievementSet(json: unknown): AchievementsRead {
	if (!isAchievementsFile(json)) return fail('not-achievements');
	const file = json as Record<string, unknown>;
	if (file.format !== ACHIEVEMENTS_FORMAT) return fail('other-format');
	if (typeof file.id !== 'string' || !ACHIEVEMENT_ID.test(file.id)) return fail('no-id', 'id');
	const name = text(file.name, MAX_SET_NAME);
	if (name === false) return fail('too-long', 'name');
	if (!name) return fail('no-name', 'name');
	const author = text(file.author, MAX_SET_AUTHOR);
	if (author === false) return fail('too-long', 'author');
	const about = text(file.about, MAX_SET_ABOUT);
	if (about === false) return fail('too-long', 'about');
	if (typeof file.game !== 'string' || !GAME_ID.test(file.game)) return fail('no-game', 'game');
	const list = file.achievements;
	if (!Array.isArray(list) || list.length === 0) return fail('none', 'achievements');
	if (list.length > MAX_ACHIEVEMENTS) return fail('too-many', 'achievements');
	const achievements: Achievement[] = [];
	const ids = new Set<string>();
	for (const [index, raw] of list.entries()) {
		const achievement = readAchievement(raw);
		if (!achievement) {
			const id = isObject(raw) && typeof raw.id === 'string' ? raw.id.slice(0, 60) : undefined;
			return fail('bad-achievement', id ?? String(index + 1));
		}
		if (ids.has(achievement.id)) return fail('same-id', achievement.id);
		ids.add(achievement.id);
		achievements.push(achievement);
	}
	return {
		ok: true,
		set: {
			id: file.id,
			name,
			...(author ? { author } : {}),
			...(about ? { about } : {}),
			game: file.game,
			achievements
		}
	};
}

/** The set as a file, as Download saves it and the Workshop stores it. */
export function achievementSetFile(set: AchievementSet): Record<string, unknown> {
	return { kind: ACHIEVEMENTS_KIND, format: ACHIEVEMENTS_FORMAT, ...set };
}

/** The set as file text. */
export const achievementSetText = (set: AchievementSet): string =>
	JSON.stringify(achievementSetFile(set));
