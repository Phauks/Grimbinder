import { describe, expect, it } from 'vitest';
import { allNeeds } from './all-needs.ts';
import {
	canonicalJson,
	fitsKind,
	itemFacets,
	fileBytes,
	maxFile,
	MAX_FILE,
	MAX_TESTS,
	MAX_NAME,
	itemPath,
	parseItemPath,
	readPublish,
	workshopChecksum
} from './workshop.ts';

// A real 3 by 2 PNG: a Workshop pack holds its pictures, which are read for their size.
const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC';

const art = {
	kind: 'art-pack',
	format: 1,
	id: 'inked',
	name: 'Inked',
	pictures: {
		outlaw: { evil: PNG },
		cardcounter: { default: PNG }
	}
};

const mode = {
	kind: 'game-mode',
	name: '  Lantern Festival ',
	about: 'Each dawn one player bears a lantern.',
	game: 'botc',
	players: { min: 7, max: 15 },
	tags: ['Chaotic'],
	ai: ['words'],
	notes: 'First version.',
	access: 'everyone',
	needs: ['abcdefghij'],
	file: { id: 'lantern-festival', name: 'Lantern Festival', setup: {} },
	checksum: `sha256-${'0'.repeat(64)}`
};

const achievements = {
	kind: 'achievements',
	format: 1,
	id: 'milestones',
	name: 'Milestones',
	game: 'botc',
	achievements: [{ id: 'first', name: 'First', check: { kind: 'gamesPlayed', count: 1 } }]
};

