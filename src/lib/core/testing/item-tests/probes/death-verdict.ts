import { deathVerdict, type DeathChoice } from '#lib/core/rules/night/night-deaths.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'deathVerdict',
	about:
		'Whether `seat` waking as `character` dies by its own death check after `choice` ({ seatId?, characterId? }): { kind, seatIds?, because }, or null when no check covers it.',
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
