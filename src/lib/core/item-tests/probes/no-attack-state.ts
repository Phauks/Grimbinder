import { noAttackState } from '#lib/core/rules/night/demon-attack.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'noAttackState',
	about:
		"The no-attack rule's state for the Demon at `seat`: { pending?, finalNight }; null for other players or with no such rule in play.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return noAttackState(at.game, seat as string, at.characters) ?? null;
	}
};
