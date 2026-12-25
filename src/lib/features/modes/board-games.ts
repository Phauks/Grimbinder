/**
 * The games on the board this device has, for the drop-downs that choose one. Apart from
 * `game-names.ts`, which knows the table games too, so Join doesn't download them all.
 */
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

/** Those games as a drop-down's options. */
export const boardGameOptions = (): { value: string; label: string }[] =>
	boardGames().map((game) => ({ value: game.id, label: game.name }));
