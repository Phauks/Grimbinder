import { learnedRoles } from '#lib/core/rules/night/info/learned-roles.ts';
import { infoPicker } from '#lib/core/rules/night/info/picker.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'learnedRoles',
	about:
		'The players and characters `seat` waking as `character` may be shown tonight (or on `night`): { rows: [{ target, other, characterIds, marked }] }; null without such a picker.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'], optional: true }
	},
	run: (input, { seat, character, night }) => {
		const at = gameOf(input);
		const picker = infoPicker(
			at.game,
			seat as string,
			character as string,
			at.characters,
			night as 'first' | 'other' | undefined
		);
		return picker ? learnedRoles(at.game, picker, at.characters) : null;
	}
};
