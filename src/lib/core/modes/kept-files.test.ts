/**
 * Shared files keep reading in every later build (Trevor, 2026-12-17): each revision from
 * KEPT_FROM_REVISION has an upgrade step, and every frozen file in `kept-files/` still reads as
 * it did. A new optional field passes; a field moved or removed, or a default changed, fails
 * until the revision goes up with a step that converts older files.
 */
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { GAME_MODE_REVISION } from './guide-fields.ts';
import mainGame from '#lib/core/data/ruleset/main-game.json' with { type: 'json' };
import { isObject } from '#lib/core/data/validate.ts';
import { DEFAULT_COMMUNICATION } from '#lib/core/sync/room-voice.ts';
import { MINIMAL_EXAMPLE } from './mode-guide.ts';
import { RULE_MINIMAL_EXAMPLE } from './rule-guide.test-support.ts';
import { specialRuleById } from '#lib/core/testing/special-rules/index.ts';
import {
	frozenFiles,
	frozenRevisions,
	readFrozen,
	unstampedFile
} from './kept-files.test-support.ts';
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
import { werewolfJson as werewolf } from '#lib/core/testing/games/index.ts';

/** The last revision that rose with every change to the format, however small. */
const EVERY_CHANGE_UNTIL = 47;

describe('files kept readable across revisions', () => {
	it('has an upgrade step for every revision since files were kept', () => {
		expect(GAME_MODE_REVISION).toBeGreaterThanOrEqual(KEPT_FROM_REVISION);
		for (let r = KEPT_FROM_REVISION; r < GAME_MODE_REVISION; r++)
			expect(
				UPGRADES[r],
				`GAME_MODE_REVISION went past ${r}: add UPGRADES[${r}] in kept-files.ts`
			).toBeTypeOf('function');
	});

	it('keeps frozen files of the first kept revision and of this one', () => {
		expect(frozenRevisions()).toContain(KEPT_FROM_REVISION);
		expect(frozenRevisions(), 'GAME_MODE_REVISION went up: run `npm run format:freeze`').toContain(
			GAME_MODE_REVISION
		);
	});

	it.each(
		frozenRevisions().flatMap((r) =>
			frozenFiles(r).map((frozen) => [r, String(frozen.file.id), frozen] as const)
		)
	)('still reads revision %i’s %s as it did', (_, id, { file, reads }) => {
		expect(
			readFrozen(file),
			`${id} no longer reads as it did, so files people have shared don't either. Something new and optional leaves them alone; for anything else raise GAME_MODE_REVISION, add the step to UPGRADES and run \`npm run format:freeze\``
		).toMatchObject((reads ?? unstampedFile(file)) as object);
	});

	it('goes up only for a step that converts older files (Trevor, 2026-12-22)', () => {
		const idle: number[] = [];
		for (let r = EVERY_CHANGE_UNTIL; r < GAME_MODE_REVISION; r++) {
			const files = frozenRevisions()
				.filter((frozen) => frozen <= r)
				.flatMap(frozenFiles)
				.map(({ file }) => upgradeFile(file, UPGRADES, r))
				.flatMap((up) => (up.ok && isObject(up.file) ? [up.file] : []));
			if (files.every((file) => isDeepStrictEqual(UPGRADES[r]!(file), file))) idle.push(r);
		}
		expect(
			idle,
			'These steps change no frozen file: a change that converts nothing needs no new revision'
		).toEqual([]);
	});

	it('drops a field the format doesn’t have from a file written before it was refused', () => {
		const rule = { ...RULE_MINIMAL_EXAMPLE, note: 'Mine' };
		const old = readSpecialRuleFile({ ...rule, revision: 46 });
		expect(old.ok && 'note' in old.rule).toBe(false);
		expect(old.ok).toBe(true);
		const now = readSpecialRuleFile({ ...rule, revision: 47 });
		expect(now.ok ? [] : now.issues).toEqual([
			'note: unknown field',
			expect.stringContaining('Refresh the app')
		]);
	});

	it('offers a refresh for a part or choice it doesn’t know, and not for other problems', () => {
		const issues = (file: unknown) => {
			const read = readGameModeFile(file);
			return read.ok ? '' : read.issues.join('\n');
		};
		const setup = { newPart: {} };
		expect(issues({ ...MINIMAL_EXAMPLE, setup })).toContain('Refresh the app');
		expect(issues({ ...MINIMAL_EXAMPLE, name: '' })).not.toContain('Refresh the app');
	});

	it.each([
		[true, 'either'],
		[false, 'person']
	])('reads a revision 35 night with narrated %s as host %s', (narrated, by) => {
		const night = { kind: 'host', narrated, bluffs: true };
		expect(upgradeFile({ id: 'x', revision: 35, game: { night } })).toMatchObject({
			ok: true,
			file: { game: { host: { by }, night: { kind: 'host', bluffs: 3 } } }
		});
	});

	it('takes "standard" out of the setup sections, and gives bluffs a number (revision 48)', () => {
		const setup = {
			counts: { kind: 'standard' },
			setupModifiers: { kind: 'standard' },
			duplicates: { kind: 'standard', cite: 'https://x.example' },
			winConditions: { kind: 'standard' },
			bluffs: { kind: 'none', instructions: 'None.' },
			deaths: { kind: 'private' }
		};
		const read = (file: object) => {
			const up = upgradeFile({ id: 'x', revision: 47, ...file });
			return up.ok ? up.file : up.issues;
		};
		// `counts` makes the file a game mode, so it stays, by the setup table's own name.
		expect(read({ setup })).toEqual({
			id: 'x',
			revision: GAME_MODE_REVISION,
			setup: {
				counts: { kind: 'table' },
				bluffs: { count: 0, instructions: 'None.' },
				deaths: { kind: 'private' }
			}
		});
		expect(read({ setup: { bluffs: { kind: 'standard' } } })).toMatchObject({ setup: {} });
		expect(read({ game: { night: { kind: 'host', bluffs: false } } })).toMatchObject({
			game: { night: { kind: 'host', bluffs: 0 } }
		});
	});

	it('makes a table of counts a rule for each type, dealing the same (revision 49)', () => {
		const read = (setup: object) => {
			const up = upgradeFile({ id: 'x', revision: 48, game: { setup } });
			return up.ok ? up.file : up.issues;
		};
		const counts = {
			5: { villager: 4, wolf: 1, mountainman: 0 },
			6: { villager: 4, wolf: 1, mountainman: 1 },
			7: { villager: 5, wolf: 2, mountainman: 0 }
		};
		expect(read({ kind: 'table', min: 5, max: 7, counts })).toMatchObject({
			game: {
				setup: {
					min: 5,
					max: 7,
					counts: {
						villager: { kind: 'rest' },
						wolf: { kind: 'steps', start: 1, from: 7 },
						mountainman: { kind: 'each', counts: { '5': 0, '6': 1, '7': 0 } }
					}
				}
			}
		});
		expect(read({ kind: 'free', min: 1, max: 20 })).toEqual({
			id: 'x',
			revision: GAME_MODE_REVISION,
			game: { setup: { min: 1, max: 20 } }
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
			terms: mainGame.terms,
			types: mainGame.types,
			alignments: mainGame.alignments
		}
	};

	it('keeps the Clocktower parts it played with when it left them out', () => {
		const read = readGameFile({ ...game, revision: 23 });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.game.game.day).toEqual({ kind: 'block', votes: 'sequence' });
		expect(read.game.game.death.vote).toBe('once');
		expect(read.game.game.setup.counts?.townsfolk).toEqual({ kind: 'rest' });
		const { by, ...limits } = mainGame.nominations;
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
		const types = mainGame.types.map(({ id, one, many, alignment }) => ({
			id,
			one,
			many,
			alignment
		}));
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
		const read = readSpecialRuleFile(stampRevision(RULE_MINIMAL_EXAMPLE));
		expect(read.ok && 'revision' in read.rule).toBe(false);
	});
});

describe('the special rules a game keeps (M103 step 2c)', () => {
	it('reads each kept rule back as the file it was added as', () => {
		const rule = specialRuleById('plus-one')!;
		expect(keptSpecialRules([gameRuleOf(rule)])).toEqual([rule]);
	});

	it('leaves out Fabled and Loric, which the game reads as characters', () => {
		const luckyhorseshoe = {
			id: 'luckyhorseshoe',
			name: 'Lucky Horseshoe',
			group: 'fabled',
			setup: {}
		};
		expect(keptSpecialRules([luckyhorseshoe])).toEqual([]);
	});

	it('leaves out a kept rule that no longer reads as a file', () => {
		expect(keptSpecialRules([{ id: 'odd', name: 'Odd', setup: {} }])).toEqual([]);
		expect(keptSpecialRules(undefined)).toEqual([]);
	});
});
