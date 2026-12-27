import { describe, expect, it } from 'vitest';
import { loadScript } from '#lib/core/data/script.ts';
import { partsOfGame } from '#lib/core/data/ruleset/read.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { parseGame } from '#lib/core/modes/validate.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { convertScript, converts, targetOfFile, wayFor, wayThere } from './convert-script.ts';
import { readConverterFile, type ConverterFile } from './converter-file.ts';

const data = testGameData();
const file: ConverterFile = {
	kind: 'converter',
	format: 1,
	id: 'to-frontier',
	name: 'To the frontier',
	from: 'Clocktower',
	to: { id: 'frontier', name: 'Frontier' },
	pairs: { cardcounter: 'counter', outlaw: 'bandit', cardreader: 'reader' }
};
const read = parseGame({
	kind: 'game',
	format: 2,
	id: 'frontier',
	name: 'Frontier',
	version: 1,
	sources: [],
	setup: {},
	game: partsOfGame(MAIN_GAME),
	characters: [
		{ id: 'counter', name: 'Counter', team: 'townsfolk', ability: 'You start knowing a number.' },
		{ id: 'reader', name: 'Reader', team: 'townsfolk', ability: 'Each night, ask.' },
		{ id: 'bandit', name: 'Bandit', team: 'demon', ability: 'Each night, kill.' }
	]
});
if (!read.ok) throw new Error(read.issues.join('\n'));
const game = read.game;

const problem = (change: object) => {
	const got = readConverterFile({ ...file, ...change });
	return got.ok ? undefined : [got.problem, got.where].filter(Boolean).join(' ');
};

describe('a converter file', () => {
	it('reads, with ids written the way other tools write them', () => {
		expect(readConverterFile(file)).toEqual({ ok: true, converter: file });
		const spelled = readConverterFile({ ...file, pairs: { Card_Reader: 'reader' } });
		expect(spelled.ok && spelled.converter.pairs).toEqual({ cardreader: 'reader' });
	});

	it('says what is wrong', () => {
		expect(problem({ kind: 'connector' })).toBe('not-converter');
		expect(problem({ format: 2 })).toBe('other-format');
		expect(problem({ id: 'Not An Id' })).toBe('no-id');
		expect(problem({ name: ' ' })).toBe('no-name');
		expect(problem({ about: 'x'.repeat(601) })).toBe('too-long about');
		expect(problem({ from: undefined })).toBe('bad-game from');
		expect(problem({ to: { id: 'frontier' } })).toBe('bad-game to');
		expect(problem({ pairs: {} })).toBe('bad-pairs pairs');
		expect(problem({ pairs: { cardcounter: 3 } })).toBe('bad-pairs pairs.cardcounter');
	});

	it('is checked before it is shared or downloaded', () => {
		expect(checkSharedFile('converter', file, data)).toEqual({ ok: true, file });
		expect(checkSharedFile('converter', { ...file, pairs: [] }, data).ok).toBe(false);
	});
});

