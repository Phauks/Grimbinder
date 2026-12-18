import { madAsChoice } from '#lib/core/rules/abilities/mad-as.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'madAsChoice',
	about:
		'The Mad reminders `by` placed that each name a character to be mad about: { tokens: { seatId, reminderId, madAs? } }, or null.',
	game: true,
	args: { by: { kind: 'character' } },
	run: (input, { by }) => {
		const at = gameOf(input);
		return madAsChoice(at.game, by as string, at.characters);
	}
};
