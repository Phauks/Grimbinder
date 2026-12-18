import { afterEach, describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { FALLBACK_ICON_URL, iconUrl } from './icon-url.ts';

const data = committedGameData();
const get = (id: string) => data.byId.get(id)!;

describe('iconUrl', () => {
	it('gives an official character one icon for either alignment', () => {
		expect(iconUrl(get('poisoner'))).toBe('/data/icons/tb/poisoner.svg');
		expect(iconUrl(get('poisoner'), 'good')).toBe('/data/icons/tb/poisoner.svg');
		expect(iconUrl(get('washerwoman'), 'evil')).toBe('/data/icons/tb/washerwoman.svg');
	});
	it('draws a homebrew character’s second image once its player flips alignment', () => {
		const homebrew = {
			...get('poisoner'),
			id: 'sample-homebrew',
			edition: undefined,
			image: ['https://example.test/regular.png', 'https://example.test/flipped.png']
		};
		expect(iconUrl(homebrew)).toBe('https://example.test/regular.png');
		expect(iconUrl(homebrew, 'good')).toBe('https://example.test/flipped.png');
	});
	it('gives a homebrew character without an image the generic icon', () => {
		const homebrew = {
			...get('poisoner'),
			id: 'sample-homebrew',
			edition: undefined,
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
			imp: { evil: 'https://art.test/imp.png' },
			mayor: { default: 'https://art.test/m.png' }
		}
	};
	afterEach(() => {
		characterArt.choose('none');
		characterArt.packs = [];
	});

	it('shows the pack’s picture for the characters it has, and the app’s icon for the rest', () => {
		characterArt.packs = [pack];
		characterArt.choose('pack:inked');
		expect(iconUrl(get('imp'))).toBe('https://art.test/imp.png');
		expect(iconUrl(get('mayor'), 'evil')).toBe('https://art.test/m.png');
		expect(iconUrl(get('baron'))).toBe('/data/icons/tb/baron.svg');
	});

	it('shows the app’s icons again once the choice is App icons', () => {
		characterArt.packs = [pack];
		expect(iconUrl(get('imp'))).toBe('/data/icons/tb/imp.svg');
	});
});
