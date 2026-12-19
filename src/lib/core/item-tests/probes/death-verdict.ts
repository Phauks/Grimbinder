import { deathVerdict, type DeathChoice } from '#lib/core/rules/night/night-deaths.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'deathVerdict',
	about:
		"Who dies from `character`'s ability used by `seat` on `choice` ({ seatId, characterId }), such as { kind: 'no-death', because }; null for a character it does not cover.",
	game: true,
	args: {
		seat: { kind: 'seat' },
		character: { kind: 'character' },
		choice: { kind: 'any' }
	},
	run: (input, { seat, character, choice }) => {
		const at = gameOf(input);
		return deathVerdict(
			at.game,
			seat as string,
			character as string,
			choice as DeathChoice,
			at.characters
		);
	}
};
