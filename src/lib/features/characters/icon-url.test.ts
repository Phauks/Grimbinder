import { afterEach, describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { fallbackIconUrl, iconUrl } from './icon-url.ts';

const data = committedGameData();
const get = (id: string) => data.byId.get(id)!;

describe('iconUrl (a reminder or token icon shows its player’s alignment)', () => {
	it('draws an evil Minion’s icon red', () => {
		expect(iconUrl(get('poisoner'))).toMatch(/poisoner_e\.svg$/);
	});
	it('draws a good character’s icon blue, and red once that player is evil', () => {
		expect(iconUrl(get('washerwoman'))).toMatch(/washerwoman_g\.svg$/);
		expect(iconUrl(get('washerwoman'), 'evil')).toMatch(/washerwoman_e\.svg$/);
	});
	it('draws a Minion whose player turned good blue', () => {
		expect(iconUrl(get('poisoner'), 'good')).toMatch(/poisoner_g\.svg$/);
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
	it('gives a homebrew character without an image TPI’s generic icon for its type', () => {
		const homebrew = {
			...get('poisoner'),
			id: 'sample-homebrew',
			edition: undefined,
			image: undefined
		};
		expect(iconUrl(homebrew)).toBe('/data/icons/generic/minion_e.svg');
		expect(iconUrl(homebrew, 'good')).toBe('/data/icons/generic/minion_g.svg');
	});
	it('falls back to TPI’s generic icon when a homebrew image won’t load', () => {
		const homebrew = {
			...get('washerwoman'),
			id: 'sample-homebrew',
			edition: undefined,
			image: 'https://example.invalid/missing.png'
		};
		expect(fallbackIconUrl(homebrew)).toBe('/data/icons/generic/townsfolk_g.svg');
		expect(fallbackIconUrl(homebrew, 'evil')).toBe('/data/icons/generic/townsfolk_e.svg');
	});
	it('falls back to the generic icon for an official character too, never a broken image', () => {
		expect(fallbackIconUrl(get('washerwoman'))).toBe('/data/icons/generic/townsfolk_g.svg');
		expect(fallbackIconUrl(get('imp'))).toBe('/data/icons/generic/demon_e.svg');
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
		expect(iconUrl(get('baron'))).toMatch(/baron_e\.svg$/);
	});

	it('falls back to the app’s own icon when the pack’s picture won’t load', () => {
		characterArt.packs = [pack];
		characterArt.choose('pack:inked');
		expect(fallbackIconUrl(get('imp'))).toMatch(/imp_e\.svg$/);
		expect(fallbackIconUrl(get('baron'))).toBe('/data/icons/generic/minion_e.svg');
	});

	it('shows the app’s icons again once the choice is App icons', () => {
		characterArt.packs = [pack];
		expect(iconUrl(get('imp'))).toMatch(/imp_e\.svg$/);
	});
});
