import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
	SCHEDULE_CANCELLED_MS,
	SCHEDULE_OVER_AFTER_MS,
	type ScheduleChange,
	type ScheduleList,
	type ScheduleView
} from '../src/lib/core/schedule/schedule.ts';
import { signedIn, testEnv, type Device } from './testing/client.ts';

/** Scheduled games' waiting list, reminders and cancelling (plan M171), through the real routes. */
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
