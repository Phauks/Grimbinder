/** Whether the Game designer has a table on it, or a game the app runs (plan M254). */
import type { GameWay } from '#lib/features/game-designer/table/PlayedChoice.svelte';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:table-maker:v1';
let table = $state(readStored(KEY) === true);
/** How the game designed instead is played, until the Game designer has taken it. */
let way: GameWay | undefined;

export const making = {
	get table(): boolean {
		return table;
	},
	set table(next: boolean) {
		table = next;
		writeStored(KEY, next || undefined);
	},
	/** Back to a game the app runs, played this way. */
	playAs(next: GameWay): void {
		way = next;
		making.table = false;
	},
	takeWay(): GameWay | undefined {
		const next = way;
		way = undefined;
		return next;
	}
};
