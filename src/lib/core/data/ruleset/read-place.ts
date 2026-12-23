/**
 * Reads the file of a secret word game of places (Trevor, 2026-12-22, the plan for every game in
 * one format): the header, teams, roles and setup are read by the same checks as every other
 * game's (`read.ts`), and its places, questions and points here. As with the other games the app
 * runs itself, every check is something that would leave a table stuck.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { PLACE_PARTS } from './place-parts.ts';
import { checkDealing, readHeader, readParts, type GameHeader } from './read.ts';

export type PlaceParts = {
	[K in keyof typeof PLACE_PARTS]: SpecValue<(typeof PLACE_PARTS)[K]['spec']>;
};

/** A game of places: its name and where its rules come from, then every part. */
export type PlaceRules = GameHeader & PlaceParts;

/** The most a file may ask of a table, whoever wrote it, well past any published game's. */
const MOST = { players: 20, places: 100, roles: 20, name: 60, seconds: 99 * 60, points: 99 };

type Add = (key: string, message: string) => void;

/** `raw` as a game of places' file, or every problem found in it. */
export function readPlace(
	raw: unknown
): { ok: true; rules: PlaceRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readPlaceParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** A game of places' parts, read under `path` as `readGameParts` reads a board game's. */
export function readPlaceParts(raw: unknown, path: string, issues: Issues): PlaceParts | undefined {
	const parts = readParts(PLACE_PARTS, raw, path, issues, true) as PlaceParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	const add: Add = (key, message) => issues.add(path ? `${path}.${key}` : key, message);
	for (const check of [checkSize, checkDealing, checkRoles, checkPlaces]) {
		check(parts, add);
		if (issues.list.length > before) return undefined;
	}
	return parts;
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledPlace(raw: unknown): PlaceRules {
	const read = readPlace(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.rules;
}

/** Numbers within `MOST`, checked first so no later check loops over a huge one. */
function checkSize({ setup, places, questions, points }: PlaceParts, add: Add): void {
	const most = (key: string, count: number, limit: number) => {
		if (count > limit) add(key, `no more than ${limit}`);
	};
	most('setup.max', setup.max, MOST.players);
	most('places', places.length, MOST.places);
	places.forEach((place, i) => most(`places[${i}].roles`, place.roles?.length ?? 0, MOST.roles));
	most('questions.seconds', questions.seconds, MOST.seconds);
	for (const [why, count] of Object.entries(points)) {
		most(`points.${why}`, count, MOST.points);
		if (count < 0) add(`points.${why}`, 'must be at least 0');
	}
}

/** One player who doesn't know the place at every table, and everyone else on another side. */
function checkRoles({ types, setup }: PlaceParts, add: Add): void {
	const rest = types.filter((type) => type.rest);
	if (types.length !== 2 || rest.length !== 1)
		return add('types', 'exactly two, one of them the rest');
	if (types[0].alignment === types[1].alignment)
		add('types[1].alignment', 'must be another side than the other role’s');
	if (setup.kind !== 'free')
		add('setup.kind', 'must be free: one player doesn’t know the place at every table');
	if (setup.min < 3) add('setup.min', 'must be at least 3');
}

/** Two places or more, told apart by their names, which a player picks one of. */
function checkPlaces({ places }: PlaceParts, add: Add): void {
	if (places.length < 2) add('places', 'must have at least 2');
	const names = new Set<string>();
	places.forEach(({ name, roles }, i) => {
		const plain = name.trim().toLowerCase();
		if (!plain) add(`places[${i}].name`, 'must not be empty');
		else if (name.length > MOST.name) add(`places[${i}].name`, `no longer than ${MOST.name}`);
		else if (names.has(plain)) add(`places[${i}].name`, 'another place has this name');
		names.add(plain);
		if (roles && (!roles.length || roles.some((role) => !role.trim())))
			add(`places[${i}].roles`, 'must each have a name');
	});
}
