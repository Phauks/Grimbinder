import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { choiceLabel, type VoteChoice } from '#lib/core/sync/vote-choice.ts';
import { gameOptions } from '#lib/features/modes/game-choice.ts';
import { tableGame } from '#lib/features/modes/table-games.ts';

/** The names a ballot choice's parts are listed by: New game's own choices. */
export interface ChoiceParts {
	scripts: readonly { value: string; label: string }[];
	modes: readonly { value: string; label: string }[];
	rules: readonly { value: string; label: string }[];
}

/** A game's name on the ballot: a bundled game's own name, else as New game lists it. */
export function gameName(id: string): string {
	return (
		tableGame(id)?.name ??
		rulesetById(id)?.name ??
		gameOptions().find((o) => o.value === id)?.label ??
		id
	);
}

/** Whether the ballot's choices are for more than one game. */
export function mixesGames(choices: readonly VoteChoice[]): boolean {
	return new Set(choices.map((c) => c.game ?? MAIN_GAME.id)).size > 1;
}

/**
 * A choice's name on the ballot. The game is named only where nothing else says it: a choice
 * of the game alone ("Werewolf"), and, on a ballot of more than one game, a choice of only
 * special rules ("Blood on the Clocktower · +1"). A script or game mode is written for its
 * game, so it already says which game it plays, and a ballot of one game reads as before
 * (Trevor: dense, low clutter).
 */
export function choiceName(choice: VoteChoice, parts: ChoiceParts, mixed: boolean): string {
	const bare = !choice.script && !choice.mode;
	const named = choice.game && bare && (mixed || choice.rules.length === 0);
	return choiceLabel({
		game: named ? gameName(choice.game!) : undefined,
		script:
			choice.script &&
			(parts.scripts.find((c) => c.value === choice.script)?.label ?? choice.script),
		mode: choice.mode && parts.modes.find((m) => m.value === choice.mode)?.label,
		rules: choice.rules.map((id) => parts.rules.find((r) => r.value === id)?.label ?? id)
	});
}
