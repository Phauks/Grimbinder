/**
 * How many people have each achievement (Trevor, 2026-12-24: "Allow global stats based upon ppl
 * who have achievements"), and whether this account is counted
 * (src/lib/core/workshop/workshop-achievements.ts). What it has is worked out on this device and
 * sent only once "Count my achievements" is on. A set that isn't from the Workshop has no shares.
 */
import {
	ACHIEVEMENT_COUNT_API,
	ACHIEVEMENT_STATS_API,
	type AchievementStats,
	type Counted,
	type CountedSets,
	type CountRequest,
	type Share
} from '#lib/core/workshop/workshop-achievements.ts';
import { call } from '#lib/features/account/account-api.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { achievementsKey } from '#lib/features/library/library-items.ts';
import { downloads, published } from '#lib/features/workshop/workshop-downloads.svelte.ts';
import { achievementSets } from './achievement-sets.svelte.ts';
import { myGames } from './my-achievements.svelte.ts';
import { mySet, type MySet } from './my-set.ts';

/** The Workshop item a set in the Library came from, or was published as from here. */
export function itemOfSet(setId: string): string | undefined {
	const downloaded = Object.entries(downloads.all).find(
		([, entry]) => entry.kind === 'achievements' && entry.ref === setId
	);
	return downloaded?.[0] ?? published.get(achievementsKey(setId));
}

const askStats = (items: string[]) =>
	call<AchievementStats>(ACHIEVEMENT_STATS_API, 'POST', { items });

const sendCount = (request: CountRequest) =>
	call<Counted>(ACHIEVEMENT_COUNT_API, 'POST', { ...request });

/** What this person has earned in each set from the Workshop, by its item. */
function countedSets(sets: readonly MySet[]): CountedSets {
	return Object.fromEntries(
		sets.flatMap(({ set, achievements }) => {
			const item = itemOfSet(set.id);
			const got = achievements.filter((a) => a.at !== undefined).map((a) => a.achievement.id);
			return item ? [[item, got]] : [];
		})
	);
}

export class ShareCounts {
	#shares = $state.raw<AchievementStats['shares']>({});
	#since = $state<number | null>(null);
	/** What the account was last counted with from here, so the same isn't sent twice. */
	#sent = '';

	/** Whether this account is counted. */
	get on(): boolean {
		return this.#since !== null;
	}

	/** The share of people who have an achievement; none while too few share theirs. */
	of(setId: string, achievementId: string): Share | undefined {
		const item = itemOfSet(setId);
		return item === undefined ? undefined : this.#shares[item]?.[achievementId];
	}

	/** Asks for the shares of these Workshop items, and whether the account is counted. */
	async load(items: string[]): Promise<void> {
		// Offline, the page shows no shares; nothing else on it needs them.
		const stats = await askStats(items).catch(() => undefined);
		if (!stats) return;
		this.#shares = stats.shares;
		this.#since = stats.since;
	}

	/** Turns counting on with what this person has, or off, which deletes it from the server. */
	async turn(on: boolean, sets: readonly MySet[]): Promise<void> {
		const counted = countedSets(sets);
		const answer = await sendCount(on ? { count: 'start', sets: counted } : { count: 'stop' });
		this.#since = answer.since;
		this.#sent = on ? JSON.stringify(counted) : '';
	}

	/** Brings what a counted account has up to date. */
	async update(sets: readonly MySet[]): Promise<void> {
		const counted = countedSets(sets);
		const text = JSON.stringify(counted);
		if (!this.on || text === this.#sent) return;
		this.#sent = text;
		const answer = await sendCount({ count: 'update', sets: counted }).catch(() => undefined);
		// Turned off on another device meanwhile.
		if (answer) this.#since = answer.since;
		else this.#sent = '';
	}
}

/**
 * Brings what the account is counted with up to date away from the Achievements page, which does
 * it itself: a game earned something, or a set left the Library. Nothing is sent for an account
 * that isn't counted. Offline, the page does it the next time it opens.
 */
export async function recount(): Promise<void> {
	if (account.status !== 'signed-in') return;
	try {
		if ((await askStats([])).since === null) return;
		const games = await myGames();
		const sets = achievementSets.counted.map((set) => mySet(set, games));
		await sendCount({ count: 'update', sets: countedSets(sets) });
	} catch {
		// As above.
	}
}

/** Deletes a set from the Library, and from what a counted account is counted with. */
export async function removeSet(id: string): Promise<void> {
	const fromWorkshop = itemOfSet(id) !== undefined;
	achievementSets.remove(id);
	if (fromWorkshop) await recount();
}
