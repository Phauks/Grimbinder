import { takesNote } from '#lib/core/rules/night/shown-to.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'takesNote',
	about:
		"Whether `reminder` ({ characterId, label }) carries the Storyteller's own words (its character's `noteOn`).",
	game: true,
	args: { reminder: { kind: 'any' } },
	run: (input, { reminder }) => {
		const at = gameOf(input);
		return takesNote(at.game, reminder as { characterId: string; label: string }, at.characters);
	}
};
