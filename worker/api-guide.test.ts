import { describe, expect, it } from 'vitest';
import { API_CALLS, apiCall } from '../src/lib/core/api-guide/index.ts';
import type { ApiCall } from '../src/lib/core/api-guide/index.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type { CreateKeyResponse, KeyScope } from '../src/lib/core/protocol/account/account-keys.ts';
import type { WorkshopPage } from '../src/lib/core/workshop/workshop.ts';
import { Device, signedIn } from './testing/client.ts';
import { published } from './testing/publish.ts';

/**
 * The API page's own examples, sent to the server's versioned addresses with only the permission
 * each one names.
 */

const calls = API_CALLS.flatMap((group) => group.calls);
const EXAMPLE_ITEM = (apiCall('publish')?.example.answer as { id: string }).id;
const EXAMPLE_HASH = /[0-9a-f]{64}(?=$)/;

/** A picture of one pixel. */
const PNG = Uint8Array.from(
	atob(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
	),
	(c) => c.charCodeAt(0)
);
const PNG_URL = `data:image/png;base64,${btoa(String.fromCharCode(...PNG))}`;

async function keyFor(owner: Device, scopes: KeyScope[]): Promise<string> {
	const answer = await owner.post('/api/account/keys', { name: 'Example', scopes });
	expect(answer.status).toBe(200);
	return ((await answer.json()) as CreateKeyResponse).key;
}

const scopesOf = (needs: ApiCall['needs']): KeyScope[] =>
	needs === 'none' || needs === 'key' ? ['workshop.favourites:read'] : [needs];
const bearer = (key: string) => ({ Authorization: `Bearer ${key}` });

/** Sends a call's example, about `item` and the pixel where the example names others. */
async function send({ method, example, needs }: ApiCall, item: string, key: string) {
	const about = <T>(value: T): T =>
		JSON.parse(JSON.stringify(value).replaceAll(EXAMPLE_ITEM, item)) as T;
	const path = about(example.path).replace(EXAMPLE_HASH, await sha256Hex(PNG));
	return new Device().fetch(path, {
		method,
		...(example.body === undefined ? {} : { body: about(example.body) }),
		...(example.upload ? { raw: PNG } : {}),
		headers: needs === 'none' ? {} : bearer(key)
	});
}

/** The names of an answer's fields. */
const shape = (value: unknown): string[] =>
	typeof value === 'object' && value !== null ? Object.keys(value).sort() : [];

/** Publishes an example of the page's; it names no game, as the test helper's own does. */
const publishExample = (owner: Device, id: string, extra: Record<string, unknown> = {}) =>
	published(owner, { game: undefined, ...(apiCall(id)?.example.body ?? {}), ...extra });

describe('the API page', () => {
	it.each(calls.map((call) => [call.id, call] as const))(
		'%s answers as its example says, with only the permission it names',
		async (id, call) => {
			const owner = await signedIn(`guide-${id}@example.com`, `Guide-${id}`.slice(0, 20));
			const pictures = id === 'item-picture' ? { pictures: { logo: PNG_URL, pictures: [] } } : {};
			const made = await publishExample(owner, 'publish', pictures);
			if (id === 'release' || id === 'your-items') {
				await publishExample(owner, 'publish-version', { id: made.id });
			}
			if (id === 'read-file') {
				const upload = await send(
					apiCall('upload-file')!,
					made.id,
					await keyFor(owner, ['library.pictures:write'])
				);
				expect(upload.status).toBe(200);
			}
			const answer = await send(call, made.id, await keyFor(owner, scopesOf(call.needs)));
			expect(answer.status).toBe(200);
			if (call.example.answer === undefined) {
				expect(new Uint8Array(await answer.arrayBuffer())).toEqual(PNG);
				return;
			}
			const body = (await answer.json()) as Record<string, unknown>;
			const example = call.example.answer as Record<string, unknown>;
			expect(shape(body)).toEqual(shape(example));
			if ('ok' in example) expect(body.ok).toBe(true);
			if ('version' in example) expect(body.version).toBe(example.version);
			if (id === 'your-items') {
				const [item] = body.published as unknown[];
				expect(shape(item)).toEqual(shape((example.published as unknown[])[0]));
				expect(body.betas).toEqual({ [made.id]: Object.values(example.betas as object)[0] });
			}
			if (id === 'item') {
				const [version] = body.versions as unknown[];
				expect(shape(version)).toEqual(shape((example.versions as unknown[])[0]));
			}
			if (id === 'key') expect(shape(body.key)).toEqual(shape(example.key));
		}
	);

	it.each(calls.filter(({ needs }) => needs.includes(':')).map((call) => [call.id, call] as const))(
		'%s is refused without that permission',
		async (id, call) => {
			const owner = await signedIn(`none-${id}@example.com`, `None-${id}`.slice(0, 20));
			const answer = await send(call, 'aaaaaaaaaa', await keyFor(owner, scopesOf('key')));
			expect([401, 403]).toContain(answer.status);
			expect(shape(await answer.json())).toEqual(['error']);
		}
	);
});

