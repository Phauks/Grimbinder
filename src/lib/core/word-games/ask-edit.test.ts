import { describe, expect, it } from 'vitest';
import { readAskParts, type AskParts } from '#lib/core/data/ruleset/read-ask.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	askDraft,
	askLeast,
	askStart,
	askTeamUsed,
	canBeInformed,
	canChangeCard,
	canVoteFinder,
	isAskNeeded,
	namersOf,
	soughtFor,
	withAnswerCount,
	withAnswerer,
	withAnswers,
	withAskCard,
	withAskCounts,
	withAskLines,
	withAskPlayers,
	withAskSeconds,
	withFinder,
	withInformed,
	withMissed,
	withNeverAnswers,
	withNewAskRole,
	withoutAskRole,
	withSearch
} from './ask-edit.ts';
import { ASK_GAMES } from './ask-rules.ts';

const insider = askStart('insider');
const werewords = askStart('werewords');

function problems(game: AskParts): readonly string[] {
	const issues = new Issues();
	readAskParts(game, '', issues);
	return issues.list;
}
const roleOf = (game: AskParts, id: string) => game.types.find((role) => role.id === id)!;
const ids = (roles: readonly { id: string }[]) => roles.map(({ id }) => id);

describe('a draft', () => {
	it.each(ASK_GAMES.map(({ id }) => id))('starts from %s, whole', (id) => {
		const game = askStart(id);
		expect(problems(game)).toEqual([]);
		expect(askDraft(game)).toEqual(game);
	});

	it('reads as blanks where nothing is written', () => {
		expect(askDraft(undefined).types).toEqual([]);
	});
});

describe('players', () => {
	it('get a row of the setup sheet for every size of table', () => {
		const game = withAskPlayers(werewords, 4, 12);
		expect(game.setup).toMatchObject({ max: 12, counts: { 12: { seer: 1, werewolf: 2 } } });
		expect(problems(game)).toEqual([]);
	});

	it('are never fewer than the roles need', () => {
		expect(askLeast(insider)).toBe(4);
		const five = ['Spy', 'Thief', 'Judge'].reduce(withNewAskRole, insider);
		expect(five.setup.min).toBe(6);
		expect(problems(five)).toEqual([]);
	});

	it('are dealt what the sheet says', () => {
		const row = { villager: 1, seer: 1, werewolf: 2 };
		const { setup } = werewords;
		const counts = { ...(setup.kind === 'table' ? setup.counts : {}), 4: row };
		expect(withAskCounts(werewords, counts).setup).toMatchObject({ counts: { 4: row } });
		expect(withAskCounts(insider, counts)).toBe(insider);
	});
});

describe('roles', () => {
	it('stay while the game needs them', () => {
		for (const { id } of werewords.types)
			expect(isAskNeeded(werewords, roleOf(werewords, id))).toBe(true);
		const game = withNewAskRole(werewords, 'Beholder');
		expect(isAskNeeded(game, roleOf(game, 'beholder'))).toBe(false);
		expect(problems(game)).toEqual([]);
	});

	it('leave their seats to the rest', () => {
		const game = withNewAskRole(werewords, 'Beholder');
		const counts = { ...(game.setup.kind === 'table' ? game.setup.counts : {}) };
		const dealt = withAskCounts(game, {
			...counts,
			6: { villager: 3, seer: 1, werewolf: 1, beholder: 1 }
		});
		expect(problems(dealt)).toEqual([]);
		expect(withoutAskRole(dealt, 'beholder')).toEqual(werewords);
		expect(withoutAskRole(withNewAskRole(insider, 'Spy'), 'spy').types).toEqual(insider.types);
	});

	it('keep their team in the game', () => {
		expect(askTeamUsed(insider, 'insider')).toBe(true);
		expect(askTeamUsed(insider, 'other')).toBe(false);
	});
});

describe('cards', () => {
	it('show the word to someone, and never to the rest', () => {
		expect(canChangeCard(insider, roleOf(insider, 'insider'))).toBe(false);
		expect(withAskCard(insider, 'common', 'word')).toEqual(insider);
		const game = withAskCard(werewords, 'seer', 'none');
		expect(roleOf(game, 'seer').card).toBe('none');
		expect(canChangeCard(game, roleOf(game, 'werewolf'))).toBe(false);
		expect(problems(game)).toEqual([]);
	});

	it('say who never answers, but for the rest', () => {
		expect(roleOf(withNeverAnswers(werewords, 'seer', false), 'seer')).not.toHaveProperty(
			'neverAnswers'
		);
		expect(withNeverAnswers(werewords, 'villager', true)).toEqual(werewords);
	});

	it('name each other for a side most of the table isn’t on', () => {
		expect(canBeInformed(werewords, 'village')).toBe(false);
		expect(withInformed(werewords, 'village', true)).toEqual(werewords);
		const game = withInformed(werewords, 'werewolves', false);
		expect(game.alignments[1]).not.toHaveProperty('informed');
	});
});

