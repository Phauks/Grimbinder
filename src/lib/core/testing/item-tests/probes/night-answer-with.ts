import type { Night } from '#lib/core/model/overrides.ts';
import { nightAnswer } from '#lib/core/rules/night/info/answers.ts';
import { gameOf, type Probe } from './probe.ts';

/** `nightAnswer` with the arguments the `nightAnswer` probe leaves out. */
export const probe: Probe = {
	id: 'nightAnswerWith',
	about:
		'The true answer `seat` waking as `character` gets, as `nightAnswer` with its other arguments: `today` (such as { "died": ["@2"] }, tonight\'s deaths), `night` (first or other) and `basis`; null when none.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		character: { kind: 'character' },
		today: { kind: 'any', optional: true },
		night: { kind: 'choice', of: ['first', 'other'], optional: true },
		basis: { kind: 'seat', optional: true }
	},
	run: (input, { seat, character, today, night, basis }) => {
		const at = gameOf(input);
		return nightAnswer(
			at.game,
			seat as string,
			character as string,
			at.characters,
			today as Parameters<typeof nightAnswer>[4],
			night as Night | undefined,
			basis as string | undefined
		);
	}
};
