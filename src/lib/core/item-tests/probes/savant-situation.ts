import { savantSituation } from '#lib/core/rules/savant/savant.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'savantSituation',
	about:
		'What the Savant at `seat` may be told now: its `mode` ("both-true", ...) and why, such as the Storyteller visited.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return savantSituation(at.game, seat as string, at.characters);
	}
};
