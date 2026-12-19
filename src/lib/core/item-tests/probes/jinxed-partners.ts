import { jinxedPartners } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxedPartners',
	about:
		'The characters on the script whose jinx with `id` answers `question` ("spareToken", "storytellerPicksPlayer" or "noTurnGood").',
	game: false,
	args: {
		id: { kind: 'character' },
		question: { kind: 'choice', of: ['spareToken', 'storytellerPicksPlayer', 'noTurnGood'] }
	},
	run: (input, { id, question }) =>
		jinxedPartners(
			id as string,
			question as 'spareToken' | 'storytellerPicksPlayer' | 'noTurnGood',
			input.script,
			lookupOf(input)
		)
};
