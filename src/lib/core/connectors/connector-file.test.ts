import { describe, expect, it } from 'vitest';
import { BRAND } from '#lib/core/brand.ts';
import {
	connectorUrl,
	MAX_CONNECTOR_SCRIPTS,
	readConnectorFile,
	readConnectorPage
} from './connector-file.ts';

const file = {
	id: 'carousel-list',
	name: ' Carousel list ',
	reads: 'scripts',
	url: 'https://example.org/scripts.json#top'
};

describe('connectorUrl', () => {
	it('takes an https link to another site, without its fragment', () => {
		expect(connectorUrl('https://example.org/a.json?x=1#y')).toBe('https://example.org/a.json?x=1');
	});

	it('refuses http, other ports, sign-ins, numbers for a host and our own site', () => {
		expect(connectorUrl('http://example.org/a.json')).toBeUndefined();
		expect(connectorUrl('https://example.org:8443/a.json')).toBeUndefined();
		expect(connectorUrl('https://me:pw@example.org/a.json')).toBeUndefined();
		expect(connectorUrl('https://127.0.0.1/a.json')).toBeUndefined();
		expect(connectorUrl('https://[::1]/a.json')).toBeUndefined();
		expect(connectorUrl('https://localhost/a.json')).toBeUndefined();
		expect(connectorUrl('https://intranet/a.json')).toBeUndefined();
		expect(connectorUrl(`https://${BRAND.domain}/api/x`)).toBeUndefined();
		expect(connectorUrl(`https://beta.${BRAND.domain}/api/x`)).toBeUndefined();
		expect(connectorUrl('not a link')).toBeUndefined();
		expect(connectorUrl(`https://example.org/${'a'.repeat(600)}`)).toBeUndefined();
	});
});

describe('readConnectorFile', () => {
	it('reads a connector, cleaned up', () => {
		expect(readConnectorFile(file)).toEqual({
			ok: true,
			file: {
				id: 'carousel-list',
				name: 'Carousel list',
				reads: 'scripts',
				url: 'https://example.org/scripts.json'
			}
		});
	});

	it('says what is wrong', () => {
		expect(readConnectorFile([])).toMatchObject({ ok: false, where: '(file)' });
		expect(readConnectorFile({ ...file, id: '' })).toMatchObject({ ok: false, where: 'id' });
		expect(readConnectorFile({ ...file, name: '' })).toMatchObject({ ok: false, where: 'name' });
		expect(readConnectorFile({ ...file, reads: 'code' })).toMatchObject({
			ok: false,
			where: 'reads'
		});
		expect(readConnectorFile({ ...file, url: 'javascript:alert(1)' })).toMatchObject({
			ok: false,
			where: 'url'
		});
	});
});

/** The scripts one answer holds. */
const readConnectorScripts = (raw: unknown) => readConnectorPage(raw).scripts;

describe('readConnectorPage', () => {
	const script = [{ id: '_meta', name: 'Harvest', author: 'Ana' }, 'barkeep', 'outlaw'];

	it('reads a list of scripts, or of entries naming them', () => {
		expect(readConnectorScripts([script])).toEqual([
			{ name: 'Harvest', author: 'Ana', json: script }
		]);
		expect(
			readConnectorScripts({
				scripts: [
					{ name: 'Moonrise', author: 'Bo', page: 'https://example.org/moonrise', json: ['outlaw'] }
				]
			})
		).toEqual([
			{ name: 'Moonrise', author: 'Bo', json: ['outlaw'], page: 'https://example.org/moonrise' }
		]);
	});

	it('passes over anything that is not a script, and drops a page that is not https', () => {
		expect(
			readConnectorScripts([
				1,
				'outlaw',
				{},
				[],
				{ script: 'outlaw' },
				{ content: script, page: 'http://x.org' }
			])
		).toEqual([{ name: 'Harvest', author: 'Ana', json: script }]);
		expect(readConnectorScripts({ scripts: 'none' })).toEqual([]);
		expect(readConnectorScripts('text')).toEqual([]);
	});

	it(`keeps at most ${MAX_CONNECTOR_SCRIPTS} scripts`, () => {
		const many = Array.from({ length: MAX_CONNECTOR_SCRIPTS + 5 }, () => script);
		expect(readConnectorScripts(many)).toHaveLength(MAX_CONNECTOR_SCRIPTS);
	});

	it('reads a site that names its fields its own way, and whether it has more', () => {
		const fields = {
			list: 'results',
			count: 'count',
			next: 'next',
			script: 'content',
			version: 'version',
			likes: 'score',
			number: 'script_id',
			type: 'script_type',
			page: 'https://example.org/script/{script_id}/{version}'
		};
		const entry = {
			script_id: 12,
			name: 'Harvest Moon',
			version: '1.0 b',
			script_type: 'Teensyville',
			author: 'Bo',
			content: script,
			score: 9
		};
		expect(
			readConnectorPage({ count: 80, next: 'https://example.org/2', results: [entry] }, fields)
		).toEqual({
			scripts: [
				{
					name: 'Harvest Moon',
					author: 'Bo',
					json: script,
					page: 'https://example.org/script/12/1.0%20b',
					version: '1.0 b',
					likes: 9,
					number: 12,
					type: 'Teensyville'
				}
			],
			count: 80,
			hasMore: true
		});
		expect(readConnectorPage({ next: null, results: [entry] }, fields).hasMore).toBe(false);
		// Nothing it doesn't hold is made up, a page with a gap in its link included.
		expect(readConnectorPage({ results: [{ content: script }] }, fields).scripts).toEqual([
			{ name: 'Harvest', author: 'Ana', json: script }
		]);
	});

	it('asks on until a page is empty when the site never says whether it has more', () => {
		expect(readConnectorPage([script]).hasMore).toBe(true);
		expect(readConnectorPage([]).hasMore).toBe(false);
	});
});
