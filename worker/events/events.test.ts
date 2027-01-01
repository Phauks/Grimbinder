import { expect, it } from 'vitest';
import {
	eventPicturePath,
	EVENTS_ADD_API,
	EVENTS_API,
	EVENTS_APPROVE_API,
	EVENTS_REMOVE_API,
	type EventsAnswer,
	type SavedEvent
} from '../../src/lib/core/events/events.ts';
import { ADMIN_LOG_API, type AdminLog } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { ADMIN_EMAIL, Device, SITE, signedIn, testEnv } from '../testing/client.ts';
import { deleteAccount } from '../account/delete.ts';
import { linkPreview } from '../link-preview.ts';
import { endOldEvents, putPicture, readEvents } from './store.ts';

const anyone = new Device();
const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC';
const year = new Date().getUTCFullYear() + 1;
const event = (name: string, more: object = {}) => ({
	name,
	about: 'Three days of games.',
	from: `${year}-07-09`,
	to: `${year}-07-11`,
	place: { venue: 'Town Hall', city: 'Springfield', country: 'us' },
	site: 'https://example.com/',
	links: [],
	pictures: [],
	...more
});

const read = async (answer: Response | Promise<Response>) =>
	(await (await answer).json()) as SavedEvent;
const seen = async (device: Device): Promise<EventsAnswer> => read(device.get(EVENTS_API));
const status = async (device: Device, path: string) => (await device.get(path)).status;

/** Signed in once, as codes are limited by the hour. */
let admins: ReturnType<typeof signedIn> | undefined;
const admin = () => (admins ??= signedIn(ADMIN_EMAIL));

it('waits for an admin, and the one who suggested it hears', async () => {
	const [boss, player, other] = await Promise.all([
		admin(),
		signedIn('event-player@example.com', 'eventful'),
		signedIn('event-other@example.com')
	]);
	expect((await anyone.post(EVENTS_API, event('No'))).status).toBe(401);
	const { saved: id, waiting } = await read(
		player.post(EVENTS_API, event('Dice Weekend', { logo: PNG }))
	);
	expect(waiting).toMatchObject([{ id: 'dice-weekend', name: 'Dice Weekend' }]);
	const logo = eventPicturePath(id, waiting[0].logo!);

	// Nobody else sees it, or its logo, and nobody but an admin lets it in.
	for (const someone of [anyone, other]) {
		expect(await seen(someone)).toEqual({ events: [], waiting: [] });
		expect(await status(someone, logo)).toBe(404);
	}
	expect((await other.post(EVENTS_REMOVE_API, { id })).status).toBe(404);
	expect((await player.post(EVENTS_ADD_API, { id })).status).toBe(404);
	expect(await status(player, logo)).toBe(200);
	expect((await seen(player)).waiting[0]).not.toHaveProperty('by');
	expect((await seen(boss)).waiting).toMatchObject([{ id, by: 'eventful' }]);
	const kept = (await (await player.get('/api/account/export')).json()) as {
		suggestedEvents: object[];
	};
	expect(kept.suggestedEvents).toMatchObject([{ id }]);

	// What an admin adds is what they looked at, not what it was changed to since.
	const [{ saved }] = (await seen(boss)).waiting;
	await player.post(EVENTS_API, event('Dice Weekend', { id, logo: PNG, about: 'Changed.' }));
	expect((await boss.post(EVENTS_ADD_API, { id })).status).toBe(409);
	expect((await boss.post(EVENTS_ADD_API, { id, saved })).status).toBe(409);
	expect((await seen(anyone)).events).toEqual([]);
	const [now] = (await seen(boss)).waiting;
	expect(now.about).toBe('Changed.');
	expect((await boss.post(EVENTS_ADD_API, { id, saved: now.saved })).status).toBe(200);
	const { events } = await seen(anyone);
	expect(events).toMatchObject([{ id, name: 'Dice Weekend' }]);
	expect(JSON.stringify(events)).not.toContain(player.id);
	const shown = await anyone.get(logo);
	expect([shown.status, shown.headers.get('Content-Type')]).toEqual([200, 'image/png']);
	expect((await player.session()).user?.notices).toMatchObject([
		{ event: 'Dice Weekend', added: id }
	]);
	const url = new URL(`${SITE}/events/${id}`);
	expect(await linkPreview(new Request(url), testEnv, url)).toMatchObject({
		title: 'Dice Weekend',
		description: `July 9, ${year} to July 11, ${year}\nTown Hall, Springfield, United States`
	});

	// It is the admins' from here, and its logo goes with it.
	expect((await player.post(EVENTS_REMOVE_API, { id })).status).toBe(404);
	await boss.post(EVENTS_REMOVE_API, { id });
	expect(await status(anyone, logo)).toBe(404);
	const { lines } = (await (await boss.post(ADMIN_LOG_API)).json()) as AdminLog;
	expect(lines.map(({ action }) => action)).toEqual(
		expect.arrayContaining(['event-added', 'event-removed'])
	);
});

