import { jinxedPartners } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxedPartners',
	about:
		'The partners on the script whose jinx with `id` answers `question` (spareToken, storytellerPicksPlayer, noTurnGood).',
	game: false,
	args: {
		id: { kind: 'character' },
		question: { kind: 'choice', of: ['spareToken', 'storytellerPicksPlayer', 'noTurnGood'] }
	},
	run: (input, { id, question }) =>
		jinxedPartners(
			id as string,
			question as Parameters<typeof jinxedPartners>[1],
			input.script,
			lookupOf(input)
		)
};
