/**
 * A game, game mode or special rule file from someone else (pasted, uploaded or opened from a link),
 * checked as every shared file is (`checkSharedFile`, Trevor 2026-12-17: shared files are data,
 * never code) and then kept on this device with the custom games, modes or rules.
 */
import type { GameData } from '#lib/core/data/game-data.ts';
import type { AnyGameFile, GameMode, SpecialRule } from '#lib/core/modes/index.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { customGames } from './custom-games.svelte.ts';
import { customModes } from './custom-modes.svelte.ts';
import { customRules } from './custom-rules.svelte.ts';

export type AddedModeFile =
	| { ok: true; mode: GameMode }
	| { ok: true; rule: SpecialRule }
	| { ok: true; game: AnyGameFile }
	| { ok: false; issues: string[] };

export function addSharedModeFile(
	value: unknown,
	kind: 'game' | 'game-mode' | 'special-rule',
	data: GameData
): AddedModeFile {
	const known = new Set(data.characters.map((c) => c.id));
	const check = checkSharedFile(kind, value, data, known);
	if (!check.ok) return check;
	if (kind === 'game') return customGames.add(check.file, known);
	return kind === 'special-rule'
		? customRules.add(check.file, known)
		: customModes.add(JSON.stringify(check.file), known);
}
