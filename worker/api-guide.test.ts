import { describe, expect, it } from 'vitest';
import { API_CALLS, apiCall } from '../src/lib/core/api-guide/index.ts';
import type { ApiCall } from '../src/lib/core/api-guide/index.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { EVENTS_API, type EventsAnswer, type SavedEvent } from '../src/lib/core/events/events.ts';
import type { CreateKeyResponse, KeyScope } from '../src/lib/core/protocol/account/account-keys.ts';
import type { KeyedGamePage, KeyedGames } from '../src/lib/core/schedule/schedule-api.ts';
import type { ScheduleChange } from '../src/lib/core/schedule/schedule.ts';
import { ADMIN_NEWS_API, ADMIN_NEWS_FILES_API } from '../src/lib/core/news/news.ts';
import type { NewsUpload, NewsUploadPart } from '../src/lib/core/news/news.ts';
import type { WorkshopPage } from '../src/lib/core/workshop/workshop.ts';
import { ADMIN_EMAIL, Device, signedIn } from './testing/client.ts';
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
	const answer = await owner.post('/api/scheduled', { draft });
	const posted = (await answer.json()) as ScheduleChange;
	if (!posted.ok) throw new Error(`${answer.status}: ${JSON.stringify(posted)}`);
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
			if (NEWS.includes(id)) await newsPost();
			if (id === 'scheduled-public') await owner.put('/api/account/adult', { adult: true });
			const games = await scheduled(owner, POSTED_AS[id]);
			const pictures = id === 'item-picture' ? { pictures: { logo: PNG_URL, pictures: [] } } : {};
			const made = await publishExample(owner, 'publish', pictures);
			if (id === 'release' || id === 'your-items') {
				await publishExample(owner, 'publish-version', { id: made.id });
			}
			const named: Named = { [EXAMPLE_ITEM]: made.id, ...games };
			if (ON_AN_ISSUE.includes(id)) {
				const body = apiCall('open-issue')?.example.body as object;
				const opened = await owner.post(`/api/workshop/items/${made.id}/issues`, body);
				expect(opened.status).toBe(200);
			}
			if (id === 'news-file') named[NEWS_PICTURE] = await newsPost();

			if (id === 'games-played') await playedIn(owner);
			if (EVENT_CALLS.includes(id)) Object.assign(named, await eventFor(owner, id));
			if (id === 'feedback') await feedbackFor(owner);
			if (['read-profile', 'read-settings'].includes(id)) await savedAs(owner, call);
			if (AMONG_FRIENDS.includes(id)) named[RIVER] = await meet(owner, `Guide-${id}`, id);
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
			if (id === 'close-issue') expect(body.issue).toMatchObject({ open: false });
			if (id.endsWith('issue')) expect(shape(body.issue)).toEqual(shape(example.issue));
			if (id === 'key') expect(shape(body.key)).toEqual(shape(example.key));
			const lists = [
				...['games', 'posts', 'events', 'groups', 'items', 'docs', 'friends', 'received'],
				'replies'
			];
			for (const list of lists) {
				if (!Array.isArray(example[list]) || id === 'all-items' || id === 'read-library') continue;
				if (!(example[list] as unknown[]).length) continue;
				const [first] = body[list] as unknown[];
				expect(typeof first).toBe(typeof (example[list] as unknown[])[0]);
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

/** What an example's game needs to be: one everyone sees, or one whose poster isn't its host. */
const POSTED_AS: Record<string, object> = {
	'scheduled-public': { visibility: ['public'] },
	'scheduled-answer': { host: 'needed' }
};

/** The examples about an issue that is there already. */
const ON_AN_ISSUE = ['issue', 'reply-issue', 'close-issue'];

const NEWS = ['news', 'news-file'];
const NEWS_PICTURE = (apiCall('news')?.example.answer as { posts: { picture: string }[] }).posts[0]
	.picture;

/** A post with the pixel as its picture, which an admin writes; the picture's name. */
let posted: Promise<string> | undefined;
const newsPost = () =>
	(posted ??= (async () => {
		const admin = await signedIn(ADMIN_EMAIL);
		const started = await admin.post(ADMIN_NEWS_FILES_API, { type: 'jpg' });
		const { file, upload } = (await started.json()) as NewsUpload;
		const path = `${ADMIN_NEWS_FILES_API}/${file}/${encodeURIComponent(upload)}`;
		const sent = await admin.fetch(`${path}/1`, {
			method: 'PUT',
			raw: PNG,
			headers: { 'Content-Type': 'application/octet-stream' }
		});
		await admin.post(path, { parts: [(await sent.json()) as NewsUploadPart] });
		const saved = { title: 'Out now', text: 'Words', picture: file, at: 'now' };
		expect((await admin.post(ADMIN_NEWS_API, saved)).status).toBe(200);
		return file;
	})());

describe('the calls that need no key', () => {
	const ANY = 'Access-Control-Allow-Origin';
	const open = calls.filter(({ needs }) => needs === 'none');

	it('answer a page on any other site, a refusal too', async () => {
		for (const call of open) {
			const answer = await send(call, {}, '');
			expect(`${call.id} ${answer.headers.get(ANY)}`).toBe(`${call.id} *`);
		}
	});

	it('answer no other site’s page that sends a key, nor one asking for anything else', async () => {
		const owner = await signedIn('cross@example.com', 'CrossSite');
		const key = bearer(await keyFor(owner, ['workshop:read']));
		const list = apiCall('all-items')!.path;
		expect((await new Device().get(list, key)).headers.has(ANY)).toBe(false);
		const asks = await new Device().fetch(list, { method: 'OPTIONS' });
		expect(asks.status).toBe(405);
		expect(asks.headers.has(ANY)).toBe(false);
		const keyed = apiCall('key')!.path;
		expect((await new Device().get(keyed)).headers.has(ANY)).toBe(false);
		expect((await new Device().get('/api/workshop/items')).headers.has(ANY)).toBe(false);
	});

	it('list public scheduled games without naming anyone, and the account’s part only with a key', async () => {
		const owner = await signedIn('pub-sched@example.com', 'PubSched');
		await owner.put('/api/account/adult', { adult: true });
		const id = (await scheduled(owner, { visibility: ['public'] }))[EXAMPLE_GAME];
		const path = apiCall('scheduled-public')!.path;
		const read = async (device: Device, headers = {}) => {
			const text = await (await device.get(path, headers)).text();
			expect(text).not.toContain('PubSched');
			expect(text).not.toContain(owner.id);
			return (JSON.parse(text) as KeyedGames).games.find((game) => game.id === id);
		};
		const nobody = { role: 'not', mine: false };
		expect(await read(new Device())).toMatchObject(nobody);
		// A session's cookie counts for nothing in the API, and a key only with this permission.
		expect(await read(owner)).toMatchObject(nobody);
		const other = bearer(await keyFor(owner, ['library:read']));
		expect(await read(new Device(), other)).toMatchObject(nobody);
		const key = bearer(await keyFor(owner, ['scheduled:read']));
		expect(await read(new Device(), key)).toMatchObject({ role: 'host', mine: true });
		const one = await new Device().get(`/api/v1/scheduled/${id}`);
		expect(one.status).toBe(401);
	});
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

	it('writes issues as its account, on the items it reaches, and never deletes or acts as an admin', async () => {
		const owner = await signedIn('issue-own@example.com', 'IssueOwner');
		const writer = await signedIn('issue-write@example.com', 'IssueWriter');
		const admin = await signedIn(ADMIN_EMAIL);
		const shown = await publishExample(owner, 'publish');
		const kept = await publishExample(owner, 'publish', { access: 'people' });
		const body = apiCall('open-issue')!.example.body as object;
		const at = (id: string, more = '') => `/api/v1/workshop/items/${id}/issues${more}`;
		const say = async (path: string, sent: object, key: string) =>
			(await new Device().post(path, sent, bearer(key))).status;

		const key = await keyFor(writer, ['workshop.issues:write']);
		expect(await say(at(shown.id), body, key)).toBe(200);
		const read = await new Device().get(at(shown.id, '/1'));
		const text = await read.text();
		expect(JSON.parse(text)).toMatchObject({ issue: { author: 'IssueWriter' }, mine: false });
		expect(text).not.toContain(writer.id);
		// All of Workshop doesn't bring it: a key made before this existed writes nothing.
		expect(await say(at(shown.id), body, await keyFor(writer, ['workshop:write']))).toBe(403);

		// An item that isn't open to the account isn't to its key; the author's key reads it.
		expect(await say(at(kept.id), body, key)).toBe(404);
		expect((await owner.post(`/api/workshop/items/${kept.id}/issues`, body)).status).toBe(200);
		expect((await new Device().get(at(kept.id, '/1'))).status).toBe(404);
		expect((await new Device().get(at(kept.id, '/1'), bearer(key))).status).toBe(404);
		const own = bearer(await keyFor(owner, ['workshop.issues:read']));
		expect((await new Device().get(at(kept.id, '/1'), own)).status).toBe(200);

		// An admin closes and deletes others' issues signed in, never with a key.
		const adminKey = await keyFor(admin, ['workshop.issues:write']);
		expect(await say(at(shown.id, '/1/state'), { open: false }, adminKey)).toBe(404);
		expect(await say(at(kept.id, '/1/state'), { open: false }, adminKey)).toBe(404);
		const removing = `/api/workshop/items/${shown.id}/issues/1/remove`;
		expect(await say(removing, {}, key)).toBe(403);
		expect(await say(at(shown.id, '/1/remove'), {}, key)).toBe(404);

		const limited = await writer.post('/api/account/keys', {
			name: 'One',
			scopes: ['workshop.issues:write'],
			items: [kept.id]
		});
		const { key: one } = (await limited.json()) as CreateKeyResponse;
		expect(await say(at(shown.id), body, one)).toBe(403);
	});

	it('changes favourites, on items it can open and is not kept from', async () => {
		const owner = await signedIn('fav-own@example.com', 'FavOwner');
		const reader = await signedIn('fav-read@example.com', 'FavReader');
		const shown = await publishExample(owner, 'publish');
		const kept = await publishExample(owner, 'publish', { access: 'people' });
		const scopes: KeyScope[] = ['workshop.favourites:write'];
		const key = bearer(await keyFor(reader, scopes));
		const change = (id: string, on: boolean, headers = key) =>
			new Device().post(`/api/v1/workshop/items/${id}/favourite`, { on }, headers);
		expect(await (await change(shown.id, true)).json()).toEqual({ favourite: true, favourites: 1 });
		expect(await (await change(shown.id, false)).json()).toEqual({
			favourite: false,
			favourites: 0
		});
		expect((await change(kept.id, true)).status).toBe(404);
		const answer = await reader.post('/api/account/keys', {
			name: 'One',
			scopes,
			items: [kept.id]
		});
		const { key: one } = (await answer.json()) as CreateKeyResponse;
		expect((await change(shown.id, true, bearer(one))).status).toBe(403);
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

const AMONG_FRIENDS = [
	'friends',
	'remove-friend',
	'profile',
	'friend-requests',
	'ask-friend',
	'answer-request'
];
const RIVER = 'RiverM';

/** The examples' own friend, as far along with `owner` as the example `id` starts from. */
async function meet(owner: Device, ownName: string, id: string): Promise<string> {
	const username = `River-${id}`.slice(0, 20);
	const river = await signedIn(`river-${id}@example.com`, username);
	if (id === 'ask-friend' || id === 'profile') return username;
	await river.post('/api/friends/requests', { username: ownName.slice(0, 20) });
	if (id === 'friends' || id === 'remove-friend') {
		await owner.post('/api/friends/accept', { id: river.id });
	}
	return username;
}

const EVENT_CALLS = ['events', 'event-picture', 'suggest-event', 'take-back-event'];
const DICE = example<{ body: { from: string; to: string } }>('suggest-event').body;

/** The examples' event next year: on the page for a read, and `owner`'s own for taking it back. */
async function eventFor(owner: Device, id: string): Promise<Named> {
	const year = String(new Date().getUTCFullYear() + 1);
	const days = { [DICE.from]: `${year}-07-09`, [DICE.to]: `${year}-07-11` };
	if (id === 'suggest-event') return days;
	const sender = id === 'take-back-event' ? owner : await signedIn(ADMIN_EMAIL);
	const event = { ...DICE, from: days[DICE.from], to: days[DICE.to], logo: PNG_URL };
	const answer = await sender.post(EVENTS_API, event);
	const { saved } = (await answer.json()) as SavedEvent;
	return { ...days, 'dice-weekend': saved };
}

/** The documents a read's example answers with, saved as a device would. */
async function savedAs(owner: Device, call: ApiCall): Promise<void> {
	const { docs } = call.example.answer as { docs: { kind: string; id: string; body: unknown }[] };
	for (const { kind, id, body } of docs) {
		const saved = await owner.put(`/api/account/docs/${kind}/${id}`, { baseRev: 0, body });
		expect(saved.status).toBe(200);
	}
}

/** Feedback on one game `owner` ran, signed by its player. */
async function feedbackFor(owner: Device): Promise<void> {
	const body = {
		version: 1,
		entries: [
			{
				id: 'entry-id',
				name: 'Signed Name',
				seatId: 'seat-9',
				feedback: {
					version: 1,
					rating: 4.5,
					storyteller: 5,
					accolades: ['pacing'],
					comment: 'What a final day!',
					anonymous: false
				}
			}
		]
	};
	const saved = await owner.put('/api/account/docs/feedback/kept-game-id', { baseRev: 0, body });
	expect(saved.status).toBe(200);
}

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

describe('a key and events', () => {
	const API = '/api/v1/events';
	const seen = async (key?: string) =>
		(await (await new Device().get(API, key ? bearer(key) : {})).json()) as EventsAnswer;

	it('reads, changes and takes back its account’s own, and never lets one in', async () => {
		const [owner, stranger, boss] = await Promise.all([
			signedIn('event-key@example.com', 'EventKey'),
			signedIn('event-stranger@example.com'),
			signedIn(ADMIN_EMAIL)
		]);
		const days = await eventFor(owner, 'suggest-event');
		const event = { ...DICE, name: 'Keyed', from: days[DICE.from], to: days[DICE.to] };
		const post = (key: string, body: object, path = '') =>
			new Device().post(`${API}${path}`, body, bearer(key));
		const writing: KeyScope[] = ['events.suggested:write'];
		const key = await keyFor(owner, writing);
		const { id } = (await (await post(key, event)).json()) as { id: string };
		expect((await post(key, { ...event, id, about: 'Changed.' })).status).toBe(200);
		expect((await post(key, { ...event, id, about: 'Changed.', logo: PNG_URL })).status).toBe(200);

		// Only its own account's keys see it waiting; the one who sent it isn't named.
		const mine = (await seen(key)).waiting;
		expect(mine).toMatchObject([{ id, about: 'Changed.', logo: expect.any(String) }]);
		expect(mine[0]).not.toHaveProperty('by');
		const others = [
			undefined,
			await keyFor(owner, scopesOf('key')),
			await keyFor(stranger, writing)
		];
		for (const other of others) expect((await seen(other)).waiting).toEqual([]);
		// Nor does a cookie count here.
		const cookied = (await (await owner.get(API)).json()) as EventsAnswer;
		expect(cookied.waiting).toEqual([]);

		// An admin's key is no admin: what it sends waits, and it settles nobody's.
		const admins = await keyFor(boss, writing);
		expect((await post(admins, { id }, '/remove')).status).toBe(404);
		expect((await post(admins, { ...event, id })).status).toBe(404);
		const sent = (await (await post(admins, event)).json()) as { id: string };
		expect((await seen(admins)).waiting).toMatchObject([{ id: sent.id }]);
		expect((await seen()).events.map((each) => each.id)).not.toContain(sent.id);
		for (const path of ['/api/events/add', '/api/events/approve']) {
			expect((await new Device().post(path, { id }, bearer(admins))).status).toBe(403);
		}
		for (const [who, its] of [
			[admins, sent.id],
			[key, id]
		])
			expect((await post(who, { id: its }, '/remove')).status).toBe(200);
		expect((await seen(key)).waiting).toEqual([]);
	});
});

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

	it('answers maybe or can’t, and takes it back', async () => {
		const owner = await signedIn('sched-maybe@example.com', 'SchedMaybe');
		const friend = await signedIn('sched-unsure@example.com', 'SchedUnsure');
		const id = (await scheduled(owner))[EXAMPLE_GAME];
		const key = bearer(await keyFor(friend, ['scheduled.going:write']));
		const say = async (action: string, body: object) =>
			(await new Device().post(`${API}/${id}/${action}`, body, key)).status;
		const maybe = async () => {
			const reader = bearer(await keyFor(owner, ['scheduled:read']));
			const answer = await new Device().get(`${API}/${id}`, reader);
			return ((await answer.json()) as KeyedGamePage).maybe;
		};
		expect(await say('answer', { answer: 'maybe' })).toBe(200);
		expect(await maybe()).toEqual(['SchedUnsure']);
		expect(await say('answer', { answer: 'declined' })).toBe(200);
		expect(await maybe()).toEqual([]);
		expect(await say('answer', { answer: 'maybe' })).toBe(200);
		expect(await say('going', { going: false })).toBe(200);
		expect(await maybe()).toEqual([]);
		expect(await say('answer', { answer: 'perhaps' })).toBe(400);
		expect(await say('answer', {})).toBe(400);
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
		expect((await new Device().get('/api/v1/friends', key)).status).toBe(401);
		expect((await new Device().get('/api/v1/friends/requests', key)).status).toBe(401);
		for (const path of ['members', 'create', 'join']) {
			expect((await new Device().post(`/api/friends/groups/${path}`, {}, key)).status).toBe(403);
		}
		for (const scope of ['friends:read', 'friends:write', 'history:read']) {
			const made = await owner.post('/api/account/keys', { name: 'Too wide', scopes: [scope] });
			expect(`${scope} ${made.status}`).toBe(`${scope} 400`);
		}
	});

	it('names friends by username and tells nothing else about them', async () => {
		const owner = await signedIn('fr-owner@example.com', 'FrOwner');
		const pal = await signedIn('fr-pal@example.com', 'FrPal');
		const asker = await signedIn('fr-asker@example.com', 'FrAsker');
		await pal.post('/api/friends/requests', { username: 'FrOwner' });
		await owner.post('/api/friends/accept', { id: pal.id });
		await asker.post('/api/friends/requests', { username: 'FrOwner' });
		const read = async (scope: KeyScope, path: string) =>
			(await new Device().get(path, bearer(await keyFor(owner, [scope])))).json();
		expect(await read('friends.friends:read', '/api/v1/friends')).toEqual({ friends: ['FrPal'] });
		expect(await read('friends.requests:read', '/api/v1/friends/requests')).toEqual({
			received: ['FrAsker'],
			sent: []
		});
	});

	it('asks, answers and removes by username, and does nothing else to people', async () => {
		const owner = await signedIn('ask-owner@example.com', 'AskOwner');
		const pal = await signedIn('ask-pal@example.com', 'AskPal');
		const hidden = await signedIn('ask-hidden@example.com', 'AskHidden');
		await hidden.put('/api/friends/settings', { findable: false });
		const key = bearer(await keyFor(owner, ['friends.requests:write', 'friends.friends:write']));
		const post = async (path: string, body: object) => {
			const answer = await new Device().post(`/api/v1/friends/${path}`, body, key);
			return [answer.status, await answer.json()];
		};
		// Someone who can't be found answers as a name nobody has.
		expect(await post('requests', { username: 'AskHidden' })).toEqual(
			await post('requests', { username: 'NobodyHasThis' })
		);
		expect((await post('requests', { username: 'AskOwner' }))[0]).toBe(400);
		expect(await post('requests', { username: 'askpal' })).toEqual([
			200,
			{ ok: true, outcome: 'sent' }
		]);
		const answer = (username: string, answer: string) =>
			post('requests/answer', { username, answer });
		// It was sent, not received, so there is nothing to accept.
		expect((await answer('AskPal', 'accept'))[0]).toBe(404);
		expect((await answer('AskPal', 'block'))[0]).toBe(400);
		expect((await answer('AskPal', 'cancel'))[0]).toBe(200);
		expect((await answer('AskPal', 'cancel'))[0]).toBe(404);
		await pal.post('/api/friends/requests', { username: 'AskOwner' });
		expect((await post('remove', { username: 'AskPal' }))[0]).toBe(404);
		expect((await answer('AskPal', 'accept'))[0]).toBe(200);
		expect((await post('remove', { username: 'AskPal' }))[0]).toBe(200);
		for (const path of ['block', 'accept', 'seat', 'invite', 'room']) {
			const own = await new Device().post(`/api/friends/${path}`, { id: pal.id }, key);
			expect(`${path} ${own.status}`).toBe(`${path} 403`);
		}
	});

	it('asks nobody who blocked the account, and answers as if it had', async () => {
		const owner = await signedIn('blk-owner@example.com', 'BlkOwner');
		const other = await signedIn('blk-other@example.com', 'BlkOther');
		await other.post('/api/friends/block', { username: 'BlkOwner' });
		const key = bearer(await keyFor(owner, ['friends.requests:write']));
		const asked = await new Device().post(
			'/api/v1/friends/requests',
			{ username: 'BlkOther' },
			key
		);
		expect(await asked.json()).toEqual({ ok: true, outcome: 'sent' });
		const theirs = (await (await other.get('/api/friends')).json()) as { incoming: unknown[] };
		expect(theirs.incoming).toEqual([]);
	});

	it('reads feedback without who sent it, or when', async () => {
		const owner = await signedIn('fb-owner@example.com', 'FbOwner');
		await feedbackFor(owner);
		const key = bearer(await keyFor(owner, ['history.feedback:read']));
		const text = await (await new Device().get('/api/v1/account/history/feedback', key)).text();
		expect(text).toContain('What a final day!');
		expect(text).not.toMatch(/Signed Name|seat-9|entry-id|kept-game-id|"at"|updatedAt/);
		expect((await new Device().get('/api/v1/account/history', key)).status).toBe(401);
		expect((await new Device().get('/api/account/docs/feedback', key)).status).toBe(403);
	});

	it('changes the Profile, but never who sees what is personal', async () => {
		const owner = await signedIn('prof-owner@example.com', 'ProfOwner');
		const API = '/api/v1/account/docs/profile';
		const flags = { ids: ['pride'], place: 'name', agreed: '2026-12-26', friends: true };
		const item = { flavour: 'Old', flags, sharePronouns: false, pronouns: 'they/them' };
		await owner.put('/api/account/docs/profile/player', {
			baseRev: 0,
			body: { store: 'player', item }
		});
		const key = bearer(await keyFor(owner, ['profile:write']));
		const put = (id: string, change: object) => new Device().put(`${API}/${id}`, change, key);
		const own = { sharePronouns: true, publicProfile: true, shareRating: true, showMark: true };
		const sent = await put('player', {
			baseRev: 1,
			body: { store: 'player', item: { flavour: 'New', ...own } }
		});
		expect(((await sent.json()) as { body: unknown }).body).toEqual({
			store: 'player',
			item: { ...item, flavour: 'New' }
		});
		// A copy that isn't the newest is refused with the newest, whether or not there is one.
		expect((await put('player', { baseRev: 3, body: { store: 'player', item } })).status).toBe(409);
		const early = { baseRev: 1, body: { store: 'achievements', item: [] } };
		expect((await put('achievements', early)).status).toBe(409);
		expect((await put('player', { baseRev: 2, deleted: true })).status).toBe(403);
		// What others would read is checked as the app checks it where it is typed.
		const BAD = ['f4gg', 'ot'].join('');
		for (const words of [
			{ flavour: BAD },
			{ details: [{ label: 'Home group', text: BAD }] },
			{ links: [`https://example.com/${BAD}`] }
		]) {
			const refused = await put('player', { baseRev: 2, body: { store: 'player', item: words } });
			expect(`${Object.keys(words)[0]} ${refused.status}`).toBe(`${Object.keys(words)[0]} 422`);
		}
		// Devices go by the store a body names, so another one can't bring the Profile with it.
		const smuggled = { baseRev: 0, body: { store: 'player', item: own } };
		expect((await put('achievements', smuggled)).status).toBe(400);
		// Settings kept beside the Profile are parts of their own.
		const language = { baseRev: 0, body: { store: 'language', item: 'de' } };
		expect((await put('language', language)).status).toBe(401);
		await owner.put('/api/account/docs/profile/language', language);
		const ids = async (scope: KeyScope) => {
			const answer = await new Device().get(API, bearer(await keyFor(owner, [scope])));
			return ((await answer.json()) as { docs: { id: string }[] }).docs.map(({ id }) => id);
		};
		expect(await ids('profile:read')).toEqual(['player']);
		expect(await ids('settings.language:read')).toEqual(['language']);
		expect((await put('anything', language)).status).toBe(403);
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
		// The limit counts by the clock's minute: when one turns part way, the 60 start again.
		for (let i = 0; i < 121 && statuses.at(-1) !== 429; i++)
			statuses.push((await device.get('/api/v1/account/key')).status);
		expect(statuses.slice(0, 60)).not.toContain(429);
		expect(statuses.at(-1)).toBe(429);
	});
});
