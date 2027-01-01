import { describe, expect, it } from 'vitest';
import {
	SCHEDULE_OVER_AFTER_MS,
	type ScheduleChange,
	type ScheduleView
} from '../src/lib/core/schedule/schedule.ts';
import type { GroupsResponse } from '../src/lib/core/protocol/groups/groups-protocol.ts';
import { Device, signedIn, testEnv } from './testing/client.ts';

/** Who sees a scheduled game's place and its people, through the real routes. */
const PLACE = 'The back room';
const DAY = 24 * 60 * 60 * 1000;
type Person = Device & { id: string };

let people = 0;
async function person(): Promise<Person> {
	const name = `place-${++people}`;
	const made = await signedIn(`${name}@example.com`, name);
	await made.put('/api/account/adult', { adult: true });
	return made;
}
const act = async (who: Device, id: string, action: string, body: object = {}) =>
	(await (await who.post(`/api/scheduled/${id}/${action}`, body)).json()) as ScheduleChange;
const see = async (who: Device, id: string) =>
	(await (await who.get(`/api/scheduled/${id}`)).json()) as ScheduleView;

const draft = (change: object = {}) => ({
	name: 'Thursday town',
	games: ['botc'],
	host: 'me',
	about: '',
	tags: [],
	at: Date.now() + 2 * DAY,
	repeats: 'never',
	seats: 3,
	location: 'person',
	place: PLACE,
	visibility: [] as string[],
	...change
});
async function schedule(poster: Device, change: object = {}): Promise<string> {
	const made = (await (
		await poster.post('/api/scheduled', { draft: draft(change) })
	).json()) as ScheduleChange;
	if (!made.ok) throw new Error(made.reason);
	return made.id;
}
const PUBLIC = { visibility: ['public'] };

describe('a public game', () => {
	it('gives someone not going neither its place nor its people', async () => {
		const [poster, ann, bob] = await Promise.all([person(), person(), person()]);
		const id = await schedule(poster, PUBLIC);
		await act(bob, id, 'going', { going: true });
		for (const who of [new Device(), ann]) {
			const answer = await (await who.get(`/api/scheduled/${id}`)).text();
			expect(answer).not.toContain(PLACE);
			expect(answer).not.toContain(bob.id);
			expect(JSON.parse(answer)).toMatchObject({
				going: 2,
				host: { id: poster.id },
				people: [],
				peopleHidden: true,
				placeHidden: true
			});
		}
	});

	it('gives its place to the people going whom its poster picked', async () => {
		const [poster, ann, bob] = await Promise.all([person(), person(), person()]);
		const id = await schedule(poster, PUBLIC);
		for (const who of [ann, bob]) await act(who, id, 'going', { going: true });
		expect(await see(ann, id)).toMatchObject({ place: '', placeHidden: true });
		expect((await see(ann, id)).people).toHaveLength(3);

		expect(await act(ann, id, 'place', { account: ann.id, on: true })).toMatchObject({ ok: false });
		expect(await act(poster, id, 'place', { account: ann.id, on: true })).toMatchObject({
			ok: true
		});
		expect((await see(ann, id)).place).toBe(PLACE);
		expect(await see(ann, id)).not.toHaveProperty('placeHidden');
		expect((await see(bob, id)).place).toBe('');
		// Only its poster is told who sees it.
		const picked = (view: ScheduleView) => view.people.filter((p) => p.seesPlace).map((p) => p.id);
		expect(await see(poster, id)).toMatchObject({ picksPlace: true, place: PLACE });
		expect(picked(await see(poster, id))).toEqual([ann.id]);
		expect(JSON.stringify(await see(bob, id))).not.toContain('seesPlace');

		await act(poster, id, 'place', { account: ann.id, on: false });
		expect((await see(ann, id)).place).toBe('');
		// Leaving gives it up, so coming back asks again.
		await act(poster, id, 'place', { account: ann.id, on: true });
		await act(ann, id, 'going', { going: false });
		await act(ann, id, 'going', { going: true });
		expect((await see(ann, id)).place).toBe('');
	});

	it('picks only people going', async () => {
		const [poster, ann] = await Promise.all([person(), person()]);
		const id = await schedule(poster, PUBLIC);
		expect(await act(poster, id, 'place', { account: ann.id, on: true })).toMatchObject({
			ok: false
		});
		await act(ann, id, 'going', { going: true });
		expect((await see(ann, id)).place).toBe('');
	});

	it('asks its poster about someone who took the host’s place too', async () => {
		const [poster, ann] = await Promise.all([person(), person()]);
		const id = await schedule(poster, { ...PUBLIC, host: 'needed' });
		expect((await see(poster, id)).place).toBe(PLACE);
		await act(ann, id, 'host', { host: true });
		expect(await see(ann, id)).toMatchObject({ role: 'host', place: '', placeHidden: true });
	});

	it('forgets whom its poster picked once its date is over', async () => {
		const [poster, ann] = await Promise.all([person(), person()]);
		const id = await schedule(poster, { ...PUBLIC, repeats: 'week' });
		await act(ann, id, 'going', { going: true });
		await act(poster, id, 'place', { account: ann.id, on: true });
		const { at } = await see(poster, id);
		const game = testEnv.SCHEDULED_GAMES.get(testEnv.SCHEDULED_GAMES.idFromName(id));
		expect((await game.get(at))?.shown).toEqual([ann.id]);
		expect(await game.get(at + SCHEDULE_OVER_AFTER_MS)).toMatchObject({ shown: [] });
	});

	it('still asks its poster once it is no longer public, or cancelled', async () => {
		const [poster, ann, bob] = await Promise.all([person(), person(), person()]);
		const id = await schedule(poster, PUBLIC);
		for (const who of [ann, bob]) await act(who, id, 'going', { going: true });
		await act(poster, id, 'place', { account: bob.id, on: true });
		await act(poster, id, 'edit', { draft: draft() });
		expect((await see(ann, id)).place).toBe('');
		expect((await see(bob, id)).place).toBe(PLACE);
		await act(poster, id, 'cancel');
		expect((await see(ann, id)).place).toBe('');
	});
});

