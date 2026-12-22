import type { Character, CharacterId, Script } from '#lib/core/data/index.ts';

/** The characters on a game's script, in its order; one this device doesn't know is left out. */
export function scriptCharacters(
	script: Script,
	lookup: ReadonlyMap<CharacterId, Character> | undefined
): Character[] {
	return script.entries.flatMap((e): Character[] => {
		const c = e.kind === 'custom' ? e.character : lookup?.get(e.id);
		return c ? [c] : [];
	});
}