describe('a key reading its own Workshop items', () => {
	it('opens one kept private, and its betas, only with the permissions for each', async () => {
		const owner = await signedIn('own@example.com', 'OwnItems');
		const { id } = await publishExample(owner, 'publish', { access: 'people' });
		await publishExample(owner, 'publish-version', { id, access: 'people' });
		const read = async (scopes: KeyScope[] | undefined, path = '') => {
			const headers = scopes && bearer(await keyFor(owner, scopes));
			return new Device().get(`/api/v1/workshop/items/${id}${path}`, headers);
		};
		expect((await read(undefined)).status).toBe(404);
		expect((await read(['workshop.items:read'])).status).toBe(404);
		expect((await read(['workshop.versions:read'])).status).toBe(404);

		const page = (await (await read(['workshop.pages:read'])).json()) as WorkshopPage;
		expect(page.item.id).toBe(id);
		expect(page.versions).toHaveLength(1);
		const both = await read(['workshop.pages:read', 'workshop.versions:read']);
		expect(((await both.json()) as WorkshopPage).versions).toHaveLength(2);

		expect((await read(['workshop.pages:read'], '/file')).status).toBe(404);
		expect((await read(['workshop.versions:read'], '/file')).status).toBe(200);
		expect((await read(['workshop.versions:read'], '/versions/1001000/file')).status).toBe(200);
	});

	it('never opens another account’s, nor one it is not limited to', async () => {
		const owner = await signedIn('theirs@example.com', 'TheirItems');
		const kept = await publishExample(owner, 'publish', { access: 'people' });
		const other = await publishExample(owner, 'publish', { access: 'people' });
		const stranger = await signedIn('stranger@example.com', 'Stranger');
		const path = `/api/v1/workshop/items/${kept.id}`;
		const scopes: KeyScope[] = ['workshop:read'];
		const key = await keyFor(stranger, scopes);
		expect((await new Device().get(path, bearer(key))).status).toBe(404);
		// The owner's session cookie beside a stranger's key adds nothing.
		expect((await owner.get(path, bearer(key))).status).toBe(404);
		const answer = await owner.post('/api/account/keys', {
			name: 'One',
			scopes,
			items: [other.id]
		});
		const { key: one } = (await answer.json()) as CreateKeyResponse;
		expect((await new Device().get(path, bearer(one))).status).toBe(404);
		expect((await new Device().get(`${path}/file`, bearer(one))).status).toBe(404);
	});

	it('names nobody who was only invited or added', async () => {
		const owner = await signedIn('people@example.com', 'PeopleOwner');
		await signedIn('viewer@example.com', 'ViewerOnly');
		const { id } = await publishExample(owner, 'publish');
		const added = await owner.post(`/api/workshop/items/${id}/people`, {
			action: 'invite',
			name: 'ViewerOnly',
			role: 'viewer'
		});
		expect(added.status).toBe(200);
		const seen = (await (await owner.get(`/api/workshop/items/${id}`)).json()) as WorkshopPage;
		expect(seen.people).toHaveLength(1);
		const key = await keyFor(owner, ['workshop.pages:read']);
		const answer = await new Device().get(`/api/v1/workshop/items/${id}`, bearer(key));
		expect(((await answer.json()) as WorkshopPage).people).toEqual([]);
	});
});

describe('the API’s versioned addresses', () => {
	it('serve what the page lists and nothing else', async () => {
		const owner = await signedIn('versioned@example.com');
		for (const path of [
			'/api/v1/account/keys',
			'/api/v1/auth/session',
			'/api/v1',
			'/api/v2/open-games'
		])
			expect(`${path} ${(await owner.get(path)).status}`).toBe(`${path} 404`);
		expect((await owner.post('/api/v1/open-games')).status).toBe(405);
	});

	it('take 60 calls a minute from one address', async () => {
		const device = new Device();
		const statuses: number[] = [];
		for (let i = 0; i < 61; i++) statuses.push((await device.get('/api/v1/account/key')).status);
		expect(statuses.slice(0, 60).every((status) => status !== 429)).toBe(true);
		expect(statuses.at(-1)).toBe(429);
	});
});
