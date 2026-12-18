import { wakeConditionMet } from '#lib/core/rules/night/wakes-when.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'wakeConditionMet',
	about:
		"Whether `character`'s own condition for waking (`wakesWhen`) holds tonight for the `seat` holding it; `diedTonight` and `became` are the seats that died or changed character since the day began (none when left out).",
	game: true,
	args: {
		character: { kind: 'character' },
		seat: { kind: 'seat' },
		diedTonight: { kind: 'seats', optional: true },
		became: { kind: 'seats', optional: true }
	},
	run: (input, { character, seat, diedTonight, became }) => {
		const at = gameOf(input);
		return wakeConditionMet(
			at.game,
			character as string,
			seat as string,
			at.characters,
			new Set((diedTonight as string[] | undefined) ?? []),
			new Set((became as string[] | undefined) ?? [])
		);
	}
};
