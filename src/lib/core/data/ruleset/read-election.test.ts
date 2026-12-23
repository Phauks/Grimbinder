/**
 * An election game's file is read by the checks every game file goes through (`read.ts`), then
 * by those of its own rounds: each problem that would leave a table stuck is named by its path.
 */
import { describe, expect, it } from 'vitest';
import dryCounty from './dry-county.json' with { type: 'json' };
import crookedCouncil from './crooked-council.json' with { type: 'json' };
import { readElection } from './read-election.ts';
import { readGame } from './read.ts';

type Json = Record<string, unknown>;

/** `file` with the value at each dotted path replaced, or taken out when undefined. */
function changed(file: unknown, changes: Record<string, unknown>): Json {
	const copy = structuredClone(file) as Json;
	for (const [path, value] of Object.entries(changes)) {
		const keys = path.split('.');
		const last = keys.pop()!;
		const at = keys.reduce((node, key) => node[key] as Json, copy);
		if (value === undefined) delete at[last];
		else at[last] = value;
	}
	return copy;
}

function issues(file: unknown): readonly string[] {
	const read = readElection(file);
	return read.ok ? [] : read.issues;
}

describe('an election game file', () => {
	it('reads the bundled games', () => {
		expect(issues(crookedCouncil)).toEqual([]);
		expect(issues(dryCounty)).toEqual([]);
	});

	it('reads a file with no short word for the partner, as those written before there was one', () => {
		expect(issues(changed(dryCounty, { 'election.words.partnerShort': undefined }))).toEqual([]);
	});

	it('is not a game for the board', () => {
		const read = readGame(dryCounty);
		expect(read.ok ? [] : read.issues).toContain('election: unknown part');
	});

	it.each<[string, unknown, Record<string, unknown>, string]>([
		['its header', dryCounty, { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', dryCounty, { setup: undefined }, 'setup: missing'],
		['an unknown part', dryCounty, { night: {} }, 'night: unknown part'],
		[
			'a side no team has',
			dryCounty,
			{ 'types.0.alignment': 'blue' },
			'types[0].alignment: no alignment “blue”'
		],
		[
			'a sheet that deals too few',
			dryCounty,
			{ 'setup.counts.bootlegger': { kind: 'same', count: 1 } },
			'setup.counts: deals 4 characters to 5 players'
		],
		[
			'a role with no side',
			dryCounty,
			{ 'types.0.alignment': undefined },
			'types[0].alignment: missing'
		],
		['a role it sees', dryCounty, { 'types.0.sees': ['spy'] }, 'types[0].sees[0]: no type “spy”'],
		[
			'a round with no number',
			dryCounty,
			{ 'election.words.round': 'Quest' },
			'election.words.round: must hold {number}'
		],
		[
			'neither policies nor quests',
			dryCounty,
			{ 'election.quests': undefined },
			'election: must set policies or quests, and not both'
		],
		[
			'a table size with no quests',
			dryCounty,
			{ 'election.quests.sizes.7': undefined },
			'election.quests.sizes.7: missing'
		],
		[
			'too few quests to win',
			dryCounty,
			{ 'election.quests.sizes.5': [2, 3, 2, 3] },
			'election.quests.sizes.5: must be 5 quests, so one side wins 3'
		],
		[
			'a quest bigger than the table',
			dryCounty,
			{ 'election.quests.sizes.5': [2, 3, 2, 3, 6] },
			'election.quests.sizes.5[4]: must be 1 to 5'
		],
		[
			'more fails than a quest has players',
			dryCounty,
			{ 'election.quests.moreFails.fails': 5 },
			'election.quests.moreFails.fails: more than the 4 players on that quest'
		],
		[
			'a side with no card to play',
			dryCounty,
			{ 'election.quests.cards.0.playedBy': ['informant'] },
			'election.quests.cards: “bootlegger” has no card to play'
		],
		[
			'a last chance for a role it lacks',
			dryCounty,
			{ 'election.quests.lastChance.target': 'spy' },
			'election.quests.lastChance.target: no type “spy”'
		],
		['a table too big for a room', dryCounty, { 'setup.max': 1e9 }, 'setup.max: no more than 20'],
		[
			'a deck too big to build',
			crookedCouncil,
			{ 'election.policies.deck.crooked': 1e9 },
			'election.policies.deck: no more than 200'
		],
		[
			'a deck that runs out',
			crookedCouncil,
			{ 'election.policies.deck.crooked': 5 },
			'election.policies.deck: must hold at least 12 cards, or it runs out'
		],
		[
			'a leader with nothing to pass on',
			crookedCouncil,
			{ 'election.policies.draw': 1 },
			'election.policies.draw: must be at least 2'
		],
		[
			'a card with no track',
			crookedCouncil,
			{ 'election.policies.tracks.0.card': 'crooked' },
			'election.policies.tracks: one for “fair”'
		],
		[
			'more powers than the track has spaces',
			crookedCouncil,
			{ 'election.policies.tracks.1.length': 4 },
			'election.policies.tracks[1].powers[0].spaces: more than the track’s 4'
		],
		[
			'deaths that leave nobody to nominate',
			crookedCouncil,
			{
				'election.policies.tracks.1.powers.0.spaces': ['none', 'execute', 'execute', 'execute']
			},
			'election.policies.tracks: at 5 players, 2 alive leaves nobody to choose'
		],
		[
			'a role killed that it lacks',
			crookedCouncil,
			{ 'election.policies.killedWin.role': 'marshal' },
			'election.policies.killedWin.role: no type “marshal”'
		]
	])('names %s', (_what, file, changes, issue) => {
		expect(issues(changed(file, changes))).toContain(issue);
	});
});