describe('a game shared by its link', () => {
	it('gives its place and people to whoever is going', async () => {
		const [poster, ann, bob] = await Promise.all([person(), person(), person()]);
		const id = await schedule(poster);
		const before = await see(ann, id);
		expect(before).toMatchObject({ place: '', placeHidden: true, people: [], peopleHidden: true });
		expect(before).not.toHaveProperty('picksPlace');
		await act(ann, id, 'going', { going: true });
		expect(await see(ann, id)).toMatchObject({ place: PLACE, going: 2 });
		expect((await see(ann, id)).people).toHaveLength(2);
		// Waiting for a seat isn't going yet.
		await act(poster, id, 'edit', { draft: draft({ seats: 3 }) });
		await act(await person(), id, 'going', { going: true });
		await act(bob, id, 'going', { going: true, wait: true });
		expect(await see(bob, id)).toMatchObject({ role: 'waiting', place: '', placeHidden: true });
		expect((await see(bob, id)).people).toHaveLength(3);
	});

	it('hides nothing when no place was given', async () => {
		const id = await schedule(await person(), { place: '' });
		expect(await see(new Device(), id)).not.toHaveProperty('placeHidden');
	});
});

describe('a game shown in a group', () => {
	it('names its people to the group’s members, and gives its place to those going', async () => {
		const [poster, ann, bob] = await Promise.all([person(), person(), person()]);
		const groups = async (who: Device, action: string, body: object) =>
			who.post(`/api/friends/groups/${action}`, body);
		await groups(poster, 'create', { name: 'Regulars' });
		const list = (await (await poster.get('/api/friends/groups')).json()) as GroupsResponse;
		const { code } = list.groups[0];
		await groups(ann, 'join', { code });
		await groups(poster, 'approve', { code, id: ann.id });
		const id = await schedule(poster, { visibility: [code] });
		expect(await see(ann, id)).toMatchObject({
			people: [{ id: poster.id }],
			place: '',
			placeHidden: true
		});
		expect(await see(bob, id)).toMatchObject({ people: [], peopleHidden: true });
		await act(ann, id, 'going', { going: true });
		expect((await see(ann, id)).place).toBe(PLACE);
	});
});

describe('a public game’s other answers', () => {
	it('show no names to a stranger who says can’t go, or to anyone signed out', async () => {
		const [poster, ann, bob, cat] = await Promise.all([person(), person(), person(), person()]);
		const id = await schedule(poster, PUBLIC);
		await act(bob, id, 'going', { going: true });
		await act(poster, id, 'cohost', { id: bob.id, on: true });
		await act(cat, id, 'answer', { answer: 'maybe' });
		await act(ann, id, 'answer', { answer: 'declined' });
		for (const who of [ann, new Device()]) {
			const answer = await (await who.get(`/api/scheduled/${id}`)).text();
			expect(answer).not.toContain(bob.id);
			expect(answer).not.toContain(cat.id);
			expect(JSON.parse(answer)).toMatchObject({
				people: [],
				maybe: [],
				cohosts: [],
				peopleHidden: true
			});
		}
		// Might go counts: their own name is there for the others to see.
		expect((await see(cat, id)).people).toHaveLength(2);
		expect((await see(bob, id)).maybe.map((p) => p.id)).toEqual([cat.id]);
	});

	it('lose sight of the place with the seat', async () => {
		const [poster, ann] = await Promise.all([person(), person()]);
		const id = await schedule(poster, PUBLIC);
		await act(ann, id, 'going', { going: true });
		await act(poster, id, 'place', { account: ann.id, on: true });
		await act(ann, id, 'answer', { answer: 'maybe' });
		await act(ann, id, 'going', { going: true });
		expect(await see(ann, id)).toMatchObject({ place: '', placeHidden: true });
	});

	it('leave a place a co-host isn’t told as it was', async () => {
		const [poster, ann] = await Promise.all([person(), person()]);
		const id = await schedule(poster, PUBLIC);
		await act(ann, id, 'going', { going: true });
		await act(poster, id, 'cohost', { id: ann.id, on: true });
		const view = await see(ann, id);
		expect(view).toMatchObject({ cohost: true, place: '', placeHidden: true });
		const changed = draft({ ...PUBLIC, name: 'Friday town', place: '', at: view.at });
		expect(await act(ann, id, 'edit', { draft: changed })).toMatchObject({ ok: true });
		expect(await see(poster, id)).toMatchObject({ name: 'Friday town', place: PLACE });
	});
});