it('goes back to its sender when an admin edits it, and is posted once they approve', async () => {
	const [boss, player, other] = await Promise.all([
		admin(),
		signedIn('event-edited@example.com', 'edited'),
		signedIn('event-edited-other@example.com')
	]);
	const { saved: id } = await read(player.post(EVENTS_API, event('Edited', { tickets: '$5' })));
	const waits = async (device: Device) => (await seen(device)).waiting.find((e) => e.id === id)!;
	const post = (device: Device, path: string, saved: number) => device.post(path, { id, saved });
	const first = await waits(player);
	// There's nothing of theirs to approve yet.
	expect((await post(player, EVENTS_APPROVE_API, first.saved)).status).toBe(404);

	await boss.post(EVENTS_API, event('Edited', { id, tickets: '$10', about: 'Two days.' }));
	const edited = await waits(player);
	expect(edited).toMatchObject({ tickets: '$10', edited: ['tickets', 'about'] });
	expect(await waits(boss)).toMatchObject({ by: 'edited', edited: ['tickets', 'about'] });
	expect((await player.session()).user?.notices).toMatchObject([{ event: 'Edited', edited: id }]);

	// Nobody posts it for them, the admin included, and not what was there before the edit.
	expect((await post(boss, EVENTS_ADD_API, edited.saved)).status).toBe(409);
	expect((await post(boss, EVENTS_APPROVE_API, edited.saved)).status).toBe(404);
	expect((await post(other, EVENTS_APPROVE_API, edited.saved)).status).toBe(404);
	expect((await post(player, EVENTS_APPROVE_API, edited.saved - 1)).status).toBe(409);
	expect((await seen(anyone)).events).toEqual([]);

	// Changed by them instead, it is the admins' to check again.
	await player.post(EVENTS_API, event('Edited', { id, tickets: '$8' }));
	expect(await waits(boss)).not.toHaveProperty('edited');
	await boss.post(EVENTS_API, event('Edited', { id, tickets: '$9' }));
	const again = await waits(player);
	expect(again.edited).toEqual(['tickets']);
	expect((await post(player, EVENTS_APPROVE_API, again.saved)).status).toBe(200);
	const { events } = await seen(anyone);
	expect(events).toMatchObject([{ id, tickets: '$9' }]);
	for (const kept of ['edited', 'by', 'suggested', 'saved']) {
		expect(events[0]).not.toHaveProperty(kept);
	}
	expect((await readEvents(testEnv.BUILD_FILES!))[0]).not.toHaveProperty('by');
	await boss.post(EVENTS_REMOVE_API, { id });
});

