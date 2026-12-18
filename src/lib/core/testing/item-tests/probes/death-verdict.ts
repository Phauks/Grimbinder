import { deathVerdict, type DeathChoice } from '#lib/core/rules/night/night-deaths.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'deathVerdict',
	about:
		'Whether `seat` waking as `character` kills with `choice` (such as { "seatId": "@2" }): its kind, the seats and why; null when the character makes no such check.',
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' }, choice: { kind: 'any' } },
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
