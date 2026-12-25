/** Lists that only name their scripts, in the shapes the script sites have. */
import { describe, expect, it, vi } from 'vitest';
import { fetchConnector, openConnectorScript } from './connector-fetch.ts';
import { readConnectorFile, type ConnectorFile } from './connector-file.ts';
import { cleanScriptId, linkedScript, listedId, openAddress } from './connector-open.ts';
import { connectorScriptParams, readScriptAsk } from './script-ask.ts';

const file = (raw: Record<string, unknown>): ConnectorFile => {
	const read = readConnectorFile({ id: 'c', name: 'Lists', reads: 'scripts', ...raw });
	if (!read.ok) throw new Error(`${read.where} ${read.problem}`);
	return read.file;
};
const problem = (raw: Record<string, unknown>) => {
	const read = readConnectorFile({ id: 'c', name: 'Lists', reads: 'scripts', ...raw });
	return read.ok ? undefined : read.where;
};

/** A site whose list is pairs of paths, as Bloodstar Clocktica's is. */
const paths = file({
	url: 'https://stars.example/api/all.php',
	open: 'https://stars.example/p/{id}/script.json',
	fields: { id: '0', page: 'https://stars.example/p/{0}/almanac.html' }
});
/** A site whose list has slugs and characters, as the BOTC HomeBrew Wiki's does. */
const slugs = file({
	url: 'https://wiki.example/scripts.json?fields=browse',
	open: 'https://wiki.example/api/page-json?type=script&slug={id}',
	fields: { id: 'slug', characters: 'characters', page: 'https://wiki.example/s/{slug}' }
});
const site = (body: unknown) =>
	vi.fn<(url: string) => Promise<Response>>(async () =>
		typeof body === 'string' ? new Response(body) : Response.json(body)
	);
const list = async (of: ConnectorFile, body: unknown) => {
	const read = await fetchConnector(of, site(body) as unknown as typeof fetch, 'test');
	return read.ok ? read.found.scripts : read;
};

describe('a list that only names its scripts', () => {
	it('reads names from the paths when it has nothing else', async () => {
		expect(
			await list(paths, [
				['/p/ana/Storm_Front/script.json', '/p/ana/Storm_Front/almanac.html'],
				['https://stars.example/p/bo%20b/Rain/script.json', ''],
				['/p/ana/../script.json', ''],
				'nothing'
			])
		).toEqual([
			{
				id: 'ana/Storm_Front',
				name: 'Storm Front',
				author: 'ana',
				page: 'https://stars.example/p/ana/Storm_Front/almanac.html'
			},
			{
				id: 'bo b/Rain',
				name: 'Rain',
				author: 'bo b',
				page: 'https://stars.example/p/bo%20b/Rain/almanac.html'
			}
		]);
	});

	it('reads the names, characters and page a list gives', async () => {
		const row = {
			slug: 'harvest',
			name: 'Harvest',
			author: 'Ana',
			characters: ['off-imp', 'reaper']
		};
		expect(await list(slugs, [row, { name: 'No slug' }])).toEqual([
			{
				id: 'harvest',
				name: 'Harvest',
				author: 'Ana',
				characters: ['off-imp', 'reaper'],
				page: 'https://wiki.example/s/harvest'
			}
		]);
	});
});

describe('openConnectorScript', () => {
	const open = async (of: ConnectorFile, id: string, body: unknown) => {
		const fetcher = site(body);
		const read = await openConnectorScript(of, fetcher as unknown as typeof fetch, 'test', id);
		return { read, asked: fetcher.mock.calls.map(([url]) => url) };
	};

	it('loads a script from its own address', async () => {
		const { read, asked } = await open(paths, 'bo b/Rain', [
			{ id: '_meta', name: 'Rain' },
			'outlaw'
		]);
		expect(asked).toEqual(['https://stars.example/p/bo%20b/Rain/script.json']);
		expect(read).toMatchObject({ ok: true, found: { script: { name: 'Rain' } } });
	});

	it('reads one edited by hand', async () => {
		const { read } = await open(slugs, 'harvest', '["outlaw", "cardcounter",] // done');
		expect(read).toMatchObject({
			ok: true,
			found: { script: { json: ['outlaw', 'cardcounter'] } }
		});
	});

	it('refuses an answer that isn’t a script', async () => {
		expect((await open(slugs, 'harvest', { private: true })).read.ok).toBe(false);
	});
});

describe('script ids', () => {
	it.each(['', '..', 'a/../b', 'a//b', './a', 'a\\b', 'a\u0000', 'x'.repeat(201), null, {}])(
		'refuses %j',
		(id) => expect(cleanScriptId(id)).toBeUndefined()
	);

	it('never lets an id change the address around it', () => {
		const address = new URL(openAddress(slugs.open!, 'a&type=user#?x=1'));
		expect(address.searchParams.getAll('type')).toEqual(['script']);
		expect(address.searchParams.get('slug')).toBe('a&type=user#?x=1');
		expect(listedId('https://evil.example/p/a/b/script.json', paths.open!)).toBeUndefined();
	});

	it('reads back what the app asks', () => {
		expect(readScriptAsk(connectorScriptParams({ id: 'bo b/Rain' }))).toEqual({ id: 'bo b/Rain' });
		expect(readScriptAsk(new URLSearchParams('id=../x'))).toBeUndefined();
	});
});

describe('linkedScript', () => {
	it.each([
		[paths, 'https://stars.example/p/ana/Storm_Front/almanac.html#top', { id: 'ana/Storm_Front' }],
		[paths, 'www.stars.example/p/bo%20b/Rain/script.json', { id: 'bo b/Rain' }],
		[slugs, 'http://wiki.example/s/harvest', { id: 'harvest' }]
	])('opens a link to a script', (of, link, found) => {
		expect(linkedScript(of, link)).toEqual(found);
	});

	it.each(['https://wiki.example/c/imp', 'https://other.example/s/harvest', 'harvest moon', ''])(
		'has nothing for "%s"',
		(link) => expect(linkedScript(slugs, link)).toBeUndefined()
	);
});

it('reads the script, not its file, when its page’s address holds both', () => {
	const nested = file({
		url: 'https://names.example/list.json',
		open: 'https://names.example/s/{id}/script.json',
		fields: { id: 'id', page: 'https://names.example/s/{id}' }
	});
	expect(linkedScript(nested, 'https://names.example/s/rain/script.json')).toEqual({ id: 'rain' });
	expect(linkedScript(nested, 'https://names.example/s/rain')).toEqual({ id: 'rain' });
});

describe('connector files', () => {
	const url = 'https://files.example/';
	it('say what is missing', () => {
		const open = 'https://files.example/{id}';
		expect(problem({ url, open })).toBe('open');
		expect(problem({ url, open: 'https://other.example/{id}', fields: { id: 'id' } })).toBe('open');
	});
});
