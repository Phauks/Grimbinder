import { isCustomCharacter } from '#lib/core/data/character-type.ts';
import type { Probe } from './probe.ts';

/** The script's custom characters, by id: neither official nor the game's own (bundled) ones. */
export const probe: Probe = {
	id: 'script.custom',
	about: "The ids of the script's custom characters, neither official nor the game's own.",
	game: false,
	args: {},
	run: ({ script }) =>
		script.entries.flatMap((e) =>
			e.kind === 'custom' && isCustomCharacter(e.character) ? [e.character.id] : []
		)
};
