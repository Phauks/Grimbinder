/**
 * Reminders whose placing is the moment to change a player's state, so the board asks
 * (Trevor, 2026-10-19). Each character's own rules block says which of its reminders ask
 * which question (`reminderPrompts` in `data/rules/<id>.json`, or a custom character's
 * `rules`); a new one is a line there, not new code.
 *
 * "Dead" (the Imp's and most Demons') and "Died Today" (the Undertaker's, Godfather's) record
 * a death; the Professor's and Shabaloth's "Alive" marks a dead player brought back. Ones that
 * only threaten a death ("About To Die") or prevent one ("Cannot Die") never ask.
 */
import type { CharacterRules, ReminderPrompt } from '#lib/core/data/character-rules.ts';
import type { CharacterId } from '#lib/core/data/types.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game } from '#lib/core/model/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

/**
 * The question placing this reminder asks, if any. A character's reminder asks what its own
 * rules block says (`reminderPrompts`), official or custom alike, and never borrows another
 * character's prompt by its words. A reminder with no character (a generic token) asks what the
 * first character with a reminder of the same words does.
 */
export function reminderPrompt(
	game: Game,
	label: string,
	characterId: CharacterId | undefined,
	characters: CharacterLookup
): ReminderPrompt | undefined {
	const key = label.trim().toLowerCase();
	const ask = (rules: CharacterRules | undefined) =>
		Object.entries(rules?.reminderPrompts ?? {}).find(([l]) => l.toLowerCase() === key)?.[1];
	if (characterId !== undefined) return ask(rulesFor(game, characterId, characters));
	for (const character of characters.values()) {
		const prompt = ask(character.rules);
		if (prompt) return prompt;
	}
	return undefined;
}

/** Whether the prompt applies to a seat in this state: mark the living dead, revive the dead. */
export function promptApplies(prompt: ReminderPrompt, dead: boolean): boolean {
	return prompt === 'markDead' ? !dead : dead;
}