describe('the questions', () => {
	it('are answered by someone with a role of their own, or none', () => {
		const game = withAnswerer(werewords, { hasRole: undefined, one: 'Host' });
		expect(game.questions.answerer).toEqual({ one: 'Host' });
		expect(problems(game)).toEqual([]);
		const both = withAnswerer(insider, { hasRole: true });
		expect(both.questions.answerer.hasRole).toBe(true);
		expect(problems(both)).toEqual([]);
	});

	it('count their answers, or don’t', () => {
		const counted = withAnswers(insider, true);
		expect(counted.questions.answers?.yesNo).toBe(36);
		expect(problems(counted)).toEqual([]);
		expect(withAnswers(counted, false)).toEqual(insider);
		expect(withAnswerCount(werewords, 'maybe', 0).questions.answers?.maybe).toBe(0);
		expect(withAskSeconds(insider, 60).questions.seconds).toBe(60);
	});
});

describe('what follows them', () => {
	it('looks for a role dealt at every table, on another side than its namers', () => {
		expect(ids(soughtFor(insider))).toEqual(['insider']);
		expect(ids(soughtFor(werewords))).toEqual(['seer', 'werewolf']);
		expect(namersOf(werewords, 'seer')).toMatchObject({ everyone: false });
		expect(ids(namersOf(werewords, 'seer').roles)).toEqual(['werewolf']);
		expect(namersOf(werewords, 'werewolf').everyone).toBe(true);
		// The new role is dealt at no table yet.
		expect(ids(soughtFor(withNewAskRole(werewords, 'Beholder')))).toEqual(['seer', 'werewolf']);
	});

	it('changes who names them with whom they look for', () => {
		const game = withSearch(werewords, 'found', { seek: 'werewolf' });
		// The Werewolves can't name one of their own: everyone points, with no one to talk it over.
		expect(game.ending.found).toEqual({ seek: 'werewolf' });
		expect(problems(game)).toEqual([]);
		const back = withSearch(game, 'found', { seek: 'seer' });
		expect(back.ending.found).toEqual({ seek: 'seer', by: 'werewolf' });
		expect(problems(back)).toEqual([]);
		const seer = withSearch(game, 'found', { by: 'seer', seconds: 20 });
		expect(seer.ending.found).toEqual({ seek: 'werewolf', by: 'seer', seconds: 20 });
		expect(problems(seer)).toEqual([]);
		expect(withSearch(insider, 'missed', { seek: 'insider' })).toBe(insider);
	});

	it('votes on the finder first only where everyone names one player', () => {
		expect(canVoteFinder(insider)).toBe(true);
		expect(canVoteFinder(werewords)).toBe(false);
		expect(withFinder(werewords, true).ending.found).not.toHaveProperty('finder');
		const off = withAskPlayers(withFinder(insider, false), 3, 20);
		expect(problems(off)).toEqual([]);
		const on = withFinder(off, true);
		expect(on.setup.min).toBe(4);
		expect(problems(on)).toEqual([]);
		// Named by a role instead, no one is voted on.
		const spy = withNewAskRole(insider, 'Spy');
		const named = withSearch(spy, 'found', { by: 'spy' });
		expect(named.ending.found).toEqual({ seek: 'insider', by: 'spy' });
		expect(problems(named)).toEqual([]);
	});

	it('has everyone lose when the word isn’t found, or looks for someone', () => {
		const game = withMissed(insider, true);
		expect(game.ending.missed).toEqual({ seek: 'insider' });
		expect(problems(game)).toEqual([]);
		expect(withMissed(game, false)).toEqual(insider);
		// One the whole table can point at.
		expect(withMissed(withMissed(werewords, false), true)).toEqual(werewords);
	});

	it('has something to read for every side', () => {
		const game = { ...insider, alignments: [...insider.alignments, { id: 'x', name: 'X' }] };
		const read = withAskLines(askDraft(game), (team) => `${team} win.`);
		expect(read.alignments[2]!.winLine).toBe('X win.');
		expect(read.alignments[0]).toEqual(insider.alignments[0]);
	});
});
