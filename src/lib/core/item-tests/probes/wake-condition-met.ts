import { wakeConditionMet } from '#lib/core/rules/night/wakes-when.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'wakeConditionMet',
	about:
		"Whether `character`'s condition to wake tonight (its rules' `wakesWhen`) holds for `holder`, with `diedTonight` the seats that died tonight and `became` those whose character changed; true when it has none.",
	game: true,
	args: {
		character: { kind: 'character' },
		holder: { kind: 'seat' },
		diedTonight: { kind: 'seats', optional: true },
		became: { kind: 'seats', optional: true }
	},
	run: (input, { character, holder, diedTonight, became }) => {
		const at = gameOf(input);
		return wakeConditionMet(
			at.game,
			character as string,
			holder as string,
			at.characters,
			new Set((diedTonight as string[] | undefined) ?? []),
			new Set((became as string[] | undefined) ?? [])
		);
	}
};