describe('converting a script', () => {
	const homebrew = {
		id: 'baker',
		name: 'Baker',
		team: 'outsider',
		ability: 'You have no ability.',
		jinxes: [{ id: 'outlaw', reason: 'The Baker and the Outlaw share bread.' }]
	};
	const script = [
		{
			id: '_meta',
			name: 'Bread and circuses',
			author: 'Ann',
			ruleset: MAIN_GAME.id,
			firstNight: ['dusk', 'cardcounter', 'deputy', 'dawn']
		},
		'cardcounter',
		{ id: 'card_reader' },
		homebrew,
		'deputy',
		'outlaw'
	];

	it('swaps each pair, keeps homebrew characters and says who it left out', () => {
		const made = convertScript(script, wayThere(file), targetOfFile(game));
		expect(made.changed).toEqual([
			{ from: 'cardcounter', to: 'counter' },
			{ from: 'cardreader', to: 'reader' },
			{ from: 'outlaw', to: 'bandit' }
		]);
		expect(made.kept.map((c) => c.name)).toEqual(['Baker']);
		expect(made.leftOut).toEqual([{ id: 'deputy', name: 'deputy' }]);
	});

	it('brings along one with no partner that the script only names, when its game is here', () => {
		const deputy = { id: 'deputy', name: 'Deputy', team: 'townsfolk', ability: 'You keep order.' };
		const known = new Map([['deputy', deputy]]);
		const made = convertScript(script, wayThere(file), targetOfFile(game), known);
		expect(made.kept.map((c) => c.name)).toEqual(['Baker', 'Deputy']);
		expect(made.leftOut).toEqual([]);
		expect(made.json).toContainEqual(deputy);
	});

	it('makes a script that loads and plays the other game, named for both', () => {
		const { script: loaded, problems } = loadScript(
			convertScript(script, wayThere(file), targetOfFile(game)).json,
			data
		);
		expect(problems.filter((p) => p.severity === 'error')).toEqual([]);
		expect(loaded?.name).toBe('Bread and circuses (Frontier)');
		expect(loaded?.meta.author).toBe('Ann');
		expect(loaded?.meta.game?.id).toBe('frontier');
		expect(loaded?.characters.map((c) => c.id).sort()).toEqual([
			'baker',
			'bandit',
			'counter',
			'reader'
		]);
	});

	it('carries the night order and Interaction Overrides over to the new characters', () => {
		const { json } = convertScript(script, wayThere(file), targetOfFile(game));
		expect(json[0]).toMatchObject({ firstNight: ['dusk', 'counter', 'dawn'] });
		expect(json).toContainEqual({
			...homebrew,
			jinxes: [{ id: 'bandit', reason: homebrew.jinxes[0].reason }]
		});
	});

	it('gives a homebrew character another id when the game has one by that name', () => {
		const made = convertScript(
			[{ ...homebrew, id: 'reader', name: 'Reader' }],
			wayThere(file),
			targetOfFile(game)
		);
		expect(made.kept.map((c) => c.name)).toEqual(['Reader']);
		expect(made.json[1]).toMatchObject({ id: 'reader-2' });
	});

	it('goes back by the characters the script has, to the first of two with one partner', () => {
		const both = { ...file, fromId: MAIN_GAME.id, pairs: { ...file.pairs, deputy: 'counter' } };
		expect(wayFor(both, script)?.to.name).toBe('Frontier');
		expect(wayFor(both, ['counter', 'bandit', 'cardcounter'])).toEqual({
			from: file.to,
			to: { id: MAIN_GAME.id, name: 'Clocktower' },
			pairs: { counter: 'cardcounter', bandit: 'outlaw', reader: 'cardreader' }
		});
	});

	it('goes from the game the script names, though both games have those ids', () => {
		const both = {
			...file,
			fromId: MAIN_GAME.id,
			pairs: { cardcounter: 'outlaw', outlaw: 'cardcounter' }
		};
		const from = (ruleset: string) =>
			wayFor(both, [{ id: '_meta', name: 'x', ruleset }, 'cardcounter', 'outlaw'])?.from.name;
		expect(from('frontier')).toBe('Frontier');
		expect(from(MAIN_GAME.id)).toBe('Clocktower');
	});

	it('only goes one way when the file doesn’t say which game it started from', () => {
		expect(wayFor(file, ['counter', 'bandit'])).toBeUndefined();
	});

	it('brings a script back as it was, with the characters only the other game has', () => {
		const both = { ...file, fromId: MAIN_GAME.id };
		const there = convertScript(script, wayThere(both), targetOfFile(game));
		const way = wayFor(both, there.json);
		const back = convertScript(there.json, way!, {
			name: 'Clocktower',
			meta: { id: '_meta' },
			entries: new Map(['cardcounter', 'cardreader', 'outlaw'].map((id) => [id, id])),
			types: MAIN_GAME.types
		});
		expect(back.kept.map((c) => c.name)).toEqual(['Baker']);
		expect(back.json[0]).toMatchObject({ name: 'Bread and circuses (Clocktower)' });
		expect(back.json[0]).not.toHaveProperty('game');
		expect(back.json.slice(1)).toEqual(['cardcounter', 'cardreader', homebrew, 'outlaw']);
		expect(loadScript(back.json, data).script?.characters).toHaveLength(4);
	});

	it('is offered only for a script it knows a character of', () => {
		expect(converts(file, script)).toBe(true);
		expect(converts(file, [{ id: '_meta', name: 'x' }, 'deputy', homebrew])).toBe(false);
	});
});
