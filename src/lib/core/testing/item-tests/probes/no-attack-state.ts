import { noAttackState } from '#lib/core/rules/night/demon-attack.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'noAttackState',
	about:
		"The no-attack rule's state for the Demon at `seatId`: { pending?, finalNight }; null for other players or with no such rule in play.",
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return noAttackState(at.game, seatId as string, at.characters) ?? null;
	}
};
