/**
 * Shared files keep reading in every later build (Trevor, 2026-12-17): each revision from
 * KEPT_FROM_REVISION has an upgrade step, and every frozen file in `kept-files/` still reads.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAME_MODE_REVISION } from './guide-fields.ts';
import botc from '#lib/core/data/ruleset/botc.json' with { type: 'json' };
import werewolf from '#lib/core/data/ruleset/werewolf.json' with { type: 'json' };
import { DEFAULT_COMMUNICATION } from '#lib/core/sync/room-voice.ts';
import { specialRuleById } from './rules/index.ts';
import {
	gameRuleOf,
	keptSpecialRules,
	KEPT_FROM_REVISION,
	readGameFile,
	readGameModeFile,
	readSpecialRuleFile,
	stampRevision,
	upgradeFile,
	UPGRADES
} from './kept-files.ts';

const DIR = new URL('./kept-files/', import.meta.url);
const FROZEN = readdirSync(DIR).filter((name) => /^revision-\d+\.json$/.test(name));

describe('files kept readable across revisions', () => {
	it('has an upgrade step for every revision since files were kept', () => {
		expect(GAME_MODE_REVISION).toBeGreaterThanOrEqual(KEPT_FROM_REVISION);
		for (let r = KEPT_FROM_REVISION; r < GAME_MODE_REVISION; r++)
			expect(
				UPGRADES[r],
				`GAME_MODE_REVISION went past ${r}: add UPGRADES[${r}] in kept-files.ts, even one that returns the file unchanged`
			).toBeTypeOf('function');
	});

	it('keeps a frozen file from the first kept revision', () => {
		expect(FROZEN).toContain(`revision-${KEPT_FROM_REVISION}.json`);
	});

	it.each(FROZEN)('still reads every mode and rule in %s', (name) => {
		const frozen = JSON.parse(readFileSync(new URL(name, DIR), 'utf8')) as {
			modes: unknown[];
			rules: unknown[];
		};
		for (const mode of frozen.modes) {
			const read = readGameModeFile(mode);
			expect(read.ok ? [] : read.issues, JSON.stringify(mode).slice(0, 80)).toEqual([]);
		}
		for (const rule of frozen.rules) {
			const read = readSpecialRuleFile(rule);
			expect(read.ok ? [] : read.issues, JSON.stringify(rule).slice(0, 80)).toEqual([]);
		}
	});

	it.each([
		[true, 'either'],
		[false, 'person']
	])('reads a revision 35 night with narrated %s as host %s', (narrated, by) => {
		const night = { kind: 'host', narrated, bluffs: true };
		expect(upgradeFile({ id: 'x', revision: 35, game: { night } })).toMatchObject({
			ok: true,
			file: { game: { host: { by }, night: { kind: 'host', bluffs: true } } }
		});
	});

	it('runs each step in order and writes the revision it reached', () => {
		const steps = {
			[KEPT_FROM_REVISION]: (f: Record<string, unknown>) => ({ ...f, trail: ['a'] }),
			[KEPT_FROM_REVISION + 1]: (f: Record<string, unknown>) => ({
				...f,
				trail: [...(f.trail as string[]), 'b']
			})
		};
		const up = upgradeFile(
			{ id: 'x', revision: KEPT_FROM_REVISION },
			steps,
			KEPT_FROM_REVISION + 2
		);
		expect(up).toEqual({
			ok: true,
			file: { id: 'x', revision: KEPT_FROM_REVISION + 2, trail: ['a', 'b'] }
		});
	});

	it('asks for a refresh to read a file from a newer build', () => {
		const up = upgradeFile({ id: 'x', revision: GAME_MODE_REVISION + 1 });
		expect(up.ok).toBe(false);
		expect(up.ok ? '' : up.issues[0]).toContain('Refresh the app');
	});

	it('reads a file with no revision, or an older one, as it is', () => {
		const plain = { id: 'x' };
		expect(upgradeFile(plain)).toEqual({ ok: true, file: plain });
		const old = { id: 'x', revision: KEPT_FROM_REVISION - 1 };
		expect(upgradeFile(old)).toEqual({ ok: true, file: old });
	});

	it('stamps the current revision on a file being saved or shared', () => {
		expect(stampRevision({ id: 'x', revision: 3 }).revision).toBe(GAME_MODE_REVISION);
	});
});

describe('a whole game written before revision 24', () => {
	const game = {
		format: 2,
		id: 'old-game',
		name: 'Old game',
		version: 1,
		sources: [],
		setup: {},
		game: {
			terms: botc.terms,
			types: botc.types,
			alignments: botc.alignments
		}
	};

	it('keeps the Clocktower parts it played with when it left them out', () => {
		const read = readGameFile({ ...game, revision: 23 });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.game.game.day).toEqual({ kind: 'block', votes: 'sequence' });
		expect(read.game.game.death.vote).toBe('once');
		expect(read.game.game.setup.kind).toBe('table');
		const { by, ...limits } = botc.nominations;
		expect(by).toBe('players');
		// Its host records nominations, as before games said who makes them (revision 34).
		expect(read.game.game.nominations).toEqual(limits);
	});

	it('keeps spectators listening in a game that set how people talk before they could', () => {
		const { day, night, storyteller } = DEFAULT_COMMUNICATION;
		const old = { day, night, storyteller, chatOnMove: 'keep', spectatorChat: true };
		const read = readGameFile({
			...game,
			game: { ...game.game, communication: old },
			revision: 45
		});
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.game.game.communication).toEqual({
			...old,
			spectatorVoice: false,
			spectatorVideo: false
		});
	});

	it('keeps the parts it set', () => {
		const read = readGameFile({
			...game,
			game: { ...game.game, day: werewolf.day },
			revision: 23
		});
		expect(read.ok && read.game.game.day).toEqual(werewolf.day);
	});

	it('keeps Travellers joining and Fabled and Loric as rules, from before types had roles', () => {
		const types = botc.types.map(({ id, one, many, alignment }) => ({ id, one, many, alignment }));
		const read = readGameFile({ ...game, game: { ...game.game, types }, revision: 25 });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		const roles = Object.fromEntries(read.game.game.types.map((t) => [t.id, t.role]));
		expect(roles).toEqual({
			townsfolk: undefined,
			outsider: undefined,
			minion: undefined,
			demon: undefined,
			traveller: 'joins',
			fabled: 'rule',
			loric: 'rule'
		});
	});

	it('keeps its nights and days, named as before, from before rounds were phases', () => {
		const rounds = {
			kind: 'night-day',
			night: 'Dusk {number}',
			day: 'Morning {number}',
			firstNightNumber: 0,
			firstNight: 'Prologue',
			nightOrder: { first: 'Prologue', other: 'Each dusk' }
		};
		const read = readGameFile({ ...game, game: { ...game.game, rounds }, revision: 26 });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.game.game.rounds).toEqual({
			phases: [
				{ runs: 'night', name: 'Dusk {number}', firstNumber: 0, first: 'Prologue' },
				{ runs: 'day', name: 'Morning {number}' }
			],
			nightOrder: { first: 'Prologue', other: 'Each dusk' }
		});
	});

	it('keeps calling them Jinxes, from before a game named its Interaction Overrides', () => {
		const terms = { host: 'Moderator', elimination: 'Lynch', role: 'Card', board: 'Table' };
		const old = readGameFile({ ...game, game: { ...game.game, terms }, revision: 29 });
		expect(old.ok && old.game.game.terms).toEqual({
			...terms,
			override: 'Jinx',
			overrides: 'Jinxes'
		});
		const now = readGameFile(stampRevision({ ...game, game: { ...game.game, terms } }));
		expect(now.ok && now.game.game.terms).toEqual(terms);
	});

	it('plays them as nothing from revision 24 on', () => {
		const read = readGameFile(stampRevision(game));
		expect(read.ok && read.game.game.day).toEqual({ kind: 'none' });
		expect(read.ok && read.game.game.nominations).toEqual({});
	});
});

describe('reading a stamped file', () => {
	it('leaves the stamp off the mode or rule it reads, so kept rules compare equal', () => {
		const rule = JSON.parse(
			readFileSync(new URL(`revision-${KEPT_FROM_REVISION}.json`, DIR), 'utf8')
		).rules[0];
		const read = readSpecialRuleFile(stampRevision(rule));
		expect(read.ok && 'revision' in read.rule).toBe(false);
	});
});

describe('the special rules a game keeps (M103 step 2c)', () => {
	it('reads each kept rule back as the file it was added as', () => {
		const rule = specialRuleById('plus-one')!;
		expect(keptSpecialRules([gameRuleOf(rule)])).toEqual([rule]);
	});

	it('leaves out Fabled and Loric, which the game reads as characters', () => {
		const angel = { id: 'angel', name: 'Angel', group: 'fabled', setup: {} };
		expect(keptSpecialRules([angel])).toEqual([]);
	});

	it('leaves out a kept rule that no longer reads as a file', () => {
		expect(keptSpecialRules([{ id: 'odd', name: 'Odd', setup: {} }])).toEqual([]);
		expect(keptSpecialRules(undefined)).toEqual([]);
	});
});
