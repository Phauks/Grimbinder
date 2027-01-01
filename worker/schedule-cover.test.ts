import { describe, expect, it } from 'vitest';
import { PICTURE_ASK_API } from '../src/lib/core/protocol/pictures/picture-check.ts';
import { ADMIN_LOG_API, type AdminLog } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	scheduleCoverPath,
	type ScheduleChange,
	type ScheduleView
} from '../src/lib/core/schedule/schedule.ts';
import { accountSchedule, forgetSchedule } from './schedule-routes.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from './testing/client.ts';
import { HELD_MARK } from './testing/picture-checker.ts';

/** A scheduled game's cover picture (plan M240), through the real routes. */
const DAY = 24 * 60 * 60 * 1000;
type Person = Device & { id: string };

const png = (rest: string) =>
	Uint8Array.from(`\x89PNG\r\n\x1a\n${rest}`, (letter) => letter.charCodeAt(0));
const dataUrl = (bytes: Uint8Array) =>
	`data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`;

let people = 0;
async function person(): Promise<Person> {
	const name = `cover-${++people}`;
	const made = await signedIn(`${name}@example.com`, name);
	await made.put('/api/account/adult', { adult: true });
	return made;
}
const act = async (who: Device, id: string, action: string, body: object = {}) =>
	(await (await who.post(`/api/scheduled/${id}/${action}`, body)).json()) as ScheduleChange;
const see = async (who: Device, id: string) =>
	(await (await who.get(`/api/scheduled/${id}`)).json()) as ScheduleView;

async function schedule(poster: Device): Promise<string> {
	const draft = {
		name: 'Thursday town',
		games: ['botc'],
		host: 'me',
		about: '',
		tags: [],
		at: Date.now() + 2 * DAY,
		repeats: 'never',
		seats: 8,
		location: 'online',
		place: '',
		visibility: []
	};
	const made = (await (await poster.post('/api/scheduled', { draft })).json()) as ScheduleChange;
	if (!made.ok) throw new Error(made.reason);
	return made.id;
}

const add = (who: Device, id: string, bytes: Uint8Array) =>
	act(who, id, 'cover', { picture: dataUrl(bytes) });
const fetched = async (who: Device, id: string, hash: string) =>
	who.get(scheduleCoverPath(id, hash));

describe('a scheduled game’s cover picture', () => {
	it('is its poster’s to add, and shows to anyone with the link once it passes', async () => {
		const [poster, ann] = await Promise.all([person(), person()]);
		const id = await schedule(poster);
		expect(await add(ann, id, png('ann'))).toMatchObject({ ok: false });
		expect(await add(poster, id, png('fine'))).toMatchObject({ ok: true });
		const guest = new Device();
		const { cover } = await see(guest, id);
		expect(cover).toMatch(/^[0-9a-f]{64}$/);
		const picture = await fetched(guest, id, cover!);
		expect(picture.status).toBe(200);
		expect(picture.headers.get('Content-Type')).toBe('image/png');
		expect(picture.headers.get('Cache-Control')).toBe('public, max-age=86400');
		expect(new Uint8Array(await picture.arrayBuffer())).toEqual(png('fine'));

		// Taken out, it is gone from its address too.
		expect(await act(poster, id, 'cover', { picture: null })).toMatchObject({ ok: true });
		expect(await see(guest, id)).not.toHaveProperty('cover');
		expect((await fetched(guest, id, cover!)).status).toBe(404);
	});

	it('that did not pass is seen by nobody but its poster', async () => {
		const [poster, ann] = await Promise.all([person(), person()]);
		const id = await schedule(poster);
		const bytes = png(`held: ${HELD_MARK}`);
		expect(await add(poster, id, bytes)).toMatchObject({ ok: true });
		await poster.fetch(PICTURE_ASK_API, {
			method: 'POST',
			raw: bytes,
			headers: { 'Content-Type': 'image/png' }
		});
		const theirs = await see(poster, id);
		expect(theirs).toMatchObject({ coverHeld: true });
		expect((await fetched(poster, id, theirs.cover!)).status).toBe(200);
		for (const who of [ann, new Device()]) {
			expect(await see(who, id)).not.toHaveProperty('cover');
			expect((await fetched(who, id, theirs.cover!)).status).toBe(404);
		}
	});

	it('goes when the game is cancelled or its poster’s account is', async () => {
		const [poster, other] = await Promise.all([person(), person()]);
		const cancelled = await schedule(poster);
		await add(poster, cancelled, png('cancelled'));
		const { cover } = await see(poster, cancelled);
		await act(poster, cancelled, 'cancel');
		expect((await fetched(poster, cancelled, cover!)).status).toBe(404);

		const left = await schedule(other);
		await add(other, left, png('left'));
		const kept = (await see(other, left)).cover!;
		expect(await accountSchedule(testEnv, other.id)).toMatchObject([
			{ picture: dataUrl(png('left')) }
		]);
		await forgetSchedule(testEnv, other.id);
		expect((await fetched(new Device(), left, kept)).status).toBe(404);
	});

	it('may be taken out by an admin, who is logged, and its poster told', async () => {
		const poster = await person();
		const id = await schedule(poster);
		await add(poster, id, png('admin'));
		const boss = await signedIn(ADMIN_EMAIL);
		expect(await see(boss, id)).toMatchObject({ admin: true });
		expect(await see(poster, id)).not.toHaveProperty('admin');
		expect(await act(boss, id, 'cover', { picture: null })).toMatchObject({ ok: true });
		expect(await see(poster, id)).not.toHaveProperty('cover');
		expect((await poster.session()).user?.notices).toMatchObject([{ picture: 'removed' }]);
		const { lines } = (await (await boss.post(ADMIN_LOG_API)).json()) as AdminLog;
		expect(lines[0]).toMatchObject({
			action: 'game-picture-removed',
			account: poster.id
		});
	});
});
