/**
 * What a game of one's own holds (M136, Trevor 2026-12-18: "Need to be able to load in characters
 * into a game as well, and other scripts"): its characters, scripts and info token cards are
 * checked with the file, and play as the game's own.
 */
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { loadScript, toScript } from '#lib/core/data/script.ts';
import { startingRuleCharacters } from '#lib/core/data/script-rules.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import { madeFontsOf, readScriptGame, rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { partsOfGame, readGame } from '#lib/core/data/ruleset/read.ts';
import { freeId, gameScriptJson, gameScripts, scriptsWithout } from './game-contents.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';
import { nightSheetOf } from '#lib/core/rules/night/game-sheet.ts';
import { stepInfoCards } from '#lib/core/rules/night/info-token-characters.ts';
import { copiedEntry, gameSource, readSource, typeInGame } from './game-copy.ts';
import { gameFileRuleset } from './games.ts';
import { checkSharedFile } from './shared-file.ts';
import type { GameFile } from './types.ts';
import { parseGame, parseModeOrRule } from './validate.ts';
import type { Json } from '#lib/core/data/validate.ts';
import { WEREWOLF, addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const data = testGameData();
const seer = { id: 'seer', name: 'Seer', team: 'villager', ability: 'Each night, check a player.' };
const wolf = { id: 'wolf', name: 'Wolf', team: 'werewolf', ability: 'Each night, kill.' };
const header = {
	kind: 'game',
	format: 2,
	id: 'village-wolves',
	name: 'Village Wolves',
	version: 1,
	sources: [],
	setup: {},
	game: partsOfGame(WEREWOLF)
};
const full = {
	...header,
	characters: [seer, wolf],
	scripts: [
		{ id: 'first-night', name: 'First night', author: 'Ann', characters: ['wolf', 'seer'] }
	],
	infoTokens: [{ id: 'pack', text: 'This is your pack', group: 'info', asks: { characters: 3 } }]
};

function game(value: unknown): GameFile {
	const read = parseGame(value);
	if (!read.ok) throw new Error(read.issues.join('\n'));
	return read.game;
}
const issues = (value: unknown) => {
	const read = parseGame(value);
	return read.ok ? [] : read.issues;
};

describe('a game file’s contents', () => {
	it('keeps its characters, scripts and cards, and leaves out what it has none of', () => {
		const read = game(full);
		expect(read.characters).toEqual([seer, wolf]);
		expect(read.scripts).toEqual(full.scripts);
		expect(read.infoTokens).toEqual(full.infoTokens);
		expect(Object.keys(game({ ...header, characters: [], scripts: [] }))).not.toContain(
			'characters'
		);
	});

	it('names each problem where it is', () => {
		expect(
			issues({
				...full,
				characters: [seer, { ...wolf, team: 'demon' }, seer],
				scripts: [{ id: 'A b', name: '', characters: ['seer', 'seer', 'ghost'] }],
				infoTokens: [{ id: 'pack', text: 'This is your pack' }, {}]
			}).map((i) => i.split(': ')[0])
		).toEqual([
			'characters[1].team',
			'characters[2].id',
			'scripts[0].id',
			'scripts[0].name',
			'scripts[0].characters[1]',
			'scripts[0].characters[2]',
			'infoTokens[0].group',
			'infoTokens[1]'
		]);
		expect(issues({ ...full, characters: {}, scripts: [] })).toContain(
			'characters: expected a list, got object'
		);
	});

	it('is only a game of one’s own that holds them', () => {
		const games = [{ id: 'botc', version: 1 }];
		const read = parseModeOrRule({ ...header, kind: 'game-mode', games, characters: [seer] });
		expect(read.ok ? [] : read.issues).toContain('characters: only a game of its own holds these');
	});

	it('lets its setup name its own characters', () => {
		const banned = { ...full, setup: { restricted: [{ kind: 'ban', banned: ['wolf'] }] } };
		const known = new Set<string>();
		const read = parseGame(banned, known);
		const unknown = read.ok ? [] : read.issues.filter((i) => i.includes('unknown character'));
		expect(unknown).toEqual([]);
	});

	it('is checked before it is shared or downloaded', () => {
		expect(checkSharedFile('game', full, data).ok).toBe(true);
		const bad = checkSharedFile('game', { ...full, characters: [{ id: 'x' }] }, data);
		expect(bad.ok).toBe(false);
	});
});

// M201: a game brings a background, made of layers.
describe('a game’s background', () => {
	const layers = [
		{ kind: 'colour', name: 'Sky', params: {} },
		{ kind: 'glow', name: 'Lamp', params: { strength: 900 } }
	];

	it('is kept with its layers cleaned up', () => {
		const { background } = game({ ...full, background: { name: ' Dusk ', layers } });
		expect(background?.name).toBe('Dusk');
		expect(background?.layers.map((l) => l.kind)).toEqual(['colour', 'glow']);
		expect(background?.layers[1].params.strength).toBeLessThan(900);
		// Saved and read again, it is the same.
		expect(game({ ...full, background }).background).toEqual(background);
	});

	it('says what is wrong with one that doesn’t read', () => {
		expect(issues({ ...full, background: 'dusk' })[0]).toMatch(/^background: /);
		expect(issues({ ...full, background: { layers } })[0]).toMatch(/^background\.name: /);
		expect(issues({ ...full, background: { name: 'Dusk', layers: [] } })[0]).toMatch(
			/^background\.layers/
		);
	});

	it('takes 100 KB at most', () => {
		// A picture of one dot with a long tail.
		const dot = atob(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
		);
		const picture = `data:image/png;base64,${btoa(dot + '\0'.repeat(80_000))}`;
		expect(
			issues({
				...full,
				background: { name: 'Big', layers: [{ kind: 'picture', name: 'P', params: {}, picture }] }
			})[0]
		).toMatch(/^background: may take 100 KB/);
	});

	it('is a whole game’s alone', () => {
		const read = parseModeOrRule({
			...header,
			kind: 'game-mode',
			games: [{ id: full.id, version: 1 }],
			background: { name: 'Dusk', layers }
		});
		expect(read.ok ? [] : read.issues).toContain(
			'background: only a game of its own has a background'
		);
	});
});

// Trevor (2026-12-22): creators choose fonts for what they make.
describe('a game’s fonts', () => {
	const fonted = { ...full, fonts: { heading: 'creepster', ability: 'lexend' } };

	it('are kept with the game, and one this build doesn’t have is left out', () => {
		expect(game(fonted).fonts).toEqual(fonted.fonts);
		expect(game({ ...full, fonts: { heading: 'later-font' } })).not.toHaveProperty('fonts');
		expect(issues({ ...full, fonts: 'creepster' })[0]).toMatch(/^fonts: /);
	});

	it('are only for a game of one’s own', () => {
		const games = [{ id: 'botc', version: 1 }];
		const { fonts } = fonted;
		const read = parseModeOrRule({ ...header, kind: 'game-mode', games, fonts });
		expect(read.ok ? [] : read.issues).toContain('fonts: only a game of its own has fonts');
	});

	it('come with its scripts, and a script’s own font wins for the part it sets', () => {
		const file = game(fonted);
		const [meta, ...rest] = gameScriptJson(file, gameScripts(file)[0]);
		expect(madeFontsOf(loadScript([meta, ...rest], data).script)).toEqual(fonted.fonts);
		const own = { ...(meta as object), fonts: { heading: 'caveat' } };
		expect(madeFontsOf(loadScript([own, ...rest], data).script)).toEqual({
			heading: 'caveat',
			ability: 'lexend'
		});
	});
});

describe('a game’s scripts', () => {
	it('load with the game’s own characters, types and cards', () => {
		const file = game(full);
		const { script, ok } = loadScript(gameScriptJson(file, gameScripts(file)[0]), data);
		expect(ok).toBe(true);
		expect(script?.name).toBe('First night');
		expect(script?.characters.map((c) => [c.id, c.type])).toEqual([
			['wolf', 'werewolf'],
			['seer', 'villager']
		]);
		expect(script?.meta.game?.id).toBe('village-wolves');
		expect(script?.meta.game?.infoTokens?.map((c) => c.text)).toEqual(['This is your pack']);
	});

	it('start with nobody beside the game, as its types have no House Brew', () => {
		const { script } = loadScript(gameScriptJson(game(full), gameScripts(game(full))[0]), data);
		const played = toScript(script!);
		expect(startingRuleCharacters(played, characterLookup(data, played))).toEqual([]);
	});

	it('are all its characters when it has none', () => {
		const file = game({ ...full, scripts: undefined });
		expect(gameScripts(file)).toEqual([
			{ id: 'all', name: 'Village Wolves', characters: ['seer', 'wolf'] }
		]);
		expect(gameScripts(game(header))).toEqual([]);
	});

	it('lose a character the game no longer holds, and go when empty', () => {
		const scripts = [
			{ id: 'a', name: 'A', characters: ['seer', 'wolf'] },
			{ id: 'b', name: 'B', characters: ['wolf'] }
		];
		expect(scriptsWithout(scripts, 'wolf')).toEqual([{ id: 'a', name: 'A', characters: ['seer'] }]);
	});
});

it('carries its cards in a script and reads them back', () => {
	const carried = JSON.parse(JSON.stringify(gameFileRuleset(game(full))));
	const read = readScriptGame({ game: carried }, (m) => {
		throw new Error(m);
	});
	expect(read.game?.infoTokens).toEqual(gameFileRuleset(game(full)).infoTokens);
});

it('lets a character show one of the game’s own cards at night, and no other', () => {
	const packed = (card: string) => ({
		...full,
		characters: [
			seer,
			{
				...wolf,
				otherNightReminder: 'Show the pack.',
				rules: { infoTokenCharacters: { [card]: { characters: ['self'], offer: true } } }
			}
		]
	});
	expect(issues(packed('game:pack'))).toEqual([]);
	expect(issues(packed('game:herd')).join()).toContain('not one of the game’s info tokens');
	const file = game(packed('game:pack'));
	const { script } = loadScript(gameScriptJson(file, gameScripts(file)[0]), data);
	const shown = script!.characters.find((c) => c.id === 'wolf')!;
	const cards = stepInfoCards(shown, shown.otherNightReminder, { script: toScript(script!) });
	expect(cards.map((c) => [c.token.id, c.filled?.characterIds])).toEqual([['pack', ['wolf']]]);
});

describe('a game’s night order', () => {
	const wakes = (id: string, after?: string) => ({
		...seer,
		id,
		name: id,
		otherNightReminder: 'Wakes.',
		rules: { nightOrder: { other: { stage: 'learns', ...(after ? { after } : {}) } } }
	});
	// Written out of order, each after the one before it.
	const file = game({
		...header,
		characters: [wakes('third', 'second'), wakes('second', 'first'), wakes('first')],
		scripts: [{ id: 'two', name: 'Two', characters: ['third', 'first'] }]
	});

	it('is of every character it holds, and none when none says where it wakes', () => {
		expect(gameFileRuleset(file).nightSheet?.otherNight).toEqual([
			'dusk',
			'first',
			'second',
			'third',
			'dawn'
		]);
		expect(gameFileRuleset(game(full)).nightSheet).toBeUndefined();
	});

	it('stays right on a script that leaves out the character another follows', () => {
		const { script } = loadScript(gameScriptJson(file, file.scripts![0]), data);
		const { steps } = nightOrder({
			night: 'other',
			sheet: nightSheetOf(rulesetOf(toScript(script!)), data),
			inPlay: script!.characters,
			players: 7
		});
		expect(steps.map((s) => s.id)).toEqual(['dusk', 'first', 'third', 'dawn']);
	});

	it('is read back from a script, and refused when it isn’t two lists of ids', () => {
		const carried = JSON.parse(JSON.stringify(gameFileRuleset(file)));
		const read = readGame(carried);
		expect(read.ok && read.ruleset.nightSheet).toEqual(gameFileRuleset(file).nightSheet);
		expect(readGame({ ...carried, nightSheet: { firstNight: [1], otherNight: [] } }).ok).toBe(
			false
		);
	});
});

describe('copying a character into a game', () => {
	const types = WEREWOLF.types;
	it('keeps its type when the game has it, else takes the first dealt one on its side', () => {
		expect(typeInGame('werewolf', 'evil', types)).toBe('werewolf');
		const villager = types.find((t) => t.id === 'villager');
		expect(typeInGame('townsfolk', villager?.alignment, types)).toBe('villager');
	});

	it('writes it out whole, with its rules and its icon', () => {
		const seer = gameSource(BAR_THE_DOORS.id, data).find((s) => s.character.id === 'seer');
		if (!seer) throw new Error('no Seer');
		const entry = copiedEntry(seer, types);
		expect(entry).toMatchObject({
			id: 'seer',
			team: 'villager',
			image: '/data/icons/emoji/crystal-ball.svg'
		});
		expect(entry.rules).toBeDefined();
	});

	it('reads cleanly for every character of every game', () => {
		addTestGames(true);
		for (const id of [MAIN_GAME.id, BAR_THE_DOORS.id]) {
			const characters = gameSource(id, data).map((c) => copiedEntry(c, types));
			expect(characters.length, id).toBeGreaterThan(2);
			expect(issues({ ...header, characters }), id).toEqual([]);
		}
		addTestGames();
	});

	it('leaves behind a card of the game it comes from, unless this game has it', () => {
		addTestGames(true);
		const manager = gameSource(MAIN_GAME.id, data).find((s) => s.character.id === 'stagemanager')!;
		const cards = (entry: Json) => Object.keys((entry.rules as Json).infoTokenCharacters as Json);
		expect(cards(copiedEntry(manager, types))).toEqual(['selected-you']);
		expect(cards(copiedEntry(manager, types, ['bluffing-as']))).toEqual([
			'selected-you',
			'game:bluffing-as'
		]);
		addTestGames();
	});

	it('reads a script, a collection, a list or one character', () => {
		const names = (json: unknown) => readSource(json, data)?.characters.map((c) => c.character.id);
		const mine = { id: 'My_Seer', name: 'My Seer', team: 'townsfolk', ability: 'Learns.' };
		const script = readSource([{ id: '_meta', name: 'Mine', author: 'Ann' }, mine, 'outlaw'], data);
		expect(script).toMatchObject({ name: 'Mine', author: 'Ann' });
		expect(script?.characters.map((c) => [c.entry.id, c.alignment])).toEqual([
			['myseer', 'good'],
			['outlaw', 'evil']
		]);
		expect(names({ id: 'c', name: 'C', characters: [mine] })).toEqual(['myseer']);
		expect(names([mine])).toEqual(['myseer']);
		expect(names(mine)).toEqual(['myseer']);
		expect(readSource({ hello: 1 }, data)).toBeUndefined();
	});

	it('reads another game’s file, and characters of its own types that name no game', () => {
		const names = (json: unknown) =>
			readSource(json, data, gameFileRuleset(game(header)))?.characters.map((c) => c.character.id);
		expect(names(full)).toEqual(['seer', 'wolf']);
		expect(names([{ id: '_meta', name: 'Farm' }, seer])).toEqual(['seer']);
		expect(names(wolf)).toEqual(['wolf']);
		expect(names({ characters: [wolf] })).toEqual(['wolf']);
		expect(names({ hello: 1 })).toBeUndefined();
		expect(names({ ...full, scripts: 'none' })).toBeUndefined();
	});
});

it('makes ids nothing else has', () => {
	expect(freeId('The Long Night!', ['the-long-night'])).toBe('the-long-night-2');
	expect(freeId('夜', [])).toBe('item');
});
