import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	MAX_WEBHOOKS,
	WEBHOOK_FAILING_MS,
	WEBHOOK_RESULT_MS,
	webhookHeaders,
	WEBHOOKS_API,
	type CreateWebhookResponse,
	type Webhook,
	type WebhookEvent,
	type WebhookMessage,
	type WebhooksResponse
} from '../../src/lib/core/protocol/account/webhooks.ts';
import { ADMIN_NEWS_API, ADMIN_NEWS_REMOVE_API } from '../../src/lib/core/news/news.ts';
import type { GroupsResponse } from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import type { ScheduleChange } from '../../src/lib/core/schedule/schedule.ts';
import { issuePath } from '../../src/lib/core/workshop/workshop-issues.ts';
import { accountExport } from '../account/export.ts';
import { userStub } from '../account/objects.ts';
import { ADMIN_EMAIL, signedIn, testEnv, type Device } from '../testing/client.ts';
import { published } from '../testing/publish.ts';
import { webhookBook, webhookNews } from './tell.ts';

/** Webhooks through the real routes, with a stand-in for the apps they tell. */
const HOUR = 60 * 60 * 1000;
type Person = Device & { id: string };
const ADDRESS = 'https://bot.example.com/games';

interface Got {
	url: string;
	headers: Headers;
	body: string;
	message: WebhookMessage;
	redirect?: RequestInit['redirect'];
}

/** What the apps were sent, without the checks. */
let got: Got[] = [];
let checks: Got[] = [];
/** What the apps answer. */
let status = 200;
let answersChecks = true;
/** Whether an app is still thinking about its check. */
let thinking = false;

