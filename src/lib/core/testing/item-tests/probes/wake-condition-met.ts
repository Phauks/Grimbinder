import { wakeConditionMet } from '#lib/core/rules/night/wakes-when.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'wakeConditionMet',
	about:
		"Whether `character`'s step wakes `seat` tonight by its wake rule, with the seats `diedTonight` (and those that `became` a character).",
	game: true,
	args: {
		character: { kind: 'character' },
		seat: { kind: 'seat' },
		diedTonight: { kind: 'seats' },
		became: { kind: 'seats', optional: true }
	},
	run: (input, { character, seat, diedTonight, became }) => {
		const at = gameOf(input);
		return wakeConditionMet(
			at.game,
			character as string,
			seat as string,
			at.characters,
			new Set(diedTonight as string[]),
			new Set((became as string[] | undefined) ?? [])
		);
	}
};
