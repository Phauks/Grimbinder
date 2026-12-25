import { describe, expect, it } from 'vitest';
import { loadScript } from '#lib/core/data/script.ts';
import { partsOfGame } from '#lib/core/data/ruleset/read.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { parseGame } from '#lib/core/modes/validate.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { convertScript, converts, targetOfFile, wayFor, wayThere } from './convert-script.ts';
import { readConverterFile, type ConverterFile } from './converter-file.ts';

const data = committedGameData();
const file: ConverterFile = {
	kind: 'converter',
	format: 1,
	id: 'to-frontier',
	name: 'To the frontier',
	from: 'Clocktower',
	to: { id: 'frontier', name: 'Frontier' },
	pairs: { chef: 'counter', imp: 'outlaw', fortuneteller: 'reader' }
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
		{ id: 'outlaw', name: 'Outlaw', team: 'demon', ability: 'Each night, kill.' }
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
		const spelled = readConverterFile({ ...file, pairs: { Fortune_Teller: 'reader' } });
		expect(spelled.ok && spelled.converter.pairs).toEqual({ fortuneteller: 'reader' });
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
		expect(problem({ pairs: { chef: 3 } })).toBe('bad-pairs pairs.chef');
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
		jinxes: [{ id: 'imp', reason: 'The Baker and the Imp share bread.' }]
	};
	const script = [
		{
			id: '_meta',
			name: 'Bread and circuses',
			author: 'Ann',
			ruleset: MAIN_GAME.id,
			firstNight: ['dusk', 'chef', 'monk', 'dawn']
		},
		'chef',
		{ id: 'fortune_teller' },
		homebrew,
		'monk',
		'imp'
	];

	it('swaps each pair, keeps homebrew characters and says who it left out', () => {
		const made = convertScript(script, wayThere(file), targetOfFile(game));
		expect(made.changed).toEqual([
			{ from: 'chef', to: 'counter' },
			{ from: 'fortuneteller', to: 'reader' },
			{ from: 'imp', to: 'outlaw' }
		]);
		expect(made.kept.map((c) => c.name)).toEqual(['Baker']);
		expect(made.leftOut).toEqual([{ id: 'monk', name: 'monk' }]);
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
			'counter',
			'outlaw',
			'reader'
		]);
	});

	it('carries the night order and Interaction Overrides over to the new characters', () => {
		const { json } = convertScript(script, wayThere(file), targetOfFile(game));
		expect(json[0]).toMatchObject({ firstNight: ['dusk', 'counter', 'dawn'] });
		expect(json).toContainEqual({
			...homebrew,
			jinxes: [{ id: 'outlaw', reason: homebrew.jinxes[0].reason }]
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
		const both = { ...file, fromId: MAIN_GAME.id, pairs: { ...file.pairs, monk: 'counter' } };
		expect(wayFor(both, script)?.to.name).toBe('Frontier');
		expect(wayFor(both, ['counter', 'outlaw', 'chef'])).toEqual({
			from: file.to,
			to: { id: MAIN_GAME.id, name: 'Clocktower' },
			pairs: { counter: 'chef', outlaw: 'imp', reader: 'fortuneteller' }
		});
	});

	it('goes from the game the script names, though both games have those ids', () => {
		const both = { ...file, fromId: MAIN_GAME.id, pairs: { chef: 'imp', imp: 'chef' } };
		const from = (ruleset: string) =>
			wayFor(both, [{ id: '_meta', name: 'x', ruleset }, 'chef', 'imp'])?.from.name;
		expect(from('frontier')).toBe('Frontier');
		expect(from(MAIN_GAME.id)).toBe('Clocktower');
	});

	it('only goes one way when the file doesn’t say which game it started from', () => {
		expect(wayFor(file, ['counter', 'outlaw'])).toBeUndefined();
	});

	it('brings a script back as it was, with the characters only the other game has', () => {
		const both = { ...file, fromId: MAIN_GAME.id };
		const there = convertScript(script, wayThere(both), targetOfFile(game));
		const way = wayFor(both, there.json);
		const back = convertScript(there.json, way!, {
			name: 'Clocktower',
			meta: { id: '_meta' },
			entries: new Map(['chef', 'fortuneteller', 'imp'].map((id) => [id, id])),
			types: MAIN_GAME.types
		});
		expect(back.kept.map((c) => c.name)).toEqual(['Baker']);
		expect(back.json[0]).toMatchObject({ name: 'Bread and circuses (Clocktower)' });
		expect(back.json[0]).not.toHaveProperty('game');
		expect(back.json.slice(1)).toEqual(['chef', 'fortuneteller', homebrew, 'imp']);
		expect(loadScript(back.json, data).script?.characters).toHaveLength(4);
	});

	it('is offered only for a script it knows a character of', () => {
		expect(converts(file, script)).toBe(true);
		expect(converts(file, [{ id: '_meta', name: 'x' }, 'monk', homebrew])).toBe(false);
	});
});
