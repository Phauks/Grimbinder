import { takesVoteTokens } from '#lib/core/rules/day/vote-weights.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'takesVoteTokens',
	about: 'Whether `seat` takes vote tokens from other players (the Beggar), a poisoned one too.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return takesVoteTokens(at.game, seat as string, at.characters);
	}
};