it('goes when it is declined, withdrawn, or its account is deleted', async () => {
	const [boss, player] = await Promise.all([admin(), signedIn('event-declined@example.com')]);
	const suggest = async (name: string) => (await read(player.post(EVENTS_API, event(name)))).saved;
	const waiting = async () => (await seen(player)).waiting.map(({ name }) => name);

	await boss.post(EVENTS_REMOVE_API, { id: await suggest('Declined') });
	expect((await player.session()).user?.notices).toMatchObject([{ event: 'Declined' }]);
	await player.post(EVENTS_REMOVE_API, { id: await suggest('Withdrawn') });
	expect(await waiting()).toEqual([]);
	await suggest('Left');
	expect(await waiting()).toEqual(['Left']);
	await deleteAccount(testEnv, new URL(SITE), player.id);
	expect((await seen(boss)).waiting).toEqual([]);
});

it('shows only pictures it was sent', async () => {
	const boss = await admin();
	const { saved, events } = await read(
		boss.post(EVENTS_API, event('Pictured', { pictures: [PNG] }))
	);
	const [hash] = events.find(({ id }) => id === saved)!.pictures;
	// Another event can't show it by its name alone.
	expect((await boss.post(EVENTS_API, event('Copy', { pictures: [hash] }))).status).toBe(400);
	const words = `data:image/png;base64,${btoa('<svg onload=1>')}`;
	expect((await boss.post(EVENTS_API, event('Fake', { logo: words }))).status).toBe(400);
	// Kept when it is changed, gone once it is left out.
	const change = (pictures: string[]) =>
		boss.post(EVENTS_API, event('Pictured', { id: saved, pictures }));
	expect((await change([hash])).status).toBe(200);
	expect(await status(anyone, eventPicturePath(saved, hash))).toBe(200);
	await change([]);
	expect(await status(anyone, eventPicturePath(saved, hash))).toBe(404);
	expect(await testEnv.BUILD_FILES!.head(`events/picture/${hash}`)).toBeNull();
	await boss.post(EVENTS_REMOVE_API, { id: saved });
});

it('goes in the nightly clean-up, pictures too', async () => {
	const boss = await admin();
	const player = await signedIn('event-old@example.com');
	const up = await read(boss.post(EVENTS_API, event('Up', { logo: PNG })));
	await player.post(EVENTS_API, event('Forgotten'));
	const logo = up.events.find(({ id }) => id === up.saved)!.logo!;
	const DAY_MS = 24 * 60 * 60 * 1000;
	const kept = async () => (await readEvents(testEnv.BUILD_FILES!)).map(({ name }) => name);
	const over = Date.UTC(year, 6, 14);
	// A suggestion nobody looked at goes first, unless the event comes sooner.
	await endOldEvents(testEnv.BUILD_FILES!, Math.min(Date.now() + 91 * DAY_MS, over - 3 * DAY_MS));
	expect(await kept()).toContain('Up');
	expect(await kept()).not.toContain('Forgotten');
	// A save that failed left this one; it goes a day later, and those on show stay.
	const left = 'e'.repeat(64);
	await putPicture(testEnv.BUILD_FILES!, left, { type: 'image/png', bytes: new Uint8Array(1) });
	const there = async (hash: string) =>
		(await testEnv.BUILD_FILES!.head(`events/picture/${hash}`)) !== null;
	await endOldEvents(testEnv.BUILD_FILES!, Date.now());
	expect(await there(left)).toBe(true);
	await endOldEvents(testEnv.BUILD_FILES!, Date.now() + 2 * DAY_MS);
	expect([await there(left), await there(logo)]).toEqual([false, true]);
	await endOldEvents(testEnv.BUILD_FILES!, over);
	expect(await kept()).toEqual([]);
	expect(await testEnv.BUILD_FILES!.head(`events/picture/${logo}`)).toBeNull();
});

it('takes changes only from the app', async () => {
	const boss = await admin();
	const from = await boss.post(EVENTS_API, event('Elsewhere'), { Origin: 'https://example.com' });
	expect(from.status).toBe(403);
	expect((await boss.post(EVENTS_API, { name: 'Only a name' })).status).toBe(400);
	expect(await status(anyone, `${EVENTS_API}/events.json`)).toBe(405);
});
