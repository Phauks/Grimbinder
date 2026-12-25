import { describe, expect, it, vi } from 'vitest';
import { fetchConnectorScript } from './connector-fetch.ts';
import type { ConnectorFields } from './connector-search.ts';
import {
	readConnectorVersionsPart,
	readVersionIds,
	scriptOfPage,
	type ConnectorVersions
} from './connector-versions.ts';
import { connectorScriptParams, readScriptAsk } from './script-ask.ts';

const link = 'https://www.example.org/api/scripts/?latest=true';
const fields: ConnectorFields = {
	script: 'content',
	number: 'script_id',
	version: 'version',
	page: 'https://www.example.org/script/{script_id}/{version}'
};
const versions: ConnectorVersions = {
	url: 'https://www.example.org/api/script_ids/{number}/',
	list: 'versions',
	script: 'https://www.example.org/api/scripts/{id}/'
};

describe('readConnectorVersionsPart', () => {
	const read = (change: Record<string, unknown>, on = fields) =>
		readConnectorVersionsPart({ ...versions, ...change }, link, on);

	it('reads both addresses and the list', () => {
		expect(read({})).toEqual({ ok: true, value: versions });
	});

	it('needs the script’s number and version named', () => {
		expect(read({}, { version: 'version' })).toMatchObject({ ok: false, where: 'versions' });
	});

	it.each([
		['another site', 'https://evil.example/{number}'],
		['a number in the site’s name', 'https://www.example.org{number}/x'],
		['no number', 'https://www.example.org/x'],
		['two numbers', 'https://www.example.org/{number}/{number}'],
		['another field', 'https://www.example.org/{number}/{name}'],
		['plain http', 'http://www.example.org/{number}'],
		['a password', 'https://a:b@www.example.org/{number}'],
		['its own port', 'https://www.example.org:8443/{number}']
	])('refuses an address with %s', (_, url) => {
		expect(read({ url })).toMatchObject({ ok: false, where: 'versions.url' });
	});
});

describe('readVersionIds', () => {
	it('reads links and numbers, newest first, and passes over the rest', () => {
		const listed = {
			versions: {
				'1.9.0': 'https://www.example.org/api/scripts/12/',
				'1.10.0': 40,
				'no number': 7,
				'1.0.0': 'none'
			}
		};
		expect(readVersionIds(listed, versions)).toEqual([
			{ version: '1.10.0', id: 40 },
			{ version: '1.9.0', id: 12 }
		]);
		expect(readVersionIds({ versions: [1, 2] }, versions)).toEqual([]);
		expect(readVersionIds(null, versions)).toEqual([]);
	});
});

describe('scriptOfPage', () => {
	it.each([
		['https://www.example.org/script/123/1.2.0', { number: 123, version: '1.2.0' }],
		['https://example.org/script/123/1.2.0/?from=list#top', { number: 123, version: '1.2.0' }],
		['example.org/script/123', { number: 123 }],
		['https://www.example.org/script/123/', { number: 123 }]
	])('reads %s', (address, found) => {
		expect(scriptOfPage(fields, address)).toEqual(found);
	});

	it.each([
		'https://other.example/script/123',
		'https://example.org.evil.example/script/123',
		'https://example.org/script/abc',
		'https://example.org/scripts/123',
		'harvest moon',
		''
	])('has nothing for "%s"', (address) => {
		expect(scriptOfPage(fields, address)).toBeUndefined();
	});

	it('has nothing when the site’s pages aren’t made of the number', () => {
		const link = 'https://example.org/script/123';
		expect(scriptOfPage({ ...fields, page: 'url' }, link)).toBeUndefined();
		expect(
			scriptOfPage({ ...fields, page: 'https://example.org/{name}/{script_id}' }, link)
		).toBeUndefined();
	});
});

describe('script asks', () => {
	it('reads back what the app asks', () => {
		expect(readScriptAsk(connectorScriptParams({ number: 12 }))).toEqual({ number: 12 });
		expect(readScriptAsk(connectorScriptParams({ number: 12, version: '1.0.0' }))).toEqual({
			number: 12,
			version: '1.0.0'
		});
	});

	it.each(['script=../1', 'script=', 'script=1&version=', 'script=1&version=a%2Fb'])(
		'refuses %s',
		(text) => expect(readScriptAsk(new URLSearchParams(text))).toBeUndefined()
	);
});

describe('fetchConnectorScript', () => {
	const file = { url: link, fields, versions };
	const answers: Record<string, unknown> = {
		'https://www.example.org/api/script_ids/5/': {
			versions: { '1.0.0': 'https://evil.example/8/', '2.0.0': 9 }
		},
		'https://www.example.org/api/scripts/8/': {
			content: ['outlaw'],
			version: '1.0.0',
			script_id: 5
		},
		'https://www.example.org/api/scripts/9/': {
			content: ['outlaw', 'cardcounter'],
			version: '2.0.0'
		}
	};
	const site = vi.fn(async (url: string) =>
		url in answers ? Response.json(answers[url]) : new Response('', { status: 404 })
	);
	const ask = (number: number, want?: string) =>
		fetchConnectorScript(file, site as unknown as typeof fetch, 'test', number, want);

	it('gives the versions alone, or with one of them', async () => {
		expect(await ask(5)).toEqual({ ok: true, found: { versions: ['2.0.0', '1.0.0'] } });
		expect(await ask(5, 'latest')).toMatchObject({
			ok: true,
			found: { script: { json: ['outlaw', 'cardcounter'] } }
		});
	});

	it('never follows a link in the answer, only the number at its end', async () => {
		site.mockClear();
		expect(await ask(5, '1.0.0')).toMatchObject({
			ok: true,
			found: { script: { version: '1.0.0', number: 5 } }
		});
		expect(site.mock.calls.map(([url]) => new URL(url).hostname)).toEqual([
			'www.example.org',
			'www.example.org'
		]);
	});

	it('says so when the site has no such version or script', async () => {
		expect(await ask(5, '3.0.0')).toMatchObject({ ok: false });
		expect(await ask(6)).toMatchObject({ ok: false });
	});
});
