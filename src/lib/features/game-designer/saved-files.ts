import type { AnyGameFile, GameMode, SpecialRule } from '#lib/core/modes/index.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';

/** Every game, mode and rule saved on this device, which the Game designer opens and saves. */
export const savedFiles = (): (GameMode | SpecialRule | AnyGameFile)[] => [
	...customGames.all,
	...customModes.list,
	...customRules.list
];
