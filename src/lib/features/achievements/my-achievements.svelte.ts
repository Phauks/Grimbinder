/**
 * What this person has earned in each set in their Library, for the Achievements page and the
 * Profile. Worked out from the games this device keeps a record of each time it loads; nothing
 * earned is stored.
 */
import { takenPart, type TakenPart } from '#lib/core/achievements/index.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { playedGameList, playedPart } from '#lib/features/history/played-game-list.ts';
import { loadGameRecords } from '#lib/features/history/records.ts';
import { gameHere } from '#lib/features/workshop/game-item.ts';
import { achievementSets } from './achievement-sets.svelte.ts';
import { mySet } from './my-set.ts';

/** A game under the id its sets are counted by, whichever one its record was kept with. */
export const countedGame = (game: TakenPart): TakenPart => ({ ...game, game: gameHere(game.game) });

/** The games that count towards this person's achievements: those they ran and those they joined. */
export async function myGames(): Promise<TakenPart[]> {
	// Games run on this device: the record is the Storyteller's, with no seat of theirs.
	const told = (await loadGameRecords()).map((record) => takenPart(record));
	// Games they joined, here or on another of the account's devices.
	const joined = playedGameList.read().flatMap((played) => playedPart(played) ?? []);
	const ran = (gameId: string) => told.some((game) => game.gameId === gameId);
	return [...told, ...joined.filter((game) => !ran(game.gameId))].map(countedGame);
}

export class MyAchievements {
	#games = $state.raw<TakenPart[]>([]);
	#loaded = $state(false);
	readonly sets = $derived(achievementSets.counted.map((set) => mySet(set, this.#games)));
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
