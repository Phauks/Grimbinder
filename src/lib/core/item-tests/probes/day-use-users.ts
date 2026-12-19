import { dayUseUsers } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseUsers',
	about:
		"The seats that have used `character`'s day ability this game, in the order they first did.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => dayUseUsers(gameOf(input).game, character as string)
};
