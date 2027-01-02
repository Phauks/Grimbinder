import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
	SCHEDULE_CANCELLED_MS,
	SCHEDULE_OVER_AFTER_MS,
	type ScheduleChange,
	type ScheduleList,
	type ScheduleView
} from '../src/lib/core/schedule/schedule.ts';
import type { GroupsResponse } from '../src/lib/core/protocol/groups/groups-protocol.ts';
import { friendBook } from './friends/routes.ts';
import { accountSchedule, forgetSchedule } from './schedule-routes.ts';
import { signedIn, testEnv, type Device } from './testing/client.ts';

/**
 * Scheduled games' waiting list, reminders and cancelling (plan M171), and their Maybe, Can't go
 * and co-hosts (plan M240), through the real routes.
 */
const HOUR = 60 * 60 * 1000;
type Person = Device & { id: string };

let people = 0;
const person = (): Promise<Person> => {
	const name = `sched-${++people}`;
	return signedIn(`${name}@example.com`, name);
};
const act = async (who: Device, id: string, action: string, body: object = {}) =>
	(await (await who.post(`/api/scheduled/${id}/${action}`, body)).json()) as ScheduleChange;
const see = async (who: Device, id: string) =>
	(await (await who.get(`/api/scheduled/${id}`)).json()) as ScheduleView;
const mine = async (who: Device) =>
	((await (await who.get('/api/scheduled')).json()) as ScheduleList).games;

