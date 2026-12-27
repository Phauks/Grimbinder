import {
	B,
	byToken,
	NUM,
	obj,
	oneOf,
	opt,
	type SpecValue,
	TOKEN,
	typeOf,
	typesOf
} from '../field-spec.ts';
import { ALIGNMENTS, CHARACTER_TYPES } from '../types.ts';
import type { Issues } from '../validate.ts';

/**
 * `gameEnd.winsAlone`: its player never wins with a team, unless `orWithTeam`. They win when all
 * of this holds once the game is over, whichever team won (`ownWinners`). It ends no game by
 * itself.
 * - `player`: its player is `alive` or `dead`;
 * - `aliveAtMost`: at most this many players live;
 * - `noneAlive`: no other living player is one of these types;
 * - `noneWaking`: no other living player wakes at night (the Bogeyman, once every player who
 *   acts at night is dead, https://board-games.fandom.com/wiki/Ultimate_Werewolf/Roles);
 * - `token` and `marked`: the players with its reminder are `all-dead`, or every other living
 *   player has it (`all-living`);
 * - `predicts`: its player has one of these reminders of its own, each naming a team, and that
 *   team won (Nostradamus, same page);
 * - `orWithTeam`: if not, they still win with their team (Nostradamus plays on as a Villager).
 */
export const WINS_ALONE = obj({
	player: opt(oneOf(['alive', 'dead'])),
	aliveAtMost: opt(NUM),
	noneAlive: opt(typesOf(CHARACTER_TYPES)),
	noneWaking: opt(B),
	token: opt(TOKEN),
	marked: opt(oneOf(['all-dead', 'all-living'])),
	predicts: opt(byToken(typeOf(ALIGNMENTS))),
	orWithTeam: opt(B)
});

export type WinsAlone = SpecValue<typeof WINS_ALONE>;

/** Needs something to check, and a token exactly when it says who has it. */
export function checkWinsAlone(rule: WinsAlone, path: string, issues: Issues) {
	if (Object.keys(rule).every((key) => key === 'orWithTeam'))
		issues.add(path, 'needs something that must hold');
	if (rule.marked && !rule.token) issues.add(`${path}.token`, 'missing');
	if (rule.token && !rule.marked) issues.add(`${path}.marked`, 'missing');
	if (rule.predicts && Object.keys(rule.predicts).length === 0)
		issues.add(`${path}.predicts`, 'missing');
}

export const WINS_ALONE_WORDS = {
	winsAlone: {
		label: 'Wins on its own',
		about: 'When these hold once the game is over, whoever won. Not with a team, unless it says so.'
	},
	'winsAlone.player': {
		label: 'Its player is',
		names: { alive: 'Alive', dead: 'Dead' }
	},
	'winsAlone.aliveAtMost': {
		label: 'At most this many alive',
		about: '{traveller_many} do not count.'
	},
	'winsAlone.noneAlive': {
		label: 'No other living player is'
	},
	'winsAlone.noneWaking': {
		label: 'No other living player wakes at night'
	},
	'winsAlone.token': {
		label: 'Reminder'
	},
	'winsAlone.marked': {
		label: 'Players with its reminder',
		names: { 'all-dead': 'All of them are dead', 'all-living': 'Everyone else alive has it' }
	},
	'winsAlone.predicts': {
		label: 'Its player named the winning team',
		about: 'Each reminder and the team it names.'
	},
	'winsAlone.orWithTeam': {
		label: 'Or wins with its team'
	}
};
