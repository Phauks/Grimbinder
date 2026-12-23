/**
 * One format for games, game modes and special rules (Trevor, 2026-12-17: they "are the same",
 * one builder makes both). A file that sets the parts of a game and names no game it changes is
 * a game of its own; a file that names a game and changes one of its parts is a game mode.
 */
import { describe, expect, it } from 'vitest';
import werewolf from '#lib/core/data/ruleset/werewolf.json' with { type: 'json' };
import { WEREWOLF } from '#lib/core/data/ruleset/werewolf.ts';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { STANDARD, standardFor } from './registry.ts';
import { fileKind, gamePartsOf } from './file-kind.ts';
import { currentGame, gameFileRuleset } from './games.ts';
import { readGame } from '#lib/core/data/ruleset/read.ts';
import { GAME_MODE_FORMAT } from './types.ts';
import { parseGame, parseModeOrRule } from './validate.ts';

const header = {
	format: GAME_MODE_FORMAT,
	id: 'spies',
	name: 'Spies in Town',
	sources: [],
	setup: {}
};
const parts = {
	terms: werewolf.terms,
	types: werewolf.types,
	alignments: werewolf.alignments,
	setup: werewolf.setup
};

describe('a game of one’s own', () => {
	it('is a file that sets the game’s parts and names no game it changes', () => {
		expect(fileKind({ ...header, version: 1, game: parts })).toBe('game');
		expect(
			fileKind({ ...header, games: [currentGame(WEREWOLF)], game: { day: werewolf.day } })
		).toBe('game-mode');
	});

	it('reads with every required part, and plays the parts it leaves out as their defaults', () => {
		const read = parseGame({ ...header, version: 1, game: parts });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.game.kind).toBe('game');
		expect(read.game.game.night).toEqual({ kind: 'host' });
		expect(read.game.game.day).toEqual({ kind: 'none' });
	});

	it('plays a part it leaves out as nothing, not as Blood on the Clocktower', () => {
		const noSetup = { terms: parts.terms, types: parts.types, alignments: parts.alignments };
		const read = parseGame({ ...header, version: 1, game: noSetup });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.game.game.setup).toEqual({ kind: 'free', min: 1, max: 20 });
		expect(read.game.game.day).toEqual({ kind: 'none' });
		expect(read.game.game.death.vote).toBe('none');
	});

	// Trevor, 2026-12-17: "allow games to be categorized", in the author's own words.
	it('keeps its categories, which only a game of its own has', () => {
		const read = parseGame({ ...header, version: 1, categories: ['Party games'], game: parts });
		expect(read.ok && read.game.categories).toEqual(['Party games']);
		const listed = read.ok ? gameFileRuleset(read.game) : undefined;
		expect(listed?.categories).toEqual(['Party games']);
		expect(
			parseModeOrRule({
				...header,
				games: [currentGame(WEREWOLF)],
				categories: ['Party games']
			})
		).toMatchObject({ ok: false, issues: ['categories: only a game of its own has categories'] });
	});

	it('keeps the oldest version whose modes still fit, and refuses one above its own', () => {
		const read = parseGame({ ...header, version: 3, fitsFrom: 2, game: parts });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(gameFileRuleset(read.game).fitsFrom).toBe(2);
		expect(parseGame({ ...header, version: 3, fitsFrom: 4, game: parts })).toEqual({
			ok: false,
			issues: ['fitsFrom: can’t be above the game’s version']
		});
	});

	it('lists each required part it leaves out, and needs a version', () => {
		expect(parseGame({ ...header, game: { terms: werewolf.terms } })).toEqual({
			ok: false,
			issues: [
				'version: must be a whole number above 0',
				'game.types: missing',
				'game.alignments: missing'
			]
		});
	});
});

describe('a mode that changes a part of its game', () => {
	const mode = { ...header, games: [currentGame(WEREWOLF)] };

	it('is a game mode, because it changes that part', () => {
		const file = { ...mode, game: { day: { kind: 'block', votes: 'sequence' } } };
		expect(gamePartsOf(file)).toEqual(['day']);
		expect(parseModeOrRule(file).ok).toBe(true);
	});

	it('checks the part against its own spec, with where the problem is', () => {
		const file = { ...mode, game: { day: { kind: 'block', votes: 'shouted' }, weather: {} } };
		const read = parseModeOrRule(file);
		expect(read.ok ? [] : read.issues).toEqual([
			'game.weather: unknown part',
			'game.day.votes: unknown value "shouted"'
		]);
	});
});

describe('a game of one’s own, played', () => {
	it('is the ruleset its scripts carry, with no source when no page describes it', () => {
		const read = parseGame({ ...header, version: 3, game: parts });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		const ruleset = gameFileRuleset(read.game);
		expect(ruleset).toMatchObject({ id: 'spies', name: 'Spies in Town', version: 3, source: '' });
		expect(ruleset.setup).toEqual(werewolf.setup);
		// A script carrying it reads it back whole.
		expect(readGame(ruleset)).toEqual({ ok: true, ruleset });
	});
});

describe('Standard, for each game', () => {
	it('is the game’s own normal rules, from its source', () => {
		expect(standardFor(BOTC)).toBe(STANDARD);
		const werewolfStandard = standardFor(WEREWOLF);
		expect(werewolfStandard.about).toBe('Normal rules for Werewolf');
		expect(werewolfStandard.sources).toEqual([
			{ title: 'Werewolf', url: 'https://www.eblong.com/zarf/werewolf.html' }
		]);
		expect(werewolfStandard.authors).toBeUndefined();
		expect(werewolfStandard.games).toEqual([currentGame(WEREWOLF)]);
	});
});
