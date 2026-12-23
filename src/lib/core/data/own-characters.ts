/**
 * Which characters written in a script are its game's own (Classic Werewolf's Seer), not custom
 * (Trevor, 2026-12-17: "custom characters are simply those who are not bundled with the base
 * game"): a bundled game's, as its scripts write them, and every one of a game from a file,
 * whose scripts carry it whole (Trevor, 2026-12-23: games are Workshop items, and play as they
 * did built in).
 */
import { rulesetById } from './ruleset/index.ts';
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
	if (meta.game && !rulesetById(meta.game.id)) {
		for (const character of raws.keys()) character.game = meta.game.id;
		return;
	}
	const game = meta.ruleset;
	if (!game) return;
	const written = writtenShapes(game, reader);
	for (const [character, raw] of raws)
		if (
			isBundledGameCharacter(game, raw) ||
			written.get(character.id) === canonical(reader.written(character))
		)
			character.game = game;
}

/** A game's own characters as `homebrewJson` writes them, so a saved copy stays the game's own. */
const WRITTEN = new Map<string, Map<CharacterId, string>>();
function writtenShapes(game: string, { written, load }: Reader): Map<CharacterId, string> {
	const known = WRITTEN.get(game);
	if (known) return known;
	const shapes = new Map<CharacterId, string>();
	WRITTEN.set(game, shapes); // first, so loading a bundled script below can't loop
	for (const json of bundledScriptsOf(game))
		for (const character of load(json)) shapes.set(character.id, canonical(written(character)));
	return shapes;
}
