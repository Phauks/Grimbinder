/**
 * What this person has earned in each set in their Library, for the Achievements page and the
 * Profile. Worked out from the games this device keeps a record of each time it loads; nothing
 * earned is stored.
 */
import type { TakenPart } from '#lib/core/achievements/index.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { loadGameRecords } from '#lib/features/history/records.ts';
import { achievementSets } from './achievement-sets.svelte.ts';
import { mySet } from './my-set.ts';

/** The games that count towards this person's achievements. */
export async function myGames(): Promise<TakenPart[]> {
	// Games run on this device: the record is the Storyteller's, with no seat of theirs.
	return (await loadGameRecords()).map((record) => ({ record }));
}

export class MyAchievements {
	#games = $state.raw<TakenPart[]>([]);
	#loaded = $state(false);
	readonly sets = $derived(achievementSets.list.map((set) => mySet(set, this.#games)));
	readonly earned = $derived(this.sets.reduce((sum, set) => sum + set.earned, 0));
	readonly total = $derived(this.sets.reduce((sum, set) => sum + set.achievements.length, 0));

	/** Whether the games have been read, so what isn't earned really isn't. */
	get loaded(): boolean {
		return this.#loaded;
	}

	load(): void {
		myGames()
			.then((games) => {
				this.#games = games;
				this.#loaded = true;
			})
			.catch((e: unknown) => reportError(e, { area: 'history' }));
	}
}
