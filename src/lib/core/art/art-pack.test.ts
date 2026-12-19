import { describe, expect, it } from 'vitest';
import {
	artFor,
	artPackFile,
	artPackId,
	isPicture,
	MAX_ART_PACK_CHARS,
	packFromPictures,
	pictureFor,
	readArtPack,
	type ArtPack
} from './art-pack.ts';

// A real 3 by 2 PNG: a pack's pictures are read for their size.
const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC';
const file = (extra: Record<string, unknown> = {}) => ({
	kind: 'art-pack',
	format: 1,
	id: 'inked',
	name: 'Inked',
	pictures: { imp: 'https://example.test/imp.png' },
	...extra
});

describe('readArtPack', () => {
	it('reads a pack, turning a lone picture into one for every alignment', () => {
		const read = readArtPack(file({ author: ' Ana ', pictures: { imp: PNG } }));
		expect(read).toEqual({
			ok: true,
			pack: {
				kind: 'art-pack',
				format: 1,
				id: 'inked',
				name: 'Inked',
				author: 'Ana',
				pictures: { imp: { default: PNG } }
			}
		});
	});

	it('keeps good and evil pictures apart', () => {
		const read = readArtPack(file({ pictures: { imp: { good: PNG, evil: PNG } } }));
		expect(read.ok && read.pack.pictures.imp).toEqual({ good: PNG, evil: PNG });
	});

	it('refuses other files, other formats and broken packs, saying why', () => {
		expect(readArtPack({ kind: 'special-rule' })).toEqual({ ok: false, problem: 'not-a-pack' });
		expect(readArtPack(file({ format: 2 }))).toMatchObject({ problem: 'other-format' });
		expect(readArtPack(file({ id: 'Has Spaces' }))).toMatchObject({ problem: 'no-id' });
		expect(readArtPack(file({ name: '  ' }))).toMatchObject({ problem: 'no-name' });
		expect(readArtPack(file({ name: 'x'.repeat(61) }))).toMatchObject({ problem: 'too-long' });
		expect(readArtPack(file({ pictures: {} }))).toMatchObject({ problem: 'no-pictures' });
		expect(readArtPack(file(), MAX_ART_PACK_CHARS + 1)).toMatchObject({ problem: 'too-large' });
	});

	it('names the character whose picture is no picture', () => {
		const bad = [
			'http://example.test/imp.png',
			'javascript:alert(1)',
			'data:text/html;base64,PHA+',
			'/data/icons/tb/imp.svg',
			{ good: PNG, sideways: PNG },
			{}
		];
		for (const imp of bad)
			expect(readArtPack(file({ pictures: { imp } }))).toEqual({
				ok: false,
				problem: 'bad-picture',
				where: 'imp'
			});
	});
});

describe('isPicture', () => {
	it('takes https links and data pictures only', () => {
		expect(isPicture('https://example.test/a.webp')).toBe(true);
		expect(isPicture(PNG)).toBe(true);
		// SVG, and a picture too big or not what it says it is, are not (security review W3).
		expect(isPicture('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
		expect(isPicture('data:image/png;base64,iVBORw0KGgo=')).toBe(false);
		expect(isPicture('https://exa mple.test/a.png')).toBe(false);
		expect(isPicture('data:image/png;base64,not base64!')).toBe(false);
	});
});

describe('artFor', () => {
	const pack: ArtPack = {
		kind: 'art-pack',
		format: 1,
		id: 'p',
		name: 'P',
		pictures: {
			imp: { evil: 'e' },
			mayor: { default: 'd', evil: 'de' },
			saint: { good: 'g' }
		}
	};

	it('shows the alignment’s own picture, else the one for every alignment', () => {
		expect(artFor(pack, 'mayor', 'evil')).toBe('de');
		expect(artFor(pack, 'mayor', 'good')).toBe('d');
		expect(artFor(pack, 'mayor', undefined)).toBe('d');
	});

	it('keeps the pack’s look when a character changes team', () => {
		expect(artFor(pack, 'imp', 'good')).toBe('e');
		expect(artFor(pack, 'saint', 'evil')).toBe('g');
	});

	it('leaves characters the pack doesn’t name to their usual icon', () => {
		expect(artFor(pack, 'baron', 'evil')).toBeUndefined();
		expect(artFor(pack, 'constructor', 'good')).toBeUndefined();
	});
});

describe('pictureFor (making a pack from picture files)', () => {
	const ids = ['imp', 'fortuneteller', 'lil_monsta', 'pixie'];

	it('matches a file to a character whatever its case, spaces or separators', () => {
		expect(pictureFor('Imp.PNG', ids)).toEqual({ id: 'imp', slot: 'default' });
		expect(pictureFor('Fortune Teller.webp', ids)).toEqual({
			id: 'fortuneteller',
			slot: 'default'
		});
		expect(pictureFor('lil-monsta.png', ids)).toEqual({ id: 'lil_monsta', slot: 'default' });
	});

	it('reads a good or evil ending', () => {
		expect(pictureFor('imp_e.png', ids)).toEqual({ id: 'imp', slot: 'evil' });
		expect(pictureFor('imp-good.png', ids)).toEqual({ id: 'imp', slot: 'good' });
		expect(pictureFor('Fortune Teller evil.jpg', ids)).toEqual({
			id: 'fortuneteller',
			slot: 'evil'
		});
	});

	it('keeps a character whose own name ends like an alignment', () => {
		expect(pictureFor('pixie.png', ids)).toEqual({ id: 'pixie', slot: 'default' });
	});

	it('matches nothing for other names', () => {
		expect(pictureFor('holiday.jpg', ids)).toBeUndefined();
		expect(pictureFor('holiday_e.jpg', ids)).toBeUndefined();
	});
});

describe('making and saving a pack', () => {
	it('gathers pictures by character and writes lone ones plainly', () => {
		const pack = packFromPictures('mine', 'Mine', [
			{ id: 'imp', slot: 'good', picture: PNG },
			{ id: 'imp', slot: 'evil', picture: PNG },
			{ id: 'pixie', slot: 'default', picture: PNG }
		]);
		expect(pack.pictures).toEqual({ imp: { good: PNG, evil: PNG }, pixie: { default: PNG } });
		const saved = artPackFile(pack);
		expect(saved.pictures).toEqual({ imp: { good: PNG, evil: PNG }, pixie: PNG });
		expect(readArtPack(saved)).toEqual({ ok: true, pack });
	});

	it('makes an id from the name', () => {
		expect(artPackId('Inked Ones!', 'a1b2')).toBe('inked-ones-a1b2');
		expect(artPackId('', 'Q9')).toBe('q9');
	});
});
