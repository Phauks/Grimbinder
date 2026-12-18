import { dayUseAnswer } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseAnswer',
	about:
		'What `seatId` as `characterId` may be told for a day ability used on `target`: { kind: right or wrong, demons }, any or dead; null for no such answer.',
	game: true,
	args: { seatId: { kind: 'seat' }, characterId: { kind: 'character' }, target: { kind: 'seat' } },
	run: (input, { seatId, characterId, target }) => {
		const at = gameOf(input);
		return dayUseAnswer(
			at.game,
			seatId as string,
			characterId as string,
			target as string,
			at.characters
		);
	}
};