async function schedule(host: Device, change: object = {}): Promise<string> {
	const draft = {
		name: 'Thursday town',
		games: ['botc'],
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
	const made = (await (await host.post('/api/scheduled', { draft })).json()) as ScheduleChange;
	if (!made.ok) throw new Error(made.reason);
	return made.id;
}

/** A game with every seat taken: its host, Ann and Bob. */
async function fullGame() {
	const [host, ann, bob, cat, dev] = await Promise.all(Array.from({ length: 5 }, person));
	const id = await schedule(host);
	for (const who of [ann, bob]) await act(who, id, 'going', { going: true });
	return { id, host, ann, bob, cat, dev };
}

const gameObject = (id: string) =>
	testEnv.SCHEDULED_GAMES.get(testEnv.SCHEDULED_GAMES.idFromName(id));
const ringer = (id: string) =>
	testEnv.SCHEDULE_RINGERS.get(testEnv.SCHEDULE_RINGERS.idFromName(id));
const ringsAt = (id: string) =>
	runInDurableObject(ringer(id), (_, state) => state.storage.getAlarm());

const groups = (who: Person, action: string, body: object) =>
	who.post(`/api/friends/groups/${action}`, body);

describe('a new scheduled game', () => {
	it('is never turned down for what its group’s random code spells', async () => {
		// Not Ann's group, so it is refused, but for that and not for a stopped word.
		await expect(schedule(await person(), { visibility: ['7FAG2345'] })).rejects.toThrow(
			'not-member'
		);
	});
});

describe('a full scheduled game', () => {
	it('has a waiting list, whose first gets the next free seat', async () => {
		const { id, ann, cat, dev } = await fullGame();
		expect(await act(cat, id, 'going', { going: true })).toEqual({ ok: false, reason: 'full' });
		await act(cat, id, 'going', { going: true, wait: true });
		await act(dev, id, 'going', { going: true, wait: true });
		expect(await see(dev, id)).toMatchObject({ role: 'waiting', waitingPlace: 2, going: 3 });
		expect((await see(cat, id)).waiting.map((p) => p.id)).toEqual([cat.id, dev.id]);
		expect(await mine(dev)).toMatchObject([{ id, role: 'waiting' }]);

		await act(ann, id, 'going', { going: false });
		await expect.poll(async () => (await see(cat, id)).role).toBe('going');
		expect(await see(dev, id)).toMatchObject({ role: 'waiting', waitingPlace: 1, going: 3 });
		// Ann comes back behind Dev, not into a seat ahead of them.
		await act(ann, id, 'going', { going: true, wait: true });
		expect((await see(ann, id)).waitingPlace).toBe(2);
	});

	it('seats those waiting when its poster adds seats', async () => {
		const { id, host, cat, dev } = await fullGame();
		for (const who of [cat, dev]) await act(who, id, 'going', { going: true, wait: true });
		const view = await see(host, id);
		const draft = { ...view, host: 'me', visibility: [], seats: 5 };
		expect(await act(host, id, 'edit', { draft })).toMatchObject({ ok: true });
		expect(await see(dev, id)).toMatchObject({ role: 'going', going: 5, waiting: [] });
	});

	it('never shows its room to someone waiting', async () => {
		const { id, host, ann, cat } = await fullGame();
		await act(cat, id, 'going', { going: true, wait: true });
		await act(host, id, 'open', { room: '482913' });
		expect((await see(ann, id)).room).toBeDefined();
		expect((await see(cat, id)).room).toBeUndefined();
	});
});

describe("a scheduled game's reminders", () => {
	it('are each their own, for those going or waiting only', async () => {
		const { id, ann, bob, dev } = await fullGame();
		expect(await act(ann, id, 'remind', { minutes: 60 })).toMatchObject({ ok: true });
		expect(await act(dev, id, 'remind', { minutes: 60 })).toMatchObject({ ok: false });
		expect((await ann.post(`/api/scheduled/${id}/remind`, { minutes: 7 })).status).toBe(400);
		expect((await see(ann, id)).remind).toBe(60);
		expect((await see(bob, id)).remind).toBe(0);
		await act(ann, id, 'going', { going: false });
		expect((await see(ann, id)).remind).toBe(0);
	});

	it('ring at their moment, once, and move with the start', async () => {
		const { id, host, ann, bob } = await fullGame();
		const { at } = await see(host, id);
		await act(ann, id, 'remind', { minutes: 60 });
		await act(bob, id, 'remind', { minutes: 24 * 60 });
		await expect.poll(() => ringsAt(id)).toBe(at - 24 * HOUR);

		const due = await gameObject(id).dueReminders(at - 24 * HOUR);
		expect(due).toMatchObject({ people: [bob.id], next: at - HOUR, name: 'Thursday town' });
		expect(await gameObject(id).dueReminders(at - HOUR)).toMatchObject({
			people: [ann.id],
			next: null
		});
		expect((await gameObject(id).dueReminders(at - HOUR + 1))?.people).toEqual([]);

		const later = at + 24 * HOUR;
		const draft = { ...(await see(host, id)), host: 'me', visibility: [], at: later };
		await act(host, id, 'edit', { draft });
		await expect.poll(() => ringsAt(id)).toBe(later - 24 * HOUR);
	});

	it('stay with the host of a game that repeats, and with nobody else', async () => {
		const [host, ann] = await Promise.all([person(), person()]);
		const id = await schedule(host, { repeats: 'week' });
		await act(ann, id, 'going', { going: true });
		for (const who of [host, ann]) await act(who, id, 'remind', { minutes: 60 });
		const { at } = await see(host, id);
		const due = await gameObject(id).dueReminders(at - HOUR);
		expect(due?.people.sort()).toEqual([host.id, ann.id].sort());
		expect(due?.next).toBe(at + SCHEDULE_OVER_AFTER_MS);
		const next = await gameObject(id).dueReminders(at + SCHEDULE_OVER_AFTER_MS);
		expect(next).toMatchObject({ people: [], next: at + 7 * 24 * HOUR - HOUR });
		expect((await gameObject(id).dueReminders(next!.next!))?.people).toEqual([host.id]);
	});
});

describe('a cancelled scheduled game', () => {
	it('says so to those who were going or waiting, and can no longer change', async () => {
		const { id, host, ann, cat, dev } = await fullGame();
		await act(cat, id, 'going', { going: true, wait: true });
		await act(ann, id, 'remind', { minutes: 60 });
		await act(host, id, 'cancel');
		expect(await mine(host)).toEqual([]);
		expect(await mine(ann)).toMatchObject([{ id, cancelled: true, remind: 0 }]);
		expect(await mine(cat)).toMatchObject([{ id, cancelled: true }]);
		expect(await see(host, id)).toMatchObject({ mine: false, cancelled: true });
		expect(await act(dev, id, 'going', { going: true, wait: true })).toMatchObject({ ok: false });
		expect(await act(ann, id, 'remind', { minutes: 60 })).toMatchObject({ ok: false });
		// Ann takes it off her list.
		await act(ann, id, 'going', { going: false });
		expect(await mine(ann)).toEqual([]);
	});

	it('is gone a week later, or at once with nobody to tell', async () => {
		const { id, host } = await fullGame();
		await act(host, id, 'cancel');
		const end = Date.now() + SCHEDULE_CANCELLED_MS;
		expect(await gameObject(id).get(Math.min(end, Date.now() + 47 * HOUR))).toBeDefined();
		expect(await gameObject(id).get(end + 1)).toBeUndefined();

		const alone = await schedule(host);
		await act(host, alone, 'cancel');
		expect((await host.get(`/api/scheduled/${alone}`)).status).toBe(404);
	});
});

const answer = (who: Person, id: string, given: 'maybe' | 'declined') =>
	act(who, id, 'answer', { answer: given });
const cohost = (by: Person, id: string, who: Person, on = true) =>
	act(by, id, 'cohost', { id: who.id, on });
const ids = (list: { id: string }[] | undefined) => list?.map((each) => each.id);

describe('Maybe and Can’t go', () => {
	it('give up a seat, which the next in line gets', async () => {
		const { id, ann, bob, cat, dev } = await fullGame();
		await act(cat, id, 'going', { going: true, wait: true });
		await answer(ann, id, 'maybe');
		await expect.poll(async () => (await see(cat, id)).role).toBe('going');
		expect(await see(ann, id)).toMatchObject({ role: 'maybe', going: 3 });
		// Who might come is for the same people as who is going.
		expect(ids((await see(bob, id)).maybe)).toEqual([ann.id]);
		expect((await see(dev, id)).maybe).toEqual([]);
		// Pressing Going on a full game leaves the answer; giving it up clears it.
		expect(await act(ann, id, 'going', { going: true })).toEqual({ ok: false, reason: 'full' });
		expect((await see(ann, id)).role).toBe('maybe');
		await act(ann, id, 'going', { going: false });
		expect(await see(bob, id)).toMatchObject({ maybe: [] });
		expect(await mine(ann)).toEqual([]);
	});

	it('names who can’t go only to those running it', async () => {
		const { id, host, ann, bob, dev } = await fullGame();
		await answer(ann, id, 'declined');
		expect(ids((await see(host, id)).declined)).toEqual([ann.id]);
		for (const who of [ann, bob, dev]) expect((await see(who, id)).declined).toBeUndefined();
		expect((await see(ann, id)).role).toBe('declined');
		// It leaves their own list, and no reminder is theirs to ask for.
		expect(await mine(ann)).toEqual([]);
		expect(await act(ann, id, 'remind', { minutes: 60 })).toMatchObject({ ok: false });
	});

	it('are in the account’s download, and gone when it is deleted', async () => {
		const { id, host, ann, bob } = await fullGame();
		await answer(ann, id, 'declined');
		await answer(bob, id, 'maybe');
		expect(await accountSchedule(testEnv, ann.id)).toMatchObject([{ id, role: 'declined' }]);
		expect(await accountSchedule(testEnv, bob.id)).toMatchObject([{ id, role: 'maybe' }]);
		await forgetSchedule(testEnv, ann.id);
		await forgetSchedule(testEnv, bob.id);
		const record = await gameObject(id).get(Date.now());
		expect(record).toMatchObject({ maybe: [], declined: [] });
		expect((await see(host, id)).declined).toEqual([]);
	});

	it('are not the host’s to give, and a public game’s Maybe is for 18 or over', async () => {
		const host = await person();
		await host.put('/api/account/adult', { adult: true });
		const id = await schedule(host, { visibility: ['public'] });
		expect(await answer(host, id, 'declined')).toMatchObject({ ok: false });
		const young = await person();
		await young.put('/api/account/adult', { adult: false });
		expect(await answer(young, id, 'maybe')).toEqual({ ok: false, reason: 'age' });
		expect(await answer(young, id, 'declined')).toMatchObject({ ok: true });
		expect((await young.post(`/api/scheduled/${id}/answer`, { answer: 'no' })).status).toBe(400);
	});
});

describe('a scheduled game’s co-hosts', () => {
	it('are picked by its poster from those going', async () => {
		const { id, host, ann, bob, dev } = await fullGame();
		expect(await cohost(ann, id, bob)).toMatchObject({ ok: false });
		expect(await cohost(host, id, dev)).toMatchObject({ ok: false });
		expect(await cohost(host, id, ann)).toMatchObject({ ok: true });
		await answer(bob, id, 'declined');
		expect(await see(ann, id)).toMatchObject({
			cohost: true,
			cohosts: [{ id: ann.id }],
			mine: false
		});
		expect(ids((await see(ann, id)).declined)).toEqual([bob.id]);
		// Only the poster cancels it or picks co-hosts.
		expect(await act(ann, id, 'cancel')).toMatchObject({ ok: false });
		expect(await cohost(ann, id, host, false)).toMatchObject({ ok: false });
	});

	it('change it, but never who can see it', async () => {
		const { id, host, ann, bob } = await fullGame();
		await cohost(host, id, ann);
		const view = await see(ann, id);
		const draft = { ...view, name: 'Friday town', host: 'needed', visibility: ['public'] };
		expect(await act(bob, id, 'edit', { draft })).toMatchObject({ ok: false });
		expect(await act(ann, id, 'edit', { draft })).toMatchObject({ ok: true });
		const after = await see(host, id);
		expect(after).toMatchObject({ name: 'Friday town', public: false, role: 'host' });
	});

	it('stop being one when they stop going, or say so', async () => {
		const { id, host, ann, bob } = await fullGame();
		await cohost(host, id, ann);
		await cohost(host, id, bob);
		await answer(ann, id, 'maybe');
		expect((await see(ann, id)).cohost).toBe(false);
		expect(await cohost(bob, id, bob, false)).toMatchObject({ ok: true });
		expect(await see(bob, id)).toMatchObject({ cohost: false, role: 'going', cohosts: [] });
	});

	it('may open the game, and host it from then', async () => {
		const { id, host, ann, bob } = await fullGame();
		expect(await act(bob, id, 'open', { room: '482913' })).toMatchObject({ ok: false });
		await cohost(host, id, ann);
		expect(await act(ann, id, 'open', { room: '482913' })).toMatchObject({ ok: true });
		expect(await see(ann, id)).toMatchObject({ role: 'host', open: true });
		// Once open, nobody else takes it over.
		expect(await act(host, id, 'open', { room: '482914' })).toMatchObject({ ok: false });
	});

	it('stay on a game that repeats, which asks everyone again', async () => {
		const [host, ann, bob] = await Promise.all([person(), person(), person()]);
		const id = await schedule(host, { repeats: 'week' });
		await act(ann, id, 'going', { going: true });
		await cohost(host, id, ann);
		await answer(bob, id, 'declined');
		const { at } = await see(host, id);
		const next = await gameObject(id).get(at + SCHEDULE_OVER_AFTER_MS);
		expect(next).toMatchObject({ cohosts: [ann.id], maybe: [], declined: [] });
		expect(next?.people.map((p) => p.id)).toEqual([host.id]);
		// Not among those going now, they are still shown, and the poster can remove them.
		expect(ids((await see(host, id)).cohosts)).toEqual([ann.id]);
		expect(await cohost(host, id, ann, false)).toMatchObject({ ok: true });
		expect((await see(ann, id)).cohost).toBe(false);
	});
});

describe('a game scheduled in a group', () => {
	const endpoint = (who: Person) => `https://fcm.googleapis.com/fcm/send/${who.id}`;
	const heard = async (who: Person) =>
		(await friendBook(testEnv, who.id).pushDevice(endpoint(who), 'groups')).pushedAt;
	/** A device that hears of the games in the account's groups. */
	async function device(who: Person) {
		const keys = {
			p256dh: btoa(String.fromCharCode(4, ...Array.from({ length: 64 }, (_, i) => i)))
				.replaceAll('+', '-')
				.replaceAll('/', '_')
				.replace(/=+$/, ''),
			auth: 'AAECAwQFBgcICQoLDA0ODw'
		};
		const address = { endpoint: endpoint(who), keys };
		await who.put('/api/friends/push', { on: true, kind: 'groups', address });
	}

	it('is told to the members who asked to hear of its games', async () => {
		const [poster, ann, bob] = await Promise.all([person(), person(), person()]);
		await groups(poster, 'create', { name: 'Regulars' });
		const list = (await (await poster.get('/api/friends/groups')).json()) as GroupsResponse;
		const { code } = list.groups[0];
		for (const who of [ann, bob]) {
			await device(who);
			await groups(who, 'join', { code });
			await groups(poster, 'approve', { code, id: who.id });
		}
		await groups(ann, 'notify', { code, notify: true });
		await schedule(poster, { visibility: [code] });
		await expect.poll(() => heard(ann)).toBeDefined();
		expect(await heard(bob)).toBeUndefined();
	});

	it('is not told between two who blocked each other, and only once a group', async () => {
		const [poster, ann, bob] = await Promise.all([person(), person(), person()]);
		await groups(poster, 'create', { name: 'Neighbours' });
		const list = (await (await poster.get('/api/friends/groups')).json()) as GroupsResponse;
		const { code } = list.groups[0];
		for (const who of [ann, bob]) {
			await device(who);
			await groups(who, 'join', { code });
			await groups(poster, 'approve', { code, id: who.id });
			await groups(who, 'notify', { code, notify: true });
		}
		const { username } = (await poster.session()).user!;
		const blocked = await ann.post('/api/friends/block', { username });
		expect(blocked.status).toBe(200);
		expect(await friendBook(testEnv, poster.id).apart()).toEqual([ann.id]);
		const id = await schedule(poster, { visibility: [code] });
		await expect.poll(() => heard(bob)).toBeDefined();
		expect(await heard(ann)).toBeUndefined();

		// Taken off the group and shown again, it isn't news.
		const first = await heard(bob);
		const view = { ...(await see(poster, id)), host: 'me' };
		await act(poster, id, 'edit', { draft: { ...view, visibility: [] } });
		await act(poster, id, 'edit', { draft: { ...view, visibility: [code] } });
		await new Promise((done) => setTimeout(done, 200));
		expect(await heard(bob)).toBe(first);
	});
});

describe('friends going', () => {
	it('are counted in a list, only for someone who may read the names', async () => {
		const { id, ann, cat } = await fullGame();
		const now = Date.now();
		const friendsWith = async (a: Person, b: Person) => {
			await friendBook(testEnv, a.id).befriend(b.id, now);
			await friendBook(testEnv, b.id).befriend(a.id, now);
		};
		await friendsWith(cat, ann);
		for (const who of [ann, cat]) await who.put('/api/account/adult', { adult: true });
		const open = await schedule(ann, { visibility: ['public'], name: 'Open night' });
		const listed = async (who: Person) =>
			((await (await who.get('/api/scheduled/public')).json()) as ScheduleList).games.find(
				(game) => game.id === open
			);
		await act(ann, open, 'going', { going: true });
		// A stranger to a public game reads only how many are going.
		expect(await listed(cat)).not.toHaveProperty('friends');
		await answer(cat, open, 'maybe');
		expect(await listed(cat)).toMatchObject({ friends: 1 });
		// A private game lists for those in it.
		await act(cat, id, 'answer', { answer: 'maybe' });
		expect((await mine(cat)).find((game) => game.id === id)).toMatchObject({ friends: 1 });
	});
});

describe('a list', () => {
	it('says where each game shows, naming only the groups the viewer is in', async () => {
		const [poster, stranger] = await Promise.all([person(), person()]);
		for (const who of [poster, stranger]) await who.put('/api/account/adult', { adult: true });
		await groups(poster, 'create', { name: 'Regulars' });
		const list = (await (await poster.get('/api/friends/groups')).json()) as GroupsResponse;
		const { code } = list.groups[0];
		const both = await schedule(poster, { visibility: ['public', code], tags: ['casual'] });
		const alone = await schedule(poster, { visibility: [] });
		const own = await mine(poster);
		expect(own.find((game) => game.id === both)).toMatchObject({
			shownIn: { public: true, groups: ['Regulars'] },
			tags: ['casual'],
			players: 'everyone'
		});
		expect(own.find((game) => game.id === alone)?.shownIn).toEqual({});
		const open = (await (await stranger.get('/api/scheduled/public')).json()) as ScheduleList;
		expect(open.games.find((game) => game.id === both)?.shownIn).toEqual({ public: true });
	});
});
