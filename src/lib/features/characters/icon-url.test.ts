import { afterEach, describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { FALLBACK_ICON_URL, iconUrl } from './icon-url.ts';

const data = testGameData();
const get = (id: string) => data.byId.get(id)!;
/** A character in its picture's own colours: colouring one needs a browser. */
const plain = (id: string) => ({ ...get(id), imageColour: undefined });

describe('iconUrl', () => {
	it('gives a character with one picture that picture for either alignment', () => {
		const picture = plain('apothecary').image;
		expect(picture).toMatch(/^\/data\/icons\/emoji\/.+\.svg$/);
		expect(iconUrl(plain('apothecary'))).toBe(picture);
		expect(iconUrl(plain('apothecary'), 'good')).toBe(picture);
	});
	it('draws a homebrew character’s second image once its player flips alignment', () => {
		const homebrew = {
			...plain('apothecary'),
			id: 'sample-homebrew',
			image: ['https://example.test/regular.png', 'https://example.test/flipped.png']
		};
		expect(iconUrl(homebrew)).toBe('https://example.test/regular.png');
		expect(iconUrl(homebrew, 'good')).toBe('https://example.test/flipped.png');
	});
	it('gives a homebrew character without an image the generic icon', () => {
		const homebrew = {
			...plain('apothecary'),
			id: 'sample-homebrew',
			image: undefined
		};
		expect(iconUrl(homebrew)).toBe('/data/icons/generic/character.svg');
		expect(iconUrl(homebrew, 'good')).toBe('/data/icons/generic/character.svg');
	});
	it('falls back to the generic icon when an image won’t load, never a broken image', () => {
		expect(FALLBACK_ICON_URL).toBe('/data/icons/generic/character.svg');
	});
});

describe('iconUrl with an art pack chosen on this device (2026-12-17)', () => {
	const pack = {
		kind: 'art-pack' as const,
		format: 1 as const,
		id: 'inked',
		name: 'Inked',
		pictures: {
			outlaw: { evil: 'https://art.test/imp.png' },
			saloonowner: { default: 'https://art.test/m.png' }
		}
	};
	afterEach(() => {
		characterArt.choose('none');
		characterArt.packs = [];
	});

	it('shows the pack’s picture for the characters it has, and their own for the rest', () => {
		characterArt.packs = [pack];
		characterArt.choose('pack:inked');
		expect(iconUrl(get('outlaw'))).toBe('https://art.test/imp.png');
		expect(iconUrl(get('saloonowner'), 'evil')).toBe('https://art.test/m.png');
		expect(iconUrl(plain('railroadtycoon'))).toBe(get('railroadtycoon').image);
	});

	it('shows the characters’ own pictures again once the choice is App icons', () => {
		characterArt.packs = [pack];
		expect(iconUrl(plain('outlaw'))).toBe(get('outlaw').image);
	});
});
