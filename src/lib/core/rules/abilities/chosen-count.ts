/**
 * How many players a character chooses in a game, from the `chooses` part of its rules, for
 * the reminder tokens its night step has to place (Trevor, 2026-12-23: "could be any number, or
 * fractional (half rounded up)").
 */
import { CHOICE_SHARES, type Chooses } from '#lib/core/data/parts/chooses.ts';
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import type { Character, ReminderLabel } from '#lib/core/data/types.ts';
import type { Game } from '#lib/core/model/types.ts';

/** The reminder that marks whom the character chose. */
export function chosenToken(
	character: Pick<Character, 'reminders'>,
	rules: CharacterRules | undefined
): ReminderLabel | undefined {
	if (!rules?.chooses) return undefined;
	return rules.chooses.token ?? rules.marksChoice?.[0] ?? character.reminders[0];
}

/**
 * How many players one player with the character chooses as the game stands: never more than
 * there are to choose from. A share is of everyone `who` names, its own player included.
 * `any`: no number is set.
 */
export function chosenCount(
	game: Pick<Game, 'seating' | 'seats'>,
	{ who, count, rounded, notSelf }: Chooses
): number | 'any' {
	if (count === 'any') return 'any';
	const from = game.seating.filter(
		(id) => who === 'players' || game.seats[id].dead === (who === 'dead')
	).length;
	const most = Math.max(0, notSelf && who !== 'dead' ? from - 1 : from);
	if (typeof count === 'number') return Math.min(count, most);
	const share = from / CHOICE_SHARES[count];
	return Math.min(most, rounded === 'down' ? Math.floor(share) : Math.ceil(share));
}