describe('readPublish', () => {
	it('reads a game mode, trimming its name', () => {
		const read = { ...mode, name: 'Lantern Festival' };
		// One that doesn't say who needs it is for everyone.
		expect(readPublish(mode)).toEqual({ ...read, update: 'everyone' });
		expect(readPublish({ ...mode, update: 'fix' })?.update).toBe('fix');
		expect(readPublish({ ...mode, update: 'some' })).toBeUndefined();
	});

	it('needs to know whether AI was used, and which parts it made', () => {
		expect(readPublish({ ...mode, ai: [] })?.ai).toEqual([]);
		expect(readPublish({ ...mode, ai: undefined })).toBeUndefined();
		expect(readPublish({ ...mode, ai: ['everything'] })).toBeUndefined();
	});

	it('reads the team a new item goes up as, never on a new version', () => {
		expect(readPublish({ ...mode, as: ' Wildheart ' })?.as).toBe('Wildheart');
		expect(readPublish({ ...mode, as: '' })).toBeUndefined();
		expect(readPublish({ ...mode, as: 7 })).toBeUndefined();
		expect(readPublish({ ...mode, as: 'Wildheart', id: 'k3j4h5g6f7' })).toBeUndefined();
	});

	it('drops characters that change how text reads without showing', () => {
		const read = readPublish({
			...mode,
			name: 'Lantern\u202e Fest\u200bival',
			about: '\u2066Wolves\u2069 at night\ufeff'
		});
		expect(read?.name).toBe('Lantern Festival');
		expect(read?.about).toBe('Wolves at night');
	});

	it('reads a new version of an item by its id', () => {
		expect(readPublish({ ...mode, id: 'k3j4h5g6f7' })?.id).toBe('k3j4h5g6f7');
	});

	it('leaves players out when the author gave none', () => {
		expect(readPublish({ ...mode, players: undefined })).not.toHaveProperty('players');
	});

	it('refuses an unknown kind, tag or a tag twice', () => {
		expect(readPublish({ ...mode, kind: 'mod' })).toBeUndefined();
		expect(readPublish({ ...mode, tags: ['Spicy'] })).toBeUndefined();
		expect(readPublish({ ...mode, tags: ['Chaotic', 'Chaotic'] })).toBeUndefined();
	});

	it("refuses a tag that isn't the kind's own, such as a lobby's or a background's", () => {
		expect(readPublish({ ...mode, tags: ['Beginners welcome'] })).toBeUndefined();
		expect(readPublish({ ...mode, tags: ['Moving'] })).toBeUndefined();
		expect(readPublish({ ...mode, tags: ['Short games'] })?.tags).toEqual(['Short games']);
	});

	it('refuses a name too long or empty', () => {
		expect(readPublish({ ...mode, name: 'x'.repeat(MAX_NAME + 1) })).toBeUndefined();
		expect(readPublish({ ...mode, name: '   ' })).toBeUndefined();
	});

	it('needs a game for anything but a game, and none for a game', () => {
		expect(readPublish({ ...mode, game: undefined })).toBeUndefined();
		const game = {
			...mode,
			kind: 'game',
			tags: [],
			game: undefined,
			file: { id: 'hidden-wolves', game: { id: 'hidden-wolves' } }
		};
		expect(readPublish(game)?.kind).toBe('game');
		expect(readPublish({ ...game, game: 'botc' })).toBeUndefined();
	});

	it('refuses players out of order', () => {
		expect(readPublish({ ...mode, players: { min: 9, max: 5 } })).toBeUndefined();
		expect(readPublish({ ...mode, players: { min: 0, max: 5 } })).toBeUndefined();
	});

	it('refuses needs that are not item ids, twice, or the item itself', () => {
		expect(readPublish({ ...mode, needs: ['nope'] })).toBeUndefined();
		expect(readPublish({ ...mode, needs: ['abcdefghij', 'abcdefghij'] })).toBeUndefined();
		expect(readPublish({ ...mode, id: 'abcdefghij' })).toBeUndefined();
	});

	it('takes an art pack larger than other files, up to its own limit', () => {
		// A picture with room after it: its header still reads, and the file is that much bigger.
		const picture = `${PNG}${'A'.repeat(MAX_FILE)}`;
		const big = { ...art, pictures: { outlaw: { default: picture } } };
		expect(readPublish({ ...mode, kind: 'art-pack', tags: [], file: big })?.file).toEqual(big);
		const huge = {
			...art,
			pictures: { outlaw: { default: `${picture}${'A'.repeat(maxFile('art-pack'))}` } }
		};
		expect(readPublish({ ...mode, kind: 'art-pack', tags: [], file: huge })).toBeUndefined();
	});

	it('keeps a tests file beside the file, and leaves it out when there is none', () => {
		const tests = { tests: [{ name: 'Night 1', checks: [] }] };
		expect(readPublish({ ...mode, tests })?.tests).toEqual(tests);
		expect(readPublish(mode)).not.toHaveProperty('tests');
	});

	it('refuses tests not shaped like a tests file, or too large', () => {
		expect(readPublish({ ...mode, tests: [] })).toBeUndefined();
		expect(readPublish({ ...mode, tests: { tests: ['Night 1'] } })).toBeUndefined();
		expect(
			readPublish({ ...mode, tests: { tests: [{ name: 'x'.repeat(MAX_TESTS) }] } })
		).toBeUndefined();
	});

	it('refuses a file of the wrong kind or too large', () => {
		expect(readPublish({ ...mode, kind: 'script' })).toBeUndefined();
		expect(
			readPublish({ ...mode, file: { id: 'big', about: 'x'.repeat(MAX_FILE) } })
		).toBeUndefined();
	});

	it('counts a file’s size in bytes, so letters of any script weigh what they weigh', () => {
		const file = (letters: number) => ({ id: 'big', about: 'я'.repeat(letters) });
		const most = Math.floor((MAX_FILE - fileBytes(file(0))) / 2);
		expect(fileBytes(file(most))).toBeGreaterThan(MAX_FILE - 2);
		expect(readPublish({ ...mode, file: file(most) })).toBeDefined();
		expect(readPublish({ ...mode, file: file(most + 1) })).toBeUndefined();
	});
});

