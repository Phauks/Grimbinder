import { wakeConditionMet } from '#lib/core/rules/night/wakes-when.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'wakeConditionMet',
	about:
		"Whether `characterId`'s condition for waking holds tonight for `holder`, with `diedTonight` the seats that died since the New day (none when left out).",
	game: true,
	args: {
		characterId: { kind: 'character' },
		holder: { kind: 'seat' },
		diedTonight: { kind: 'seats', optional: true }
	},
	run: (input, { characterId, holder, diedTonight }) => {
		const at = gameOf(input);
		return wakeConditionMet(
			at.game,
			characterId as string,
			holder as string,
			at.characters,
			new Set((diedTonight as string[] | undefined) ?? [])
		);
	}
};
