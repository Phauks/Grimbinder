/**
 * The games on the board this device has, for the drop-downs that choose one. Apart from
 * `game-names.ts`, which knows the table games too, so Join doesn't download them all.
 */
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import { libraryGames } from '#lib/core/data/ruleset/moved-games.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
// Puts the Library's games where `libraryGames` finds them.
import './custom-games.svelte.ts';

/** Every game on the board this device has: the app's own, then the Library's. */
export const boardGames = (): Ruleset[] => [
	...ALL_RULESETS,
	...libraryGames().map((game) => game.ruleset)
];

/** Those games as a drop-down's options, the first game first, there before its file loads. */
export function boardGameOptions(): { value: string; label: string }[] {
	const options = boardGames().map((game) => ({ value: game.id, label: game.name }));
	const first = options.find((o) => o.value === FIRST_GAME.id);
	return [
		first ?? { value: FIRST_GAME.id, label: FIRST_GAME.name },
		...options.filter((o) => o.value !== FIRST_GAME.id)
	];
}