describe('fitsKind', () => {
	it('takes a script as a list and the rest as objects with an id', () => {
		expect(fitsKind('script', [{ id: '_meta', name: 'Mine' }])).toBe(true);
		expect(fitsKind('script', [])).toBe(false);
		expect(fitsKind('character', { id: 'lamplighter' })).toBe(true);
		expect(fitsKind('character', [])).toBe(false);
	});

	it('tells a game from a game mode by its game parts', () => {
		expect(fitsKind('game', { id: 'g', game: {} })).toBe(true);
		expect(fitsKind('game', { id: 'g' })).toBe(false);
		expect(fitsKind('special-rule', { id: 'r', game: {} })).toBe(false);
	});

	it('takes an info token set only when every card reads', () => {
		const set = {
			kind: 'info-tokens',
			format: 1,
			id: 'cards',
			name: 'Cards',
			game: 'werewolf',
			cards: [{ id: 'a', text: 'Who do you suspect?', group: 'questions' }]
		};
		expect(fitsKind('info-tokens', set)).toBe(true);
		expect(fitsKind('info-tokens', { ...set, cards: [{ id: 'a', text: 'A' }] })).toBe(false);
		expect(fitsKind('art-pack', set)).toBe(false);
	});

	it('takes a collection of official ids and whole characters', () => {
		const lamplighter = { id: 'lamplighter', name: 'Lamplighter', team: 'townsfolk' };
		expect(fitsKind('collection', { id: 'c', characters: ['outlaw', lamplighter] })).toBe(true);
		expect(fitsKind('collection', { id: 'c', characters: [''] })).toBe(false);
		expect(fitsKind('collection', { id: 'c' })).toBe(false);
	});

	it('takes an art pack only when the app can read it as one', () => {
		expect(fitsKind('art-pack', art)).toBe(true);
		expect(fitsKind('art-pack', { ...art, pictures: { outlaw: 'https://art.test/imp.png' } })).toBe(
			false
		);
		expect(fitsKind('art-pack', { ...art, pictures: {} })).toBe(false);
		expect(fitsKind('art-pack', { ...art, kind: 'collection' })).toBe(false);
	});

	it('takes an achievements set only when the app can read it as one', () => {
		expect(fitsKind('achievements', achievements)).toBe(true);
		expect(fitsKind('achievements', { ...achievements, achievements: [] })).toBe(false);
	});
});

describe('itemFacets', () => {
	it("reads a character's type and a collection's size", () => {
		expect(itemFacets('character', { id: 'x', team: 'outsider' })).toEqual({ type: 'outsider' });
		expect(itemFacets('character', { id: 'x', team: 'Not a type!' })).toEqual({});
		expect(itemFacets('collection', { id: 'c', characters: ['outlaw', 'peepingtom'] })).toEqual({
			count: 2
		});
		expect(itemFacets('game-mode', { id: 'm', team: 'outsider' })).toEqual({});
		expect(itemFacets('game', { id: 'g', game: { host: { by: 'either' } } })).toEqual({});
		expect(itemFacets('game', { id: 'g', game: { host: { by: 'app' } } })).toEqual({ byApp: true });
		expect(itemFacets('game', { id: 'g', game: { election: {} } })).toEqual({ byApp: true });
		expect(itemFacets('art-pack', art)).toEqual({ count: 2 });
		expect(itemFacets('achievements', achievements)).toEqual({ count: 1 });
		const cards = [{ id: 'a', text: 'A', group: 'info' }];
		const set = { kind: 'info-tokens', format: 1, id: 's', name: 'S', game: 'botc', cards };
		expect(itemFacets('info-tokens', set)).toEqual({ count: 1 });
	});
});

describe('item paths', () => {
	it('round-trips an item and its actions', () => {
		expect(parseItemPath('/api/workshop/items/abcdefghij')).toEqual({ id: 'abcdefghij' });
		expect(parseItemPath('/api/workshop/items/abcdefghij/favourite')).toEqual({
			id: 'abcdefghij',
			action: 'favourite'
		});
	});

	it('answers undefined for other paths', () => {
		expect(parseItemPath(itemPath('abcdefghij', 'people'))).toEqual({
			id: 'abcdefghij',
			action: 'people'
		});
		expect(parseItemPath('/api/workshop/items/ABC')).toBeUndefined();
		expect(parseItemPath('/api/workshop/items/abcdefghij/sell')).toBeUndefined();
		// One kept version, for a download or a look only.
		expect(parseItemPath('/api/workshop/items/abcdefghij/versions/2004001/download')).toEqual({
			id: 'abcdefghij',
			action: 'download',
			version: 2_004_001
		});
		expect(parseItemPath(itemPath('abcdefghij', 'file', 12))).toEqual({
			id: 'abcdefghij',
			action: 'file',
			version: 12
		});
		expect(itemPath('abcdefghij', 'favourite', 2)).toBe('/api/workshop/items/abcdefghij/favourite');
		expect(parseItemPath(itemPath('abcdefghij', 'connector', 4))).toEqual({
			id: 'abcdefghij',
			action: 'connector',
			version: 4
		});
		expect(parseItemPath('/api/workshop/items/abcdefghij/versions/2/favourite')).toBeUndefined();
		expect(parseItemPath('/api/workshop/items/abcdefghij/versions/0/file')).toBeUndefined();
		expect(parseItemPath('/api/workshop/items/abcdefghij/versions/2')).toBeUndefined();
	});
});

