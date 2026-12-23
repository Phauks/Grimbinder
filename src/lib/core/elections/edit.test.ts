import { describe, expect, it } from 'vitest';
import { Issues } from '#lib/core/data/validate.ts';
import { readElectionParts, type ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import { newId, withDealt } from '#lib/core/modes/table-edit.ts';
import { questsAt, trackPowers } from './rules.ts';
import { electionRules } from './rules.ts';
import {
	draftParts,
	tableSizes,
	teamUsed,
	withCard,
	withElectedWin,
	withMoreFails,
	withoutCard,
	withoutRole,
	withPlayers,
	withQuestSize,
	withQuestWins,
	withSpacePower,
	withTableSizes,
	withTrackLength,
	withVeto
} from './edit.ts';

const partsOf = (id: string): ElectionParts => {
	const { alignments, types, setup, election } = electionRules(id)!;
	return { alignments, types, setup, election };
};
const hitler = partsOf('secret-hitler');
const avalon = partsOf('avalon');

/** What the checker finds in the game. */
function problems(game: ElectionParts): readonly string[] {
	const issues = new Issues();
	readElectionParts(JSON.parse(JSON.stringify(game)), '', issues);
	return issues.list;
}
const powers = (game: ElectionParts, players: number) =>
	trackPowers({ ...electionRules('secret-hitler')!, ...game }, 'fascist', players);

describe('a game of elections as far as it is written', () => {
	it('is a whole game unchanged', () => {
		expect(draftParts(hitler)).toEqual(hitler);
		expect(draftParts(avalon)).toEqual(avalon);
	});

	it('is blank where nothing is written, so it can still be drawn', () => {
		const blank = draftParts({ election: { policies: { tracks: 'none' } }, types: [{}] });
		expect(blank.election.policies).toMatchObject({ cards: [], tracks: [], draw: 0 });
		expect(blank.types).toEqual([{ id: '', one: '', many: '', alignment: '' }]);
		expect(blank.setup.counts).toEqual({});
	});

	it('names new things from their own names, each its own id', () => {
		expect(newId('Double Agent', [])).toBe('double-agent');
		expect(newId('Hitler', hitler.types)).toBe('hitler-2');
		expect(newId('3 & 4', [])).toBe('new');
	});
});

describe('teams and roles', () => {
	it('gives a removed role’s seats to its team, and forgets it everywhere', () => {
		const game = withoutRole(hitler, 'hitler');
		expect(game.setup.counts['7']).toEqual({ liberal: 4, fascist: 3 });
		expect(game.types.find((r) => r.id === 'fascist')?.sees).toEqual(['fascist']);
		expect(game.election.policies).not.toHaveProperty('electedWin');
		expect(game.election.policies).not.toHaveProperty('killedWin');
		expect(problems(game)).toEqual([]);
		expect(withoutRole(avalon, 'merlin').election.quests).not.toHaveProperty('lastChance');
	});

	it('knows a team something is still on', () => {
		expect(teamUsed(hitler, 'fascist')).toBe(true);
		expect(teamUsed(hitler, 'anarchist')).toBe(false);
	});
});

describe('the tables it deals for', () => {
	it('deals and plays at every new player count', () => {
		for (const game of [hitler, avalon]) {
			const wider = withPlayers(game, 5, 12);
			expect(Object.keys(wider.setup.counts)).toHaveLength(8);
			expect(problems(wider)).toEqual([]);
			const smaller = withPlayers(game, 6, 8);
			expect(Object.keys(smaller.setup.counts)).toEqual(['6', '7', '8']);
			expect(problems(smaller)).toEqual([]);
		}
	});

	it('keeps the biggest table’s powers for the biggest table', () => {
		expect(tableSizes(withPlayers(hitler, 5, 12))).toEqual([
			{ from: 5, to: 6 },
			{ from: 7, to: 8 },
			{ from: 9, to: 12 }
		]);
		expect(powers(withPlayers(hitler, 5, 12), 12)).toEqual(powers(hitler, 10));
	});

	it('changes one count of one role', () => {
		const counts = withDealt(hitler.setup.counts, 5, 'hitler', 0);
		const game = { ...hitler, setup: { ...hitler.setup, counts } };
		expect(game.setup.counts['5']).toEqual({ liberal: 3, fascist: 1 });
		expect(problems(game)[0]).toContain('deals 4 characters to 5 players');
	});
});

describe('tracks', () => {
	const size = { from: 7, to: 8 };

	it('changes one space at one table size', () => {
		const game = withSpacePower(hitler, 'fascist', 0, size, 'peek');
		expect(powers(game, 7)[0]).toBe('peek');
		expect(powers(game, 6)).toEqual(powers(hitler, 6));
		expect(powers(game, 9)).toEqual(powers(hitler, 9));
		expect(problems(game)).toEqual([]);
	});

	it('gives a power to a track that had none, at that size alone', () => {
		const game = withSpacePower(hitler, 'liberal', 1, size, 'investigate');
		const track = game.election.policies!.tracks[0]!;
		expect(track.powers).toEqual([
			{ upTo: 6, spaces: [] },
			{ upTo: 8, spaces: ['none', 'investigate'] },
			{ upTo: 10, spaces: [] }
		]);
		expect(problems(game)).toEqual([]);
	});

	it('changes back to the file it was', () => {
		const once = withSpacePower(hitler, 'fascist', 2, size, 'none');
		expect(withSpacePower(once, 'fascist', 2, size, 'special-election')).toEqual(hitler);
	});

	it('splits and joins table sizes, each keeping what it played', () => {
		const split = withTableSizes(hitler, [6, 7, 8]);
		expect(tableSizes(split).map((s) => s.to)).toEqual([6, 7, 8, 10]);
		for (const n of [5, 6, 7, 8, 9, 10]) expect(powers(split, n)).toEqual(powers(hitler, n));
		const joined = withTableSizes(hitler, []);
		expect(tableSizes(joined)).toEqual([{ from: 5, to: 10 }]);
		expect(powers(joined, 5)).toEqual(powers(hitler, 10));
		expect(problems(split)).toEqual([]);
	});

	it('keeps table sizes on a game with no powers yet', () => {
		const { policies } = hitler.election;
		const tracks = policies!.tracks.map(({ card, length }) => ({ card, length }));
		const bare = {
			...hitler,
			election: { ...hitler.election, policies: { ...policies!, tracks } }
		};
		expect(tableSizes(withTableSizes(bare, [7])).map((s) => s.to)).toEqual([7, 10]);
		expect(problems(withTableSizes(bare, [7]))).toEqual([]);
	});

	it('takes what sat past the end with it when a track gets shorter', () => {
		const game = withTrackLength(hitler, 'fascist', 3);
		expect(powers(game, 9)).toEqual(['investigate', 'investigate', null]);
		expect(game.election.policies).not.toHaveProperty('veto');
		expect(game.election.policies).not.toHaveProperty('electedWin');
		expect(problems(game)).toEqual([]);
		expect(withTrackLength(hitler, 'fascist', 7).election.policies!.veto?.from).toBe(5);
	});

	it('moves and clears the veto and the elected win', () => {
		const at = { card: 'fascist', from: 2 };
		expect(withVeto(hitler, at).election.policies!.veto).toEqual(at);
		expect(withVeto(hitler, undefined).election.policies).not.toHaveProperty('veto');
		const game = withElectedWin(hitler, { ...at, role: 'fascist' });
		expect(game.election.policies!.electedWin?.role).toBe('fascist');
	});

	it('adds a card with its track and deck, and takes it out again', () => {
		const game = withCard(hitler, 'Communist', 'liberal');
		expect(game.election.policies!.tracks.at(-1)).toEqual({ card: 'communist', length: 5 });
		expect(problems(game)).toEqual([]);
		expect(withoutCard(game, 'communist')).toEqual(hitler);
		expect(withoutCard(game, 'fascist').election.policies).not.toHaveProperty('veto');
	});
});

describe('quests', () => {
	const quests = (game: ElectionParts, players: number) =>
		questsAt({ ...electionRules('avalon')!, ...game }, players);

	it('has twice the wins less one at every table', () => {
		const game = withQuestWins(avalon, 4);
		expect(quests(game, 5).map((q) => q.size)).toEqual([2, 3, 2, 3, 3, 3, 3]);
		expect(problems(game)).toEqual([]);
		expect(withQuestWins(avalon, 2).election.quests).not.toHaveProperty('moreFails');
	});

	it('changes one team’s size, and the quest that needs more fails', () => {
		const game = withQuestSize(avalon, 7, 1, 4);
		expect(quests(game, 7)[1]).toEqual({ size: 4, fails: 1 });
		expect(quests(game, 8)).toEqual(quests(avalon, 8));
		const more = withMoreFails(avalon, { quest: 2, from: 9, fails: 2 });
		expect(quests(more, 9).map((q) => q.fails)).toEqual([1, 2, 1, 1, 1]);
		expect(quests(withMoreFails(avalon, undefined), 9)[3]?.fails).toBe(1);
	});
});
