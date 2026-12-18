import { learnedRoles } from '#lib/core/rules/night/info/learned-roles.ts';
import { infoPicker } from '#lib/core/rules/night/info/picker.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'learnedRoles',
	about:
		'The rows (target, characterIds, marked...) `seat` waking as `character` may be shown tonight, for a player-and-character picker; null for any other picker or none.',
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' } },
	run: (input, { seat, character }) => {
		const at = gameOf(input);
		const picker = infoPicker(at.game, seat as string, character as string, at.characters);
		return picker ? learnedRoles(at.game, picker, at.characters) : null;
	}
};