describe('allNeeds', () => {
	const needs: Record<string, string[]> = {
		mode: ['game', 'lamplighter'],
		lamplighter: ['game'],
		game: []
	};
	const needsOf = (id: string) => needs[id];

	it('lists what is needed before what needs it, once each', () => {
		expect(allNeeds('mode', needsOf)).toEqual(['game', 'lamplighter']);
	});

	it('leaves out items no longer published, and never loops', () => {
		expect(allNeeds('a', (id) => ({ a: ['gone', 'b'], b: ['a'] })[id])).toEqual(['b']);
	});
});

describe('checksums', () => {
	it('refuses a publish without a well-formed checksum', () => {
		expect(readPublish({ ...mode, checksum: undefined })).toBeUndefined();
		expect(readPublish({ ...mode, checksum: 'md5-abc' })).toBeUndefined();
		expect(readPublish({ ...mode, checksum: `sha256-${'A'.repeat(64)}` })).toBeUndefined();
	});

	it('writes the same data the same way whatever order its keys came in', () => {
		expect(canonicalJson({ b: [1, { d: 'x', c: null }], a: true })).toBe(
			'{"a":true,"b":[1,{"c":null,"d":"x"}]}'
		);
		expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
	});

	it('gives one SHA-256 for a file however it was sent, and another when it changes', async () => {
		const sum = await workshopChecksum({ id: 'x', name: 'X' });
		expect(sum).toMatch(/^sha256-[0-9a-f]{64}$/);
		expect(await workshopChecksum(JSON.parse('{"name":"X","id":"x"}'))).toBe(sum);
		expect(await workshopChecksum({ id: 'x', name: 'Y' })).not.toBe(sum);
		expect(await workshopChecksum({ id: 'x', name: 'X' }, { tests: [] })).not.toBe(sum);
	});

	it('is SHA-256 of the canonical JSON, so any tool can check it', async () => {
		// echo -n '{"file":"abc"}' | sha256sum
		expect(await workshopChecksum('abc')).toBe(
			'sha256-71349a96fa33705691d6a81eaea898d9f6e22e758246353fbd93f05d5c586799'
		);
	});
});

describe('backgrounds', () => {
	const background = {
		...mode,
		kind: 'background',
		game: undefined,
		tags: ['Moving'],
		needs: [],
		file: { id: 'ember', name: 'Ember', scene: { kind: 'layers', layers: [{ kind: 'colour' }] } }
	};

	it('takes a background for any game, or one game', () => {
		expect(readPublish(background)?.kind).toBe('background');
		expect(readPublish({ ...background, game: 'botc' })?.game).toBe('botc');
	});

	it('refuses a background whose scene the app does not draw', () => {
		expect(
			readPublish({
				...background,
				file: { id: 'x', name: 'X', scene: { kind: 'moving', id: 'shader' } }
			})
		).toBeUndefined();
	});
});

describe('collections of items', () => {
	const held = { id: 'abcdefghij', kind: 'script', name: 'First script' };
	const bundle = {
		...mode,
		kind: 'bundle',
		game: undefined,
		tags: [],
		needs: [held.id],
		file: { id: 'starter', name: 'Starter night', items: [held] }
	};
	it('needs just what it holds, and counts it', () => {
		expect(readPublish(bundle)?.needs).toEqual([held.id]);
		expect(itemFacets('bundle', bundle.file)).toEqual({ count: 1 });
		expect(readPublish({ ...bundle, needs: [] })).toBeUndefined();
	});
	it('publishes with something in it', () => {
		expect(
			readPublish({ ...bundle, needs: [], file: { ...bundle.file, items: [] } })
		).toBeUndefined();
	});
});