beforeEach(() => {
	got = [];
	checks = [];
	status = 200;
	answersChecks = true;
	thinking = false;
	vi.stubGlobal('fetch', async (input: string, init: RequestInit): Promise<Response> => {
		const body = init.body as string;
		const message = JSON.parse(body) as WebhookMessage;
		const all = { url: input, headers: new Headers(init.headers), body, message };
		const one = { ...all, redirect: init.redirect };
		if (message.type !== 'webhook.check') {
			got.push(one);
			return new Response('thanks', { status });
		}
		checks.push(one);
		while (thinking) await new Promise((done) => setTimeout(done, 5));
		return Response.json(answersChecks ? message.data : { ok: true });
	});
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

let people = 0;
const person = async (): Promise<Person> => {
	const name = `hook-${++people}`;
	const who = await signedIn(`${name}@example.com`, name);
	// The tests' server asks no other site, but here the stand-in answers.
	await runInDurableObject(bookOf(who), (book) => {
		const it = book as unknown as { env: object };
		it.env = { ...it.env, OTHER_SITES: undefined };
	});
	return who;
};
const make = (who: Device, events: WebhookEvent[], address = ADDRESS) =>
	who.post(WEBHOOKS_API, { name: 'Bot', address, events });
const made = async (who: Device, events: WebhookEvent[]) => {
	const answer = await make(who, events);
	expect(answer.status).toBe(200);
	return (await answer.json()) as CreateWebhookResponse;
};
const hooksOf = async (who: Device) =>
	((await (await who.get(WEBHOOKS_API)).json()) as WebhooksResponse).webhooks;
const bookOf = (who: Person) => webhookBook(testEnv, who.id);
/** As if `ms` went by: what waits is due, and how the last one went is that much older. */
const later = (who: Person, ms: number) =>
	runInDurableObject(bookOf(who), async (_, { storage }) => {
		for (const [key, value] of await storage.list<{ next: number }>({ prefix: 'send:' }))
			await storage.put(key, { ...value, next: Date.now() });
		const hooks = (await storage.get<(Webhook & { failing?: number })[]>('hooks'))!;
		const aged = hooks.map((hook) => ({
			...hook,
			...(hook.failing && { failing: hook.failing - ms }),
			...(hook.last && { last: { ...hook.last, at: hook.last.at - ms } })
		}));
		await storage.put('hooks', aged);
		// Far off, so that only `ring` rings.
		await storage.setAlarm(Date.now() + HOUR);
	});
/** Sends what waits now. */
const ring = async (who: Person, ms = 0) => {
	await later(who, ms);
	await runDurableObjectAlarm(bookOf(who));
};
const waiting = (who: Person) =>
	runInDurableObject(bookOf(who), async (_, state) =>
		[...(await state.storage.list<{ next: number }>({ prefix: 'send:' })).values()].map(
			({ next }) => next
		)
	);

async function schedule(host: Device, change: object = {}): Promise<string> {
	const draft = {
		name: 'Thursday town',
		games: ['wildheart-last-orders'],
		host: 'me',
		about: '',
		tags: [],
		at: Date.now() + 48 * HOUR,
		repeats: 'never',
		seats: 3,
		location: 'online',
		place: '',
		visibility: [],
		...change
	};
	const answer = (await (await host.post('/api/scheduled', { draft })).json()) as ScheduleChange;
	if (!answer.ok) throw new Error(answer.reason);
	return answer.id;
}
const act = (who: Device, id: string, action: string, body: object = {}) =>
	who.post(`/api/scheduled/${id}/${action}`, body);

/** A host, and someone going to their game with a webhook for `events`. */
async function gameWith(events: WebhookEvent[]) {
	const [host, ann] = await Promise.all([person(), person()]);
	const { secret } = await made(ann, events);
	const id = await schedule(host);
	await act(ann, id, 'going', { going: true });
	return { host, ann, id, secret };
}

describe('setting up a webhook', () => {
	it('asks the address first, and shows the secret once', async () => {
		const ann = await person();
		const { info, secret } = await made(ann, ['news.post']);
		expect(checks.map(({ url }) => url)).toEqual([ADDRESS]);
		expect(await hooksOf(ann)).toEqual([info]);
		expect(JSON.stringify(await hooksOf(ann))).not.toContain(secret);
		expect(JSON.stringify(await accountExport(testEnv, ann.id))).toContain(ADDRESS);
		expect(JSON.stringify(await accountExport(testEnv, ann.id))).not.toContain(secret);
	});

	it('saves nothing for an address that doesn’t answer the check', async () => {
		const ann = await person();
		answersChecks = false;
		expect((await make(ann, ['news.post'])).status).toBe(422);
		expect(await hooksOf(ann)).toEqual([]);
	});

	it('asks nobody at an address it can’t have', async () => {
		const ann = await person();
		expect((await make(ann, ['news.post'], 'https://192.168.0.1/')).status).toBe(400);
		expect(checks).toEqual([]);
	});

	it(`takes ${MAX_WEBHOOKS}`, async () => {
		const ann = await person();
		for (let i = 0; i < MAX_WEBHOOKS; i++) await made(ann, ['news.post']);
		expect((await make(ann, ['news.post'])).status).toBe(409);
	});

	it('needs the person signed in, and only reaches their own', async () => {
		const [ann, bob] = await Promise.all([person(), person()]);
		const { info } = await made(ann, ['news.post']);
		expect((await bob.post(`${WEBHOOKS_API}/${info.id}/delete`)).status).toBe(404);
		expect((await bob.post(`${WEBHOOKS_API}/${info.id}/switch`, { on: false })).status).toBe(404);
		expect(await hooksOf(ann)).toEqual([info]);
	});

	it('asks a new address, but not the one it has', async () => {
		const ann = await person();
		const { info } = await made(ann, ['news.post']);
		const edit = (address: string) =>
			ann.put(`${WEBHOOKS_API}/${info.id}`, { name: 'Other', address, events: ['game.new'] });
		expect((await edit(ADDRESS)).status).toBe(200);
		expect(checks).toHaveLength(1);
		answersChecks = false;
		expect((await edit('https://other.example.com/')).status).toBe(422);
		expect(await hooksOf(ann)).toMatchObject([{ name: 'Other', address: ADDRESS }]);
	});
});

describe('a message', () => {
	it('says what changed and its id, signed, and nothing else', async () => {
		const { host, ann, id, secret } = await gameWith(['game.cancelled']);
		await act(host, id, 'cancel');
		await vi.waitFor(async () => expect(await waiting(ann)).toHaveLength(1));
		await ring(ann);
		expect(got).toHaveLength(1);
		const [{ url, headers, body, message, redirect }] = got;
		expect({ url, redirect }).toEqual({ url: ADDRESS, redirect: 'manual' });
		expect(message).toEqual({
			type: 'game.cancelled',
			timestamp: expect.any(String) as string,
			data: { game: id }
		});
		const sent = [headers.get('webhook-id')!, Number(headers.get('webhook-timestamp'))] as const;
		expect(headers.get('webhook-signature')).toBe(
			(await webhookHeaders(secret, ...sent, body))['webhook-signature']
		);
		expect([...headers.keys()].sort()).toEqual([
			'content-type',
			'webhook-id',
			'webhook-signature',
			'webhook-timestamp'
		]);
		expect(await hooksOf(ann)).toMatchObject([{ last: { arrived: true }, on: true }]);
	});

	it('goes only for what was chosen, and not while it is off', async () => {
		const { host, ann, id } = await gameWith(['game.opened']);
		await bookOf(ann).tell('game.seat', { game: id });
		expect(await waiting(ann)).toEqual([]);
		const [{ id: hook }] = await hooksOf(ann);
		await bookOf(ann).tell('game.opened', { game: id });
		await ann.post(`${WEBHOOKS_API}/${hook}/switch`, { on: false });
		expect(await waiting(ann)).toEqual([]);
		await bookOf(ann).tell('game.opened', { game: id });
		expect(await waiting(ann)).toEqual([]);
		void host;
	});

	it('isn’t sent once the account can no longer see it', async () => {
		const { ann, id } = await gameWith(['game.opened']);
		await bookOf(ann).tell('game.opened', { game: id });
		await act(ann, id, 'going', { going: false });
		await ring(ann);
		expect(got).toEqual([]);
		expect(await waiting(ann)).toEqual([]);
	});

	it('waits while the account is suspended', async () => {
		const { ann, id } = await gameWith(['game.opened']);
		await bookOf(ann).tell('game.opened', { game: id });
		const suspend = { until: null, rule: 'spam', reason: 'Adverts', at: Date.now() } as const;
		await userStub(testEnv, ann.id).moderate({ suspend });
		await ring(ann);
		expect(got).toEqual([]);
		expect((await waiting(ann))[0]).toBeGreaterThan(Date.now());
	});
});

describe('an address that doesn’t take it', () => {
	it('gets the same message again later', async () => {
		const { ann, id } = await gameWith(['game.opened']);
		await bookOf(ann).tell('game.opened', { game: id });
		status = 503;
		await ring(ann);
		expect(await waiting(ann)).toHaveLength(1);
		expect(await hooksOf(ann)).toMatchObject([{ last: { arrived: false }, on: true }]);
		status = 200;
		await ring(ann);
		expect(got).toHaveLength(2);
		expect(got[1].headers.get('webhook-id')).toBe(got[0].headers.get('webhook-id'));
		expect(await waiting(ann)).toEqual([]);
	});

	it('is turned off after three days of it, and asked again when turned on', async () => {
		const { ann, id } = await gameWith(['game.opened']);
		await bookOf(ann).tell('game.opened', { game: id });
		status = 302;
		await ring(ann);
		await ring(ann, WEBHOOK_FAILING_MS);
		const [hook] = await hooksOf(ann);
		expect(hook).toMatchObject({ on: false, stopped: 'failing' });
		expect(await waiting(ann)).toEqual([]);
		checks = [];
		const on = await ann.post(`${WEBHOOKS_API}/${hook.id}/switch`, { on: true });
		expect(on.status).toBe(200);
		expect(checks).toHaveLength(1);
		expect(await hooksOf(ann)).toMatchObject([{ on: true, stopped: null }]);
	});

	it('is turned off at once when it says it is gone', async () => {
		const { ann, id } = await gameWith(['game.opened']);
		await bookOf(ann).tell('game.opened', { game: id });
		status = 410;
		await ring(ann);
		expect(await hooksOf(ann)).toMatchObject([{ on: false, stopped: 'gone' }]);
	});

	it('keeps how the last one went for 30 days', async () => {
		const { ann, id } = await gameWith(['game.opened']);
		await bookOf(ann).tell('game.opened', { game: id });
		await ring(ann);
		await ring(ann, WEBHOOK_RESULT_MS);
		expect(await hooksOf(ann)).toMatchObject([{ last: null }]);
	});
});

describe('what is told', () => {
	it('a seat that comes free, and the game opening', async () => {
		const { ann: first, id, host } = await gameWith(['game.opened']);
		const [next, bob, cat] = await Promise.all([person(), person(), person()]);
		for (const who of [bob, cat]) await act(who, id, 'going', { going: true });
		await made(next, ['game.seat', 'game.opened']);
		await act(next, id, 'going', { going: true, wait: true });
		await act(first, id, 'going', { going: false });
		await vi.waitFor(async () => expect(await waiting(next)).toHaveLength(1));
		await ring(next);
		expect(got.map(({ message }) => message.type)).toEqual(['game.seat']);
		await act(host, id, 'open', { room: '482913' });
		await vi.waitFor(async () => expect(await waiting(next)).toHaveLength(1));
		await ring(next);
		expect(got[1].message).toMatchObject({ type: 'game.opened', data: { game: id } });
		expect(got[1].body).not.toContain('482913');
	});

	it('a new game in a group, to its members but not its poster', async () => {
		const [host, ann] = await Promise.all([person(), person()]);
		const groups = (who: Person, action: string, body: object) =>
			who.post(`/api/friends/groups/${action}`, body);
		await groups(host, 'create', { name: 'Regulars' });
		const list = (await (await host.get('/api/friends/groups')).json()) as GroupsResponse;
		const { code } = list.groups[0];
		await groups(ann, 'join', { code });
		await groups(host, 'approve', { code, id: ann.id });
		for (const who of [host, ann]) await made(who, ['game.new']);
		const id = await schedule(host, { visibility: [code] });
		await vi.waitFor(async () => expect(await waiting(ann)).toHaveLength(1));
		await ring(ann);
		expect(got.map(({ message }) => message.data)).toEqual([{ game: id }]);
		expect(got[0].body).not.toContain(code);
		expect(await waiting(host)).toEqual([]);
	});

	it('an issue and a reply on your item, but not your own', async () => {
		const [author, reader] = await Promise.all([person(), person()]);
		await made(author, ['workshop.issue']);
		const { id: item } = await published(author);
		const issue = { title: 'Typo', text: 'In the first line', version: 1 };
		expect((await reader.post(issuePath(item), issue)).status).toBe(200);
		await ring(author);
		expect(got.map(({ message }) => message.data)).toEqual([{ item, issue: 1 }]);
		expect(got[0].body).not.toContain('Typo');
		await author.post(`${issuePath(item, 1)}/reply`, { text: 'Thanks' });
		expect(await waiting(author)).toEqual([]);
		await reader.post(`${issuePath(item, 1)}/reply`, { text: 'And the second' });
		expect(await waiting(author)).toHaveLength(1);
	});

	it('a News post once, as it goes live', async () => {
		const [admin, ann] = await Promise.all([signedIn(ADMIN_EMAIL), person()]);
		await made(ann, ['news.post']);
		const news = () => runDurableObjectAlarm(webhookNews(testEnv));
		const save = (body: object) => admin.post(ADMIN_NEWS_API, { text: 'Words', ...body });
		await save({ title: 'Later on', at: Date.now() + HOUR });
		await news();
		expect(await waiting(ann)).toEqual([]);
		await save({ title: 'Webhooks are here', at: 'now' });
		await news();
		await ring(ann);
		expect(got.map(({ message }) => message.data)).toEqual([{ post: 'webhooks-are-here' }]);
		await save({ id: 'webhooks-are-here', title: 'Webhooks are here!', at: 'now' });
		await admin.post(ADMIN_NEWS_REMOVE_API, { id: 'later-on' });
		await news();
		expect(await waiting(ann)).toEqual([]);
	});
});

it('an account deleted while an address is asked leaves no webhook', async () => {
	const ann = await person();
	thinking = true;
	const answer = make(ann, ['news.post']);
	await vi.waitFor(() => expect(checks).toHaveLength(1));
	await bookOf(ann).forget();
	thinking = false;
	expect((await answer).status).toBe(422);
	expect(await runInDurableObject(bookOf(ann), (_, { storage }) => storage.get('hooks'))).toBe(
		undefined
	);
});

it('a deleted account’s webhooks go with it', async () => {
	const { ann, id } = await gameWith(['game.opened', 'news.post']);
	await bookOf(ann).tell('game.opened', { game: id });
	await bookOf(ann).forget();
	const left = await runInDurableObject(bookOf(ann), (_, state) => state.storage.list());
	expect(left.size).toBe(0);
	const wants = await runInDurableObject(webhookNews(testEnv), (_, state) =>
		state.storage.list({ prefix: 'wants:' })
	);
	expect([...wants.keys()]).not.toContain(`wants:${ann.id}`);
});
