import { describe, expect, it } from 'vitest';
import { collectionScripts, SCRIPT_COLLECTIONS } from '#lib/core/data/script-collections.ts';
import { loadScript, toScript } from '#lib/core/data/script.ts';
import type { Character, Script } from '#lib/core/data/types.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import {
	ownFilesOf,
	ownScriptFacts,
	parseRoomScriptPath,
	roomScriptPath,
	scriptFile,
	scriptFileText,
	scriptForPhone
} from './own-files.ts';

const HASH = 'b'.repeat(64);
// A 3 by 2 PNG: small enough to show.
const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC';
const SVG = 'data:image/svg+xml;base64,PHN2Zy8+';

const own = (id: string, image?: string | string[]): Character =>
	({
		id,
		name: id,
		type: 'townsfolk',
		ability: 'Each night, learn something.',
		...(image ? { image } : {})
	}) as Character;

const official: Script = {
	meta: { name: 'Plain' },
	entries: [
		{ kind: 'official', id: 'washerwoman' },
		{ kind: 'official', id: 'imp' }
	]
};

const homebrew: Script = {
	meta: { name: 'Mine', logo: 'https://pics.test/logo.png' },
	entries: [
		{ kind: 'official', id: 'washerwoman' },
		{ kind: 'custom', character: own('lamplighter', [PNG, 'https://cdn.test/lamp.png']) },
		{ kind: 'custom', character: own('mirror', SVG) }
	]
};

describe("the room's script as a file", () => {
	it('is the script in the shared format, its meta first', () => {
		const file = scriptFile(official);
		expect(file).toEqual([{ id: '_meta', name: 'Plain' }, 'washerwoman', 'imp']);
		expect(JSON.parse(scriptFileText(official))).toEqual(file);
	});

	it('loads from a path that names the room and the file', () => {
		expect(parseRoomScriptPath(roomScriptPath('123456', HASH))).toEqual({
			code: '123456',
			hash: HASH
		});
		expect(parseRoomScriptPath(`/api/room/123456/art/${HASH}`)).toBeUndefined();
		expect(parseRoomScriptPath(`/api/room/123456/script/${HASH}?x=1`)).toBeUndefined();
	});
});

describe("a script with the Storyteller's own files", () => {
	it('has nothing of their own with only official characters and no pictures', () => {
		expect(ownScriptFacts(official, 100)).toBeUndefined();
	});

	it("has nothing of their own in any script built into the app, a game's own characters included", () => {
		const data = committedGameData();
		for (const bundled of SCRIPT_COLLECTIONS.flatMap(collectionScripts)) {
			const script = toScript(loadScript(bundled.json, data).script!);
			expect(ownScriptFacts(script, 100), script.meta?.name).toBeUndefined();
		}
	});

	it('counts the pictures it holds and names the sites the rest come from', () => {
		expect(ownScriptFacts(homebrew, 900)).toEqual({
			bytes: 900,
			pictures: 1,
			sites: ['cdn.test', 'pics.test']
		});
	});

	it('shows no pictures on a phone until trusted, and never an unsafe one', () => {
		const before = scriptForPhone(homebrew, false);
		expect(before.meta?.logo).toBeUndefined();
		expect(before.entries.map((e) => e.kind === 'custom' && e.character.image)).toEqual([
			false,
			undefined,
			undefined
		]);
		const after = scriptForPhone(homebrew, true);
		expect(after.meta?.logo).toBe('https://pics.test/logo.png');
		expect(after.entries.map((e) => e.kind === 'custom' && e.character.image)).toEqual([
			false,
			[PNG, 'https://cdn.test/lamp.png'],
			undefined
		]);
		expect(homebrew.meta?.logo).toBe('https://pics.test/logo.png');
	});

	it('shows the app’s own character icons before it is trusted, and nothing like them', () => {
		const icon = '/data/icons/werewolf/seer.svg';
		const pictures = [
			icon,
			'https://pics.test/data/icons/werewolf/seer.svg',
			'/data/icons/../x.svg'
		];
		const script: Script = {
			meta: { name: 'Icons' },
			entries: pictures.map((p, i) => ({ kind: 'custom', character: own(`c${i}`, p) }))
		};
		expect(
			scriptForPhone(script, false).entries.map((e) => e.kind === 'custom' && e.character.image)
		).toEqual([icon, undefined, undefined]);
	});

	it('is an own file unless the game plays it from the Workshop', () => {
		const facts = { bytes: 900, pictures: 1, sites: [] };
		const file = { hash: HASH, own: facts };
		expect(ownFilesOf(undefined, { name: 'Mine', file }, [])).toEqual([
			{ kind: 'script', hash: HASH, name: 'Mine', own: facts }
		]);
		const fromWorkshop = [{ id: 'w1', kind: 'script', name: 'Mine', version: 1 }] as never;
		expect(ownFilesOf(undefined, { name: 'Mine', file }, fromWorkshop)).toEqual([]);
		// So is one that comes with a Workshop game (Trevor, 2026-12-23: games are Workshop items).
		const withGame = [{ id: 'w2', kind: 'game', name: 'Mine', version: 1 }] as never;
		expect(ownFilesOf(undefined, { name: 'Mine', file }, withGame)).toEqual([]);
		expect(ownFilesOf(undefined, { name: 'Plain', file: { hash: HASH } }, [])).toEqual([]);
	});
});
