import { describe, expect, it } from 'vitest';
import { API_CALLS, apiCall } from '../src/lib/core/api-guide/index.ts';
import type { ApiCall } from '../src/lib/core/api-guide/index.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type { CreateKeyResponse, KeyScope } from '../src/lib/core/protocol/account/account-keys.ts';
import type { KeyedGamePage, KeyedGames } from '../src/lib/core/schedule/schedule-api.ts';
import type { ScheduleChange } from '../src/lib/core/schedule/schedule.ts';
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

/** What an example names, by what stands for it here: an item, a scheduled game, a group, a start. */
type Named = Record<string, string>;

/** Sends a call's example, about these and the pixel where the example names others. */
async function send({ method, example, needs }: ApiCall, named: Named, key: string) {
	const about = <T>(value: T): T =>
		JSON.parse(
			Object.entries(named).reduce(
				(text, [each, here]) => text.replaceAll(each, here),
				JSON.stringify(value)
			)
		) as T;
	const path = about(example.path).replace(EXAMPLE_HASH, await sha256Hex(PNG));
	return new Device().fetch(path, {
		method,
		...(example.body === undefined ? {} : { body: about(example.body) }),
		...(example.upload ? { raw: PNG } : {}),
		headers: needs === 'none' ? {} : bearer(key)
	});
}

const example = <T>(id: string): T => apiCall(id)?.example as T;
const SCHEDULED = example<{ body: { draft: { at: number; visibility: string[] } } }>(
	'schedule-game'
).body.draft;
const EXAMPLE_GAME = example<{ answer: { id: string } }>('schedule-game').answer.id;
const HOUR = 60 * 60 * 1000;

