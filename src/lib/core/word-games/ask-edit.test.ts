import { askRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readAskParts, type AskParts } from '#lib/core/data/ruleset/read-ask.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	askDraft,
	askLeast,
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

const partsOf = (id: Parameters<typeof askRules>[0]) => askDraft(askRules(id));

const leading = partsOf('leading-question');
const moonword = partsOf('moonword');

function problems(game: AskParts): readonly string[] {
	const issues = new Issues();
	readAskParts(game, '', issues);
	return issues.list;
}
const roleOf = (game: AskParts, id: string) => game.types.find((role) => role.id === id)!;
const ids = (roles: readonly { id: string }[]) => roles.map(({ id }) => id);

describe('a draft', () => {
	it.each(['leading-question', 'moonword'] as const)('reads %s whole', (id) => {
		const game = partsOf(id);
		expect(problems(game)).toEqual([]);
		expect(askDraft(game)).toEqual(game);
	});

	it('reads as blanks where nothing is written', () => {
		expect(askDraft(undefined).types).toEqual([]);
	});
});

describe('players', () => {
	it('are dealt by the same rules at every size of table', () => {
		const game = withAskPlayers(moonword, 4, 12);
		expect(game.setup).toEqual({ ...moonword.setup, max: 12 });
		expect(problems(game)).toEqual([]);
	});

	it('are never fewer than the roles need', () => {
		expect(askLeast(leading)).toBe(4);
		const five = ['Spy', 'Thief', 'Judge'].reduce(withNewAskRole, leading);
		expect(five.setup.min).toBe(6);
		expect(problems(five)).toEqual([]);
	});
});

describe('roles', () => {
	it('stay while the game needs them', () => {
		for (const { id } of moonword.types)
			expect(isAskNeeded(moonword, roleOf(moonword, id))).toBe(true);
		const game = withNewAskRole(moonword, 'Beholder');
		expect(isAskNeeded(game, roleOf(game, 'beholder'))).toBe(false);
		expect(problems(game)).toEqual([]);
	});

	it('leave their seats to the rest', () => {
		const game = withNewAskRole(moonword, 'Beholder');
		const beholder = { kind: 'same', count: 1 } as const;
		const setup = { ...game.setup, min: 6, counts: { ...game.setup.counts, beholder } };
		const dealt = { ...game, setup };
		expect(problems(dealt)).toEqual([]);
		expect(withoutAskRole(dealt, 'beholder').setup).toEqual({ ...moonword.setup, min: 6 });
		expect(withoutAskRole(withNewAskRole(leading, 'Spy'), 'spy').types).toEqual(leading.types);
	});

	it('keep their team in the game', () => {
		expect(askTeamUsed(leading, 'tipster')).toBe(true);
		expect(askTeamUsed(leading, 'other')).toBe(false);
	});
});

describe('cards', () => {
	it('show the word to someone, and never to the rest', () => {
		expect(canChangeCard(leading, roleOf(leading, 'tipster'))).toBe(false);
		expect(withAskCard(leading, 'regular', 'word')).toEqual(leading);
		const game = withAskCard(moonword, 'seer', 'none');
		expect(roleOf(game, 'seer').card).toBe('none');
		expect(canChangeCard(game, roleOf(game, 'werewolf'))).toBe(false);
		expect(problems(game)).toEqual([]);
	});

	it('say who never answers, but for the rest', () => {
		expect(roleOf(withNeverAnswers(moonword, 'seer', false), 'seer')).not.toHaveProperty(
			'neverAnswers'
		);
		expect(withNeverAnswers(moonword, 'villager', true)).toEqual(moonword);
	});

	it('name each other for a side most of the table isn’t on', () => {
		expect(canBeInformed(moonword, 'village')).toBe(false);
		expect(withInformed(moonword, 'village', true)).toEqual(moonword);
		const game = withInformed(moonword, 'werewolves', false);
		expect(game.alignments[1]).not.toHaveProperty('informed');
	});
});

