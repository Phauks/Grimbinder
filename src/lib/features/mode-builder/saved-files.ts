import {
	GAME_MODES,
	type AnyGameFile,
	type GameMode,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
import { builtInRules, customRules } from '#lib/features/modes/custom-rules.svelte.ts';

/** What the Game designer opens and saves: a game, a game mode or a special rule. */
export type DesignerFile = GameMode | SpecialRule | AnyGameFile;

/** This device's own games, modes and rules. */
export const ownFiles = (): DesignerFile[] => [
	...customGames.all,
	...customModes.list,
	...customRules.list
];

export const isOwn = (file: DesignerFile) => ownFiles().includes(file);

/** Every game, mode and rule: this device's own to edit, built-in ones to start a copy from. */
export const openableFiles = (): DesignerFile[] => [
	...ownFiles(),
	...GAME_MODES,
	...builtInRules()
];

/** Whichever kind it is. */
export function removeSaved(id: string) {
	customModes.remove(id);
	customRules.remove(id);
	customGames.remove(id);
}
