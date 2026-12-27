import { describe, expect, it } from 'vitest';
import { outsideSites } from '#lib/core/testing/site-source.ts';
import { gameOfConverter, scriptOnSites, siteOfConnector } from './workshop-outside.ts';

const converter = {
	kind: 'converter',
	format: 1,
	id: 'old-to-new',
	name: 'Old and New',
	from: 'Old Game',
	fromId: 'old-game',
	to: { id: 'new-game', name: 'New Game' },
	pairs: { cook: 'baker' }
};

const site = {
	id: 'connector-names',
	name: 'Named Scripts',
	reads: 'scripts',
	url: 'https://names.example.org/list.json',
	fields: { id: 'slug', page: 'https://names.example.org/s/{slug}' },
	open: 'https://names.example.org/s/{id}/script.json'
};

describe('the game a converter reads scripts of', () => {
	it('is named by the converter, when it is filed under that game', () => {
		expect(gameOfConverter(converter, 'old-game')).toEqual({ id: 'old-game', name: 'Old Game' });
		expect(gameOfConverter(converter, 'another-game')).toBeUndefined();
		expect(gameOfConverter({ ...converter, fromId: undefined }, null)).toBeUndefined();
		expect(gameOfConverter({ kind: 'converter' }, 'old-game')).toBeUndefined();
	});
});

describe('how a connector’s site reads links', () => {
	it('is what its file says, without how it is searched', () => {
		expect(siteOfConnector('namesonly12', { ...site, formerly: 'old.example.org' })).toEqual({
			item: 'namesonly12',
			name: 'Named Scripts',
			fields: site.fields,
			open: site.open,
			formerly: 'old.example.org'
		});
	});

	it('is nothing for a list that is read whole, or whose pages are on another site', () => {
		expect(siteOfConnector('a', { ...site, open: undefined })).toBeUndefined();
		const page = 'https://elsewhere.example.org/s/{slug}';
		expect(siteOfConnector('a', { ...site, fields: { id: 'slug', page } })).toBeUndefined();
	});
});

describe('the script a link names', () => {
	it.each([
		[
			'https://www.botcscripts.com/script/42/1.0.0',
			{ item: 'gw8w3q5n24', number: 42, version: '1.0.0' }
		],
		['https://botcscripts.com/script/42', { item: 'gw8w3q5n24', number: 42 }],
		['https://botchomebrew.wiki/s/phantasmal', { item: 'pe4q4jzg89', id: 'phantasmal' }],
		[
			'https://bloodstar.clocktica.com/p/Alex/Fall/almanac.html',
			{ item: '2dmkqttemi', id: 'Alex/Fall' }
		],
		// Another file beside the one the connector reads is still that script.
		[
			'https://bloodstar.clocktica.com/p/Alex/Fall/script.json',
			{ item: '2dmkqttemi', id: 'Alex/Fall' }
		],
		// A site's former address.
		['www.bloodstar.xyz/p/Alex/Fall/script.json', { item: '2dmkqttemi', id: 'Alex/Fall' }],
		['https://notbloodstar.xyz/p/Alex/Fall/script.json', undefined],
		['https://example.com/script/42', undefined]
	])('%s', (link, found) => {
		expect(scriptOnSites(outsideSites, link)).toEqual(found);
	});

	it('is never taken over by a site that says it was another', () => {
		const taker = { ...outsideSites[2], item: 'taker', formerly: 'botcscripts.com' };
		expect(scriptOnSites([taker, ...outsideSites], 'https://botcscripts.com/script/42')).toEqual({
			item: 'gw8w3q5n24',
			number: 42
		});
	});
});
