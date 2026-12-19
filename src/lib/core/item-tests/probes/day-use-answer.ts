import { dayUseAnswer } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseAnswer',
	about:
		'What `seat` as `character` may be told for a day ability used on `target`: { kind: right or wrong, demons }, any or dead; null for no such answer.',
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' }, target: { kind: 'seat' } },
	run: (input, { seat, character, target }) => {
		const at = gameOf(input);
		return dayUseAnswer(
			at.game,
			seat as string,
			character as string,
			target as string,
			at.characters
		);
	}
};
