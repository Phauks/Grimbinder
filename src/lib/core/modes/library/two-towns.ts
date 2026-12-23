import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { currentGame } from '../games.ts';
import { GAME_MODE_FORMAT, type GameMode } from '../types.ts';

/**
 * Two Towns and a Boomdandy (Ekin, after Two Rooms and a Boom): two towns with their own
 * Storytellers and scripts (Zombuul and Leviathan), Boomdandy and Mayor always in play.
 * Each day a nominated representative moves players to the other town: 3 after day 1, 2
 * after days 2 and 3, 1 after days 4 and 5. A team wins by winning both towns; if they
 * split after day 5, evil wins when Boomdandy and Mayor are in one town. The Mayor/Leviathan
 * jinx refers to the Mayor's team, and a good player learns when evil takes their town.
 * The two scripts are on BotC Scripts, linked from the rules (6382 and 6383, v1.0.0).
 * https://ekins.blog/2026/04/29/two-towns-and-a-boomdandy-rules/
 */
export const TWO_TOWNS: GameMode = {
	format: GAME_MODE_FORMAT,
	id: 'two-towns-and-a-boomdandy',
	name: 'Two Towns and a Boomdandy',
	games: [currentGame(BOTC)],
	about:
		'Two towns play side by side, each with its own Storyteller and script. Each day some players move to the other town. The game ends if both demons are killed, or 5 days pass. If both demons have been killed, good wins; if both demons are alive, evil wins; if one demon is dead and one is alive, the evil team wins if the boomdandy is alive and in the same town as the living mayor.',
	sources: [
		{
			title: 'Two Towns and a Boomdandy Rules (Ekin)',
			url: 'https://ekins.blog/2026/04/29/two-towns-and-a-boomdandy-rules/'
		}
	],
	// The rules' byline; Tyler, James and Tom R. are thanked, not authors.
	authors: [
		{ title: 'Ekin', url: 'https://ekins.blog/2026/04/29/two-towns-and-a-boomdandy-rules/' }
	],
	setup: {
		pool: {
			kind: 'per-town',
			scripts: [
				{
					title: 'Two Towns and a Boomdandy 1 (Zombuul)',
					url: 'https://botcscripts.com/script/6382/1.0.0'
				},
				{
					title: 'Two Towns and a Boomdandy 2 (Leviathan)',
					url: 'https://botcscripts.com/script/6383/1.0.0'
				}
			]
		},
		counts: { kind: 'per-town', maxDifference: 1 },
		forced: { inPlay: ['boomdandy', 'mayor'] },
		ruleChanges: [
			{
				characters: ['mayor', 'leviathan'],
				instructions:
					'If the Leviathan and the Mayor are alive on day 5 and no execution occurs, good wins.'
			}
		],
		information: [
			{
				instructions:
					'When evil outnumber the living good in a town, a good player in that town learns it.'
			}
		],
		daySteps: [
			{
				kind: 'town-representative',
				movesPerDay: [3, 2, 2, 1, 1],
				instructions:
					'Each day the town nominates a representative, who decides which players to send to the other town: 3 after day 1, 2 after days 2 and 3, and 1 after days 4 and 5.'
			}
		],
		winConditions: {
			kind: 'all-towns',
			splitTiebreak: { afterDay: 5, together: ['boomdandy', 'mayor'], winner: 'evil' },
			instructions:
				'The game ends when both Demons are dead, and good wins, or after day 5. Then evil wins if both Demons are alive, or if one is and the living Boomdandy is in the same town as the living Mayor; otherwise good wins.'
		},
		// "Boomdandy and Mayor are guaranteed to be in play"; the Boomdandy is one of the
		// Zombuul town's Minions, and the two "start in different towns" (rules FAQ).
		towns: { count: 2, storytellers: 2, inPlay: [['boomdandy'], ['mayor']] }
	}
};
