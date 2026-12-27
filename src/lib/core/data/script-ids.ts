/**
 * Characters a script names by id alone, as TPI's format has them: the script says who is on it
 * and leaves what they do to the game. The game is the one the script names, or, when it names
 * none, the one on this device that knows the most of its characters. Their entries are written
 * out from the game's file, so from there on the script is like any other of that game. Those of
 * the game that comes with the app stay ids: every device has it.
 */
import { libraryGame, libraryGames, type LibraryGame } from './ruleset/moved-games.ts';
import { normaliseCharacterId } from './parse.ts';
import { scriptGame } from './script-game.ts';
import { isObject, type Json } from './validate.ts';

const isMeta = (entry: unknown): boolean =>
	isObject(entry) && typeof entry.id === 'string' && normaliseCharacterId(entry.id) === 'meta';

/** The id of an entry that only names its character; undefined for one written out in full. */
export function namedId(entry: unknown): string | undefined {
	if (typeof entry === 'string') return entry === '_meta' ? undefined : entry;
	if (!isObject(entry) || isMeta(entry)) return undefined;
	if (entry.team !== undefined || entry.ability !== undefined) return undefined;
	const { id, name } = entry;
	return typeof id === 'string' ? id : typeof name === 'string' ? name : undefined;
}

const ENTRIES = new WeakMap<LibraryGame, ReadonlyMap<string, Json>>();
/** A game's characters as its file writes them, by the id a script may spell its own way. */
function entriesOf(game: LibraryGame): ReadonlyMap<string, Json> {
	let entries = ENTRIES.get(game);
	if (!entries) {
		entries = new Map(
			game.characters.map((c) => [normaliseCharacterId(String(c.id)), c as Json] as const)
		);
		ENTRIES.set(game, entries);
	}
	return entries;
}

/** The game that knows the most of `ids`, the first of those that know as many. */
function gameKnowing(ids: readonly string[]): LibraryGame | undefined {
	let best: LibraryGame | undefined;
	let most = 0;
	for (const game of libraryGames()) {
		const entries = entriesOf(game);
		const known = ids.filter((id) => entries.has(id)).length;
		if (known > most) [best, most] = [game, known];
	}
	return best;
}

/** The entry with what the script adds to it: jinxes of its own. */
function filled(entry: unknown, whole: Json): Json {
	const own = isObject(entry) && Array.isArray(entry.jinxes) ? (entry.jinxes as unknown[]) : [];
	if (!own.length) return whole;
	const given = Array.isArray(whole.jinxes) ? (whole.jinxes as unknown[]) : [];
	return { ...whole, jinxes: [...given, ...own] };
}

/**
 * `list` with the characters it only names written out from its game, and the game it was found
 * to play. The same list when it names none, plays the app's own game, or no game here has any of
 * them.
 */
export function withNamedCharacters(list: readonly unknown[]): readonly unknown[] {
	const ids = list.flatMap((entry) => {
		const id = namedId(entry);
		return id === undefined ? [] : [normaliseCharacterId(id)];
	});
	if (!ids.length) return list;
	const says = scriptGame(list);
	const game = says === undefined ? gameKnowing(ids) : libraryGame(says);
	// The app's own game is what a script that names none plays: its characters stay ids, so the
	// script stays short enough for one QR code and reads the same each time it is saved.
	if (!game || (says === undefined && game.comesWithApp)) return list;
	const entries = entriesOf(game);
	const written = list.map((entry) => {
		const id = namedId(entry);
		const whole = id === undefined ? undefined : entries.get(normaliseCharacterId(id));
		return whole ? filled(entry, whole) : entry;
	});
	if (says !== undefined) return written;
	const at = written.findIndex(isMeta);
	// Last, so each entry keeps the place its problems are reported at.
	if (at < 0) return [...written, { id: '_meta', game: game.ruleset }];
	return written.with(at, { ...(written[at] as Json), game: game.ruleset });
}
