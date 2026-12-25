import { characterIn } from '#lib/core/workshop/languages/shown-words.ts';
import { readWords } from '#lib/features/scripts/shown-script.ts';
import type { Character, CharacterId, Script } from '#lib/core/data/index.ts';

/** The characters on a game's script as this reader sees them, in its order; one this device doesn't know is left out. */
export function scriptCharacters(
	script: Script,
	lookup: ReadonlyMap<CharacterId, Character> | undefined
): Character[] {
	const words = readWords(script.languages);
	return script.entries.flatMap((e): Character[] => {
		const c = e.kind === 'custom' ? characterIn(e.character, words) : lookup?.get(e.id);
		return c ? [c] : [];
	});
}
