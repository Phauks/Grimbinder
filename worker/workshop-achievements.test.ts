import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	ACHIEVEMENT_COUNT_API,
	ACHIEVEMENT_STATS_API,
	type AchievementStats,
	type CountRequest,
	type Counted,
	MIN_SHARING
} from '../src/lib/core/workshop/workshop-achievements.ts';
import { itemPath } from '../src/lib/core/workshop/workshop.ts';
import { Device, signedIn, testEnv } from './testing/client.ts';
import { published } from './testing/publish.ts';

const FILE = {
	kind: 'achievements',
	format: 1,
	id: 'firsts',
	name: 'Firsts',
	game: 'botc',
	achievements: ['common', 'rare', 'none'].map((id) => ({
		id,
		name: id,
		check: { kind: 'gamesPlayed', count: 1 }
	}))
};

const store = () => testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));

const publishSet = (author: Device, extra: Record<string, unknown> = {}) =>
	published(author, { kind: 'achievements', name: 'Firsts', file: FILE, ...extra });

const stats = async (id: string, device = new Device()) =>
	(await (await device.post(ACHIEVEMENT_STATS_API, { items: [id] })).json()) as AchievementStats;

const count = async (device: Device, change: CountRequest) =>
	(await (await device.post(ACHIEVEMENT_COUNT_API, change)).json()) as Counted;

/** `n` accounts that share theirs: all have the common one, and the first the rare one too. */
async function share(id: string, n: number, name: string) {
	for (let i = 0; i < n; i++) {
		const sets = { [id]: i === 0 ? ['common', 'rare'] : ['common'] };
		await store().countAchievements(`${name}-${i}`, { count: 'start', sets }, Date.now());
	}
}

/** Tomorrow noon: never behind the real clock, which alarms go by (messages.test.ts). */
const FIRST_DAY = new Date().setUTCHours(36, 0, 0, 0);
const onDay = (day: number) =>
	vi.useFakeTimers({ toFake: ['Date'], now: FIRST_DAY + day * 24 * 60 * 60_000 });

afterEach(() => vi.useRealTimers());

describe('how many people have an achievement', () => {
	it(`shows once ${MIN_SHARING} people share theirs, worked out once a day`, async () => {
		onDay(0);
		const { id } = await publishSet(await signedIn('counted@example.com', 'Counted'));
		await share(id, MIN_SHARING - 1, 'first');
		expect((await stats(id)).shares).toEqual({});
		await share(id, MIN_SHARING, 'first');
		expect((await stats(id)).shares, 'not before the next day').toEqual({});

		onDay(1);
		const expected = {
			common: { percent: 95, end: 'over' },
			rare: { percent: 10 },
			none: { percent: 5, end: 'under' }
		};
		expect((await stats(id)).shares[id]).toEqual(expected);
		// Someone who stops goes at once, but the shares only move with the next day's.
		await store().countAchievements('first-0', { count: 'stop' }, Date.now());
		expect((await stats(id)).shares[id]).toEqual(expected);
		onDay(2);
		expect((await stats(id)).shares).toEqual({});
	});

	it('counts only an account that turned it on, and deletes its part as it turns it off', async () => {
		const { id } = await publishSet(await signedIn('chooser@example.com', 'Chooser'));
		const player = await signedIn('chosen@example.com');
		const has = async () => (await store().written(player.id)).countedAchievements;
		const sets = { [id]: ['common'] };
		expect(await count(player, { count: 'update', sets })).toEqual({ since: null });
		expect(await has()).toEqual({ since: null, sets: {} });

		const { since } = await count(player, { count: 'start', sets });
		expect(since).toBeGreaterThan(0);
		expect((await stats(id, player)).since).toBe(since);
		expect((await stats(id)).since).toBeNull();
		expect(await has()).toEqual({ since, sets });
		// Another device of theirs, with fewer of their games, takes nothing away.
		await count(player, { count: 'update', sets: { [id]: ['rare'] } });
		expect((await has()).sets[id]).toEqual(['common', 'rare']);
		// A set that left the Library leaves its count.
		await count(player, { count: 'update', sets: {} });
		expect(await has()).toEqual({ since, sets: {} });

		await count(player, { count: 'update', sets });
		expect(await count(player, { count: 'stop' })).toEqual({ since: null });
		expect(await has()).toEqual({ since: null, sets: {} });
	});

	it('needs an account to be counted, and refuses what isn’t a list of achievements', async () => {
		const start = { count: 'start', sets: {} };
		expect((await new Device().post(ACHIEVEMENT_COUNT_API, start)).status).toBe(401);
		const player = await signedIn('refused@example.com');
		for (const bad of [{}, { count: 'start' }, { count: 'start', sets: { x: ['Not An Id'] } }]) {
			expect((await player.post(ACHIEVEMENT_COUNT_API, bad)).status).toBe(400);
		}
		expect((await player.post(ACHIEVEMENT_STATS_API, { items: 'all' })).status).toBe(400);
	});

	it('counts nobody for a set shared privately, taken down, or of another kind', async () => {
		onDay(10);
		const author = await signedIn('private@example.com', 'Private');
		const player = await signedIn('counts@example.com');
		const counted = async () =>
			Object.keys((await store().written(player.id)).countedAchievements.sets);
		const linked = await publishSet(author, { access: 'link' });
		const script = await published(author);
		const open = await publishSet(author);
		const gone = await publishSet(author);
		await count(player, {
			count: 'start',
			sets: { [linked.id]: [], [script.id]: [], [open.id]: [], [gone.id]: [] }
		});
		expect((await counted()).sort()).toEqual([open.id, gone.id].sort());

		expect((await author.post(itemPath(gone.id, 'remove'))).status).toBe(200);
		expect(await counted()).toEqual([open.id]);
		await share(open.id, MIN_SHARING, 'private');
		expect((await stats(open.id)).shares[open.id]).toBeDefined();
		expect((await author.post(itemPath(open.id, 'share'), { access: 'link' })).status).toBe(200);
		expect(await counted()).toEqual([]);
		expect((await stats(open.id)).shares).toEqual({});
	});

	it('forgets a deleted account', async () => {
		const { id } = await publishSet(await signedIn('stays@example.com', 'Stays'));
		const player = await signedIn('goes@example.com');
		await count(player, { count: 'start', sets: { [id]: ['common'] } });
		expect((await player.delete('/api/account')).status).toBe(200);
		expect((await store().written(player.id)).countedAchievements).toEqual({
			since: null,
			sets: {}
		});
	});
});
