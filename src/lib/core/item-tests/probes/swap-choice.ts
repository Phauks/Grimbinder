import { swapChoice } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'swapChoice',
	about:
		'What `character` choosing `chosen` tonight does when it swaps with the Demon: { seatId, withSeatId, mark }, as a SwapCharacters command takes them; null when nothing happens.',
	game: true,
	args: { character: { kind: 'character' }, chosen: { kind: 'seat' } },
	run: (input, { character, chosen }) => {
		const at = gameOf(input);
		return swapChoice(at.game, character as string, chosen as string, at.characters);
	}
};
