/**
 * The two games of a converter as this device knows them: one it has to play, or
 * one a page read from the Workshop (Trevor, 2026-12-25: "click into both character types").
 */
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { targetOfFile, type TargetGame } from '#lib/core/converters/convert-script.ts';
import type { Character } from '#lib/core/data/index.ts';
import { contentCharacter } from '#lib/core/modes/game-contents.ts';
import { gameFileRuleset } from '#lib/core/modes/games.ts';
import type { GameFile } from '#lib/core/modes/types.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';

const fileOf = (id: string | undefined, read: readonly GameFile[]): GameFile | undefined =>
	customGames.playable.find((g) => g.id === id) ?? read.find((g) => g.id === id);

/** A game's characters by id; empty when this device doesn't have it. */
export function charactersOf(
	id: string | undefined,
	read: readonly GameFile[] = []
): ReadonlyMap<string, Character> {
	return new Map(
		(fileOf(id, read)?.characters ?? []).map((c) => [
			c.id as string,
			{ ...contentCharacter(c), game: id }
		])
	);
}

/** The game with this id, for its own words in a character's details. */
export function rulesetOfGame(id: string, read: readonly GameFile[] = []): Ruleset | undefined {
	const file = fileOf(id, read);
	return rulesetById(id) ?? (file && gameFileRuleset(file));
}

/** The game to convert to, when this device has it. */
export function targetGame({ id }: { id?: string }): TargetGame | undefined {
	const file = fileOf(id, []);
	return file && targetOfFile(file);
}
