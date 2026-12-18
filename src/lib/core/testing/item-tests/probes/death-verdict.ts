import { deathVerdict, type DeathChoice } from '#lib/core/rules/night/night-deaths.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'deathVerdict',
	about:
		"Who dies from `characterId`'s ability used by `seatId` on `choice` ({ seatId, characterId }), such as { kind: 'no-death', because }; null for a character it does not cover.",
	game: true,
	args: {
		seatId: { kind: 'seat' },
		characterId: { kind: 'character' },
		choice: { kind: 'any' }
	},
	run: (input, { seatId, characterId, choice }) => {
		const at = gameOf(input);
		return deathVerdict(
			at.game,
			seatId as string,
			characterId as string,
			choice as DeathChoice,
			at.characters
		);
	}
};
