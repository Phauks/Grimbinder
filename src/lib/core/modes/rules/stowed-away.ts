import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { currentGame } from '../games.ts';
import { SPECIAL_RULE_FORMAT, type SpecialRule } from '../types.ts';

const PAGE = 'https://beardytas.com/garden-of-djinn/stowed-away/';

/**
 * Stowed Away's rule (Script World Cup 2025): up to two Travellers go in the bag, the other
 * counts are for that many fewer players, and no one is told who the Travellers are. Trevor
 * (2026-10-18) wants it playable on any script. The page names no author. Source: PAGE.
 */
export const STOWED_AWAY: SpecialRule = {
	kind: 'special-rule',
	format: SPECIAL_RULE_FORMAT,
	id: 'stowed-away',
	name: 'Stowed Away',
	games: [currentGame(BOTC)],
	// Our own wording, approved by Trevor 2026-10-19 (approved-about.ts).
	about:
		'Up to 2 Travellers may be in the bag, with the other counts set for that many fewer players. No one is told who the Travellers are, and exiling one counts as an execution.',
	sources: [{ title: 'Stowed Away (Beardy on the Clocktower)', url: PAGE }],
	setup: {
		// Our wording of the author's rule, approved by Trevor 2026-11-06.
		text: [
			'Up to 2 Travellers may be in the bag, with the counts set for that many fewer players.',
			'Travellers are not announced. Exiles count as executions.'
		],
		travellers: {
			inBag: 2,
			announced: false,
			instructions:
				'Put up to 2 Travellers in the bag, and set the player count for that many fewer players. Don’t announce who the Travellers are. Exiling a Traveller counts as an execution.'
		}
	}
};
