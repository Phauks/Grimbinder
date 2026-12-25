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

export class MyAchievements {
	#games = $state.raw<TakenPart[]>([]);
	readonly sets = $derived(achievementSets.list.map((set) => mySet(set, this.#games)));
	readonly earned = $derived(this.sets.reduce((sum, set) => sum + set.earned, 0));
	readonly total = $derived(this.sets.reduce((sum, set) => sum + set.achievements.length, 0));

	load(): void {
		loadGameRecords()
			// Games run on this device: the record is the Storyteller's, with no seat of theirs.
			.then((records) => (this.#games = records.map((record) => ({ record }))))
			.catch((e: unknown) => reportError(e, { area: 'history' }));
	}
}
