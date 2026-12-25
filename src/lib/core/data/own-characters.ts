/**
 * Which characters written in a script are its game's own (Classic Werewolf's Seer), not custom
 * (Trevor, 2026-12-17: "custom characters are simply those who are not bundled with the base
 * game"): a bundled game's, as its scripts write them; the Library's, as the game's file does;
 * and every one of a game this device has only from the script, which carries it whole (Trevor,
 * 2026-12-23: games are Workshop items, and play as they did built in).
 */
import { isBundledGame } from './ruleset/index.ts';
import { libraryGame, type LibraryGame } from './ruleset/moved-games.ts';
import { bundledScriptsOf, canonical, isBundledGameCharacter } from './script-collections.ts';
import type { Character, CharacterId, ScriptMeta } from './types.ts';
import type { Json } from './validate.ts';

/** How `script.ts` writes and loads characters, passed in as it calls this while loading. */
interface Reader {
	written: (character: Character) => Json;
	load: (script: readonly unknown[]) => readonly Character[];
}

/** Sets `game` on each of the game's own among `raws`: a script's characters and their entries. */
export function markOwnCharacters(
	raws: ReadonlyMap<Character, Json>,
	meta: Pick<ScriptMeta, 'game' | 'ruleset'>,
	reader: Reader
): void {
	const { game: carried, ruleset: game } = meta;
	if (carried && !isBundledGame(carried.id)) {
		const library = libraryGame(carried.id);
		// Another version's characters may differ from the Library's, so there is no telling.
		const known =
			library?.ruleset.version === carried.version ? libraryShapes(library, reader) : undefined;
		for (const [character, raw] of raws) {
			const own = known?.get(character.id);
			if (known && !own?.texts.has(plain(raw)) && !own?.texts.has(plain(reader.written(character))))
				continue;
			character.game = carried.id;
			// A script from when the app brought the game names no picture.
			if (own?.image && !character.image) character.image = own.image;
		}
		return;
	}
	if (!game) return;
	const written = bundledShapes(game, reader);
	for (const [character, raw] of raws)
		if (
			isBundledGameCharacter(game, raw) ||
			written.get(character.id) === canonical(reader.written(character))
		)
			character.game = game;
}

/** A character's entry as text without its picture, which changes nothing it does. */
const plain = (entry: Json): string => canonical({ ...entry, image: undefined });

interface OwnShapes {
	/** Its entry in the game's file, and the same as `homebrewJson` writes it. */
	texts: Set<string>;
	image?: Character['image'];
}

/** The Library's game's characters, each as it may be written on a script. */
const LIBRARY = new WeakMap<LibraryGame, Map<CharacterId, OwnShapes>>();
function libraryShapes(game: LibraryGame, { written, load }: Reader): Map<CharacterId, OwnShapes> {
	const known = LIBRARY.get(game);
	if (known) return known;
	const shapes = new Map<CharacterId, OwnShapes>();
	LIBRARY.set(game, shapes); // first, so loading its characters below can't loop
	const entries = new Map(game.characters.map((entry) => [entry.id, entry as Json]));
	for (const character of load([
		{ id: '_meta', name: '', game: game.ruleset },
		...entries.values()
	])) {
		const entry = entries.get(character.id);
		const texts = new Set([plain(written(character)), ...(entry ? [plain(entry)] : [])]);
		shapes.set(character.id, { texts, image: character.image });
	}
	return shapes;
}

/** A game's own characters as `homebrewJson` writes them, so a saved copy stays the game's own. */
const BUNDLED = new Map<string, Map<CharacterId, string>>();
function bundledShapes(game: string, { written, load }: Reader): Map<CharacterId, string> {
	const known = BUNDLED.get(game);
	if (known) return known;
	const shapes = new Map<CharacterId, string>();
	BUNDLED.set(game, shapes); // first, so loading a bundled script below can't loop
	for (const json of bundledScriptsOf(game))
		for (const character of load(json)) shapes.set(character.id, canonical(written(character)));
	return shapes;
}