/** A group of `owner`'s and a game posted in it, for the examples about them; for their names here. */
async function scheduled(owner: Device, change: object = {}): Promise<Named> {
	const made = await owner.post('/api/friends/groups/create', { name: 'Café regulars' });
	const { code } = (await made.json()) as { code: string };
	const at = Date.now() + 48 * HOUR;
	const draft = { ...SCHEDULED, at, visibility: [code], ...change };
	const posted = (await (await owner.post('/api/scheduled', { draft })).json()) as ScheduleChange;
	if (!posted.ok) throw new Error(posted.reason);
	return {
		[EXAMPLE_GAME]: posted.id,
		[SCHEDULED.visibility[0]]: code,
		[String(SCHEDULED.at)]: String(at)
	};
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
			const shownTo = id === 'scheduled-public' ? { visibility: ['public'] } : {};
			if (shownTo.visibility) await owner.put('/api/account/adult', { adult: true });
			const games = await scheduled(owner, shownTo);
			const pictures = id === 'item-picture' ? { pictures: { logo: PNG_URL, pictures: [] } } : {};
			const made = await publishExample(owner, 'publish', pictures);
			if (id === 'release' || id === 'your-items') {
				await publishExample(owner, 'publish-version', { id: made.id });
			}
			const named = { [EXAMPLE_ITEM]: made.id, ...games };
			if (id === 'games-played') await playedIn(owner);
			if (id === 'item-numbers') await owner.post(`/api/workshop/items/${made.id}/download`);
			if (id === 'read-file') {
				const upload = await send(
					apiCall('upload-file')!,
					named,
					await keyFor(owner, ['library.pictures:write'])
				);
				expect(upload.status).toBe(200);
			}
			const answer = await send(call, named, await keyFor(owner, scopesOf(call.needs)));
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
			for (const list of ['games', 'groups', 'items']) {
				if (!Array.isArray(example[list]) || id === 'all-items') continue;
				const [first] = body[list] as unknown[];
				expect(shape(first)).toEqual(shape((example[list] as unknown[])[0]));
			}
		}
	);

	it.each(calls.filter(({ needs }) => needs.includes(':')).map((call) => [call.id, call] as const))(
		'%s is refused without that permission',
		async (id, call) => {
			const owner = await signedIn(`none-${id}@example.com`, `None-${id}`.slice(0, 20));
			const answer = await send(call, {}, await keyFor(owner, scopesOf('key')));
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

/** One game `player` played in, as their device syncs it. */
async function playedIn(player: Device): Promise<void> {
	const item = {
		playedVersion: 1,
		gameId: 'secret-game-id',
		game: 'last-orders',
		script: 'Friday Mix',
		storyteller: 'Morgan Named',
		endedAt: 1798243200000,
		winner: 'good',
		day: 4,
		me: { seatId: 'seat-3', characterId: 'last-orders/barkeep', alignment: 'good' }
	};
	const campaign = { type: 'campaign', item: { campaignId: 'c', name: 'Kept Private' } };
	for (const [id, body] of [
		['played-1', { type: 'played', item }],
		['campaign-1', campaign]
	] as const) {
		const saved = await player.put(`/api/account/docs/record/${id}`, { baseRev: 0, body });
		expect(saved.status).toBe(200);
	}
}

describe('a key and scheduled games', () => {
	const API = '/api/v1/scheduled';

	it('leaves out names in lists, and account ids, the room and who is here on a game’s page', async () => {
		const owner = await signedIn('sched-own@example.com', 'SchedOwner');
		const friend = await signedIn('sched-friend@example.com', 'SchedFriend');
		const named = await scheduled(owner);
		const id = named[EXAMPLE_GAME];
		await friend.post(`/api/scheduled/${id}/going`, { going: true });
		await owner.post(`/api/scheduled/${id}/open`, { room: '482913' });
		await friend.post(`/api/scheduled/${id}/here`);

		const key = bearer(await keyFor(owner, ['scheduled:read']));
		const list = await (await new Device().get(API, key)).text();
		expect((JSON.parse(list) as KeyedGames).games).toMatchObject([{ id, going: 2, open: true }]);
		expect(list).not.toMatch(/SchedOwner|SchedFriend/);

		const text = await (await new Device().get(`${API}/${id}`, key)).text();
		const page = JSON.parse(text) as KeyedGamePage;
		expect(page.people.toSorted()).toEqual(['SchedFriend', 'SchedOwner']);
		expect(page.groups).toEqual([{ name: 'Café regulars' }]);
		expect(page).not.toHaveProperty('room');
		for (const kept of ['482913', '"here"', owner.id, friend.id]) expect(text).not.toContain(kept);
		// A key that may change the game gets its groups' codes, to send them back.
		const writer = bearer(await keyFor(owner, ['scheduled.posted:write']));
		const own = (await (await new Device().get(`${API}/${id}`, writer)).json()) as KeyedGamePage;
		expect(own.groups).toEqual([{ name: 'Café regulars', code: named[SCHEDULED.visibility[0]] }]);
	});

	it('lists only the part it may read', async () => {
		const owner = await signedIn('sched-parts@example.com', 'SchedParts');
		const host = await signedIn('sched-host@example.com', 'SchedHost');
		const theirs = (await scheduled(host))[EXAMPLE_GAME];
		await owner.post(`/api/scheduled/${theirs}/going`, { going: true });
		const mine = (await scheduled(owner, { host: 'needed' }))[EXAMPLE_GAME];
		const ids = async (scope: KeyScope) => {
			const answer = await new Device().get(API, bearer(await keyFor(owner, [scope])));
			return ((await answer.json()) as KeyedGames).games.map(({ id }) => id).toSorted();
		};
		expect(await ids('scheduled.posted:read')).toEqual([mine]);
		expect(await ids('scheduled.going:read')).toContain(theirs);
		expect(await ids('scheduled:read')).toEqual([mine, theirs].toSorted());
	});

	it('changes only what its account may, and says why not with a status', async () => {
		const owner = await signedIn('sched-refuse@example.com', 'SchedRefuse');
		const other = await signedIn('sched-other@example.com', 'SchedOther');
		const named = await scheduled(owner);
		const id = named[EXAMPLE_GAME];
		const key = bearer(await keyFor(other, ['scheduled:write']));
		const post = async (path: string, body: object) => {
			const answer = await new Device().post(`${API}${path}`, body, key);
			expect(shape(await answer.json())).toEqual(['error']);
			return answer.status;
		};
		const draft = { ...SCHEDULED, at: Date.now() + 48 * HOUR };
		expect(await post(`/${id}/cancel`, {})).toBe(404);
		expect(await post(`/${id}/edit`, { draft: { ...draft, visibility: [] } })).toBe(404);
		expect(await post('/group', { code: named[SCHEDULED.visibility[0]] })).toBe(404);
		const inGroup = { ...draft, visibility: [named[SCHEDULED.visibility[0]]] };
		expect(await post('', { draft: inGroup })).toBe(403);
		expect(await post('', { draft: { ...draft, seats: 1 } })).toBe(400);
		// It never said it is 18 or over, and a key can't say so for it.
		expect(await post('', { draft: { ...draft, visibility: ['public'] } })).toBe(403);
		const adult = await new Device().put('/api/account/adult', { adult: true }, key);
		expect(adult.status).toBe(403);
		// Hosting, the room, being here and reminders aren't in the API, at either address.
		for (const action of ['host', 'open', 'here', 'remind']) {
			expect(await post(`/${id}/${action}`, {})).toBe(404);
			const own = await new Device().post(`/api/scheduled/${id}/${action}`, {}, key);
			expect(own.status).toBe(403);
		}
	});
});

describe('a key and the rest of an account', () => {
	it('reads the games played without anyone’s name, or anything else in History', async () => {
		const owner = await signedIn('played@example.com', 'PlayedOwner');
		await playedIn(owner);
		const key = bearer(await keyFor(owner, ['history.games:read']));
		const text = await (await new Device().get('/api/v1/account/history', key)).text();
		expect((JSON.parse(text) as { games: unknown[] }).games).toHaveLength(1);
		expect(text).not.toMatch(/Morgan|secret-game-id|seat-3|Kept Private/);
		expect((await new Device().get('/api/account/docs/record', key)).status).toBe(403);
	});

	it('reads groups, and nothing else about friends', async () => {
		const owner = await signedIn('groups-key@example.com', 'GroupsKey');
		await scheduled(owner);
		const key = bearer(await keyFor(owner, ['friends.groups:read']));
		expect((await new Device().get('/api/v1/friends/groups', key)).status).toBe(200);
		expect((await new Device().get('/api/friends', key)).status).toBe(403);
		for (const path of ['members', 'create', 'join']) {
			expect((await new Device().post(`/api/friends/groups/${path}`, {}, key)).status).toBe(403);
		}
		for (const scope of ['friends:read', 'history:read', 'friends.friends:read']) {
			const made = await owner.post('/api/account/keys', { name: 'Too wide', scopes: [scope] });
			expect(`${scope} ${made.status}`).toBe(`${scope} 400`);
		}
	});

	it('reads the numbers of the items it is limited to, and no others', async () => {
		const owner = await signedIn('numbers-key@example.com', 'NumbersKey');
		const [one] = [await publishExample(owner, 'publish'), await publishExample(owner, 'publish')];
		const scopes: KeyScope[] = ['workshop.items:read'];
		const answer = await owner.post('/api/account/keys', { name: 'One', scopes, items: [one.id] });
		const { key } = (await answer.json()) as CreateKeyResponse;
		const numbers = await new Device().get('/api/v1/workshop/numbers', bearer(key));
		const { items } = (await numbers.json()) as { items: { id: string }[] };
		expect(items.map(({ id }) => id)).toEqual([one.id]);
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
		// A session's cookie is for the app's own addresses.
		expect((await owner.get('/api/v1/scheduled')).status).toBe(401);
	});

	it('take 60 calls a minute from one address', async () => {
		const device = new Device();
		const statuses: number[] = [];
		for (let i = 0; i < 61; i++) statuses.push((await device.get('/api/v1/account/key')).status);
		expect(statuses.slice(0, 60).every((status) => status !== 429)).toBe(true);
		expect(statuses.at(-1)).toBe(429);
	});
});