describe('the questions', () => {
	it('are answered by someone with a role of their own, or none', () => {
		const game = withAnswerer(moonword, { hasRole: undefined, one: 'Host' });
		expect(game.questions.answerer).toEqual({ one: 'Host' });
		expect(problems(game)).toEqual([]);
		const both = withAnswerer(leading, { hasRole: true });
		expect(both.questions.answerer.hasRole).toBe(true);
		expect(problems(both)).toEqual([]);
	});

	it('count their answers, or don’t', () => {
		const counted = withAnswers(leading, true);
		expect(counted.questions.answers?.yesNo).toBe(36);
		expect(problems(counted)).toEqual([]);
		expect(withAnswers(counted, false)).toEqual(leading);
		expect(withAnswerCount(moonword, 'maybe', 0).questions.answers?.maybe).toBe(0);
		expect(withAskSeconds(leading, 60).questions.seconds).toBe(60);
	});
});

describe('what follows them', () => {
	it('looks for a role dealt at every table, on another side than its namers', () => {
		expect(ids(soughtFor(leading))).toEqual(['tipster']);
		expect(ids(soughtFor(moonword))).toEqual(['seer', 'werewolf']);
		expect(namersOf(moonword, 'seer')).toMatchObject({ everyone: false });
		expect(ids(namersOf(moonword, 'seer').roles)).toEqual(['werewolf']);
		expect(namersOf(moonword, 'werewolf').everyone).toBe(true);
		// The new role is dealt at no table yet.
		expect(ids(soughtFor(withNewAskRole(moonword, 'Beholder')))).toEqual(['seer', 'werewolf']);
	});

	it('changes who names them with whom they look for', () => {
		const game = withSearch(moonword, 'found', { seek: 'werewolf' });
		// The Werewolves can't name one of their own: everyone points, with no one to talk it over.
		expect(game.ending.found).toEqual({ seek: 'werewolf' });
		expect(problems(game)).toEqual([]);
		const back = withSearch(game, 'found', { seek: 'seer' });
		expect(back.ending.found).toEqual({ seek: 'seer', by: 'werewolf' });
		expect(problems(back)).toEqual([]);
		const seer = withSearch(game, 'found', { by: 'seer', seconds: 20 });
		expect(seer.ending.found).toEqual({ seek: 'werewolf', by: 'seer', seconds: 20 });
		expect(problems(seer)).toEqual([]);
		expect(withSearch(leading, 'missed', { seek: 'tipster' })).toBe(leading);
	});

	it('votes on the finder first only where everyone names one player', () => {
		expect(canVoteFinder(leading)).toBe(true);
		expect(canVoteFinder(moonword)).toBe(false);
		expect(withFinder(moonword, true).ending.found).not.toHaveProperty('finder');
		const off = withAskPlayers(withFinder(leading, false), 3, 20);
		expect(problems(off)).toEqual([]);
		const on = withFinder(off, true);
		expect(on.setup.min).toBe(4);
		expect(problems(on)).toEqual([]);
		// Named by a role instead, no one is voted on.
		const spy = withNewAskRole(leading, 'Spy');
		const named = withSearch(spy, 'found', { by: 'spy' });
		expect(named.ending.found).toEqual({ seek: 'tipster', by: 'spy' });
		expect(problems(named)).toEqual([]);
	});

	it('has everyone lose when the word isn’t found, or looks for someone', () => {
		const game = withMissed(leading, true);
		expect(game.ending.missed).toEqual({ seek: 'tipster' });
		expect(problems(game)).toEqual([]);
		expect(withMissed(game, false)).toEqual(leading);
		// One the whole table can point at.
		expect(withMissed(withMissed(moonword, false), true)).toEqual(moonword);
	});

	it('has something to read for every side', () => {
		const game = { ...tipster, alignments: [...tipster.alignments, { id: 'x', name: 'X' }] };
		const read = withAskLines(askDraft(game), (team) => `${team} win.`);
		expect(read.alignments[2]!.winLine).toBe('X win.');
		expect(read.alignments[0]).toEqual(leading.alignments[0]);
	});
});
