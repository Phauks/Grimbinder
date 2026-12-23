/**
 * Whom a night step's player chooses, for the Storyteller to ask them on their own device (plan
 * M161), from the character's `asksPlayers` rule: the reminders that mark the choice, one for
 * each player in the order chosen, and whether they may choose no one.
 * - While its player carries its `kills.charged` token, the ability chooses that many instead,
 *   and must (the Po's 3 Attacks, https://wiki.bloodontheclocktower.com/Po).
 * - A player who believes they are the Demon is asked what that Demon would be, marked with
 *   their own `choosesLikeDemon` token (the Lunatic, https://wiki.bloodontheclocktower.com/Lunatic).
 */
import type { CharacterId, ReminderLabel } from '#lib/core/data/types.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Night } from '#lib/core/model/overrides.ts';
import type { Game, ReminderId, SeatId } from '#lib/core/model/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import { believedDemon } from './evil-info.ts';

export interface AskedPlayers {
	/** The reminder for each player chosen, in order. */
	tokens: readonly ReminderLabel[];
	orNoOne: boolean;
}

/** What `seatId`'s player is asked at `characterId`'s step; undefined when they choose no players. */
export function askedPlayers(
	game: Game,
	seatId: SeatId,
	characterId: CharacterId,
	night: Night,
	characters: CharacterLookup
): AskedPlayers | undefined {
	const rules = rulesFor(game, characterId, characters);
	const mark = rules?.choosesLikeDemon;
	if (mark !== undefined) {
		const demon = believedDemon(game, seatId, characters);
		// Never round again: a Demon that itself chooses like one asks nothing here.
		if (!demon || rulesFor(game, demon, characters)?.choosesLikeDemon !== undefined)
			return undefined;
		const asked = askedPlayers(game, seatId, demon, night, characters);
		return asked && { ...asked, tokens: asked.tokens.map(() => mark) };
	}
	const asks = rules?.asksPlayers;
	const tokens = asks?.[night];
	if (!asks || !tokens?.length) return undefined;
	const charged = rules?.kills?.charged;
	if (
		charged &&
		game.seats[seatId]?.reminders.some(
			(r) => r.characterId === characterId && r.label === charged.token
		)
	)
		return { tokens: Array.from({ length: charged.count }, () => tokens[0]), orNoOne: false };
	return { tokens, orNoOne: asks.orNoOne === true };
}

/** One token of the answer still to go on the board: a copy already on it moves, else a new one. */
export interface AnswerToken {
	label: ReminderLabel;
	seatId: SeatId;
	at?: { reminderId: ReminderId; seatId: SeatId };
}

/**
 * What puts the players chosen on the board: their tokens in order, each on its player. A token
 * already on its player stays, a copy still in the bank goes before one is moved off another
 * player (last night's), and nothing is left once every token is where it was chosen to be.
 */
export function answerTokens(
	tokens: readonly ReminderLabel[],
	answer: readonly SeatId[],
	/** Every copy of the character's tokens, and where it is on the board. */
	copies: readonly { label: ReminderLabel; at?: { reminderId: ReminderId; seatId: SeatId } }[]
): AnswerToken[] {
	const left = [...copies];
	const take = (found: (copy: (typeof left)[number]) => boolean) => {
		const i = left.findIndex(found);
		return i < 0 ? undefined : left.splice(i, 1)[0];
	};
	const wanted = answer.flatMap((seatId, i) => (tokens[i] ? [{ label: tokens[i], seatId }] : []));
	const missing = wanted.filter(
		({ label, seatId }) => !take((c) => c.label === label && c.at?.seatId === seatId)
	);
	return missing.map(({ label, seatId }) => {
		const copy =
			take((c) => c.label === label && !c.at) ?? take((c) => c.label === label && !!c.at);
		return { label, seatId, ...(copy?.at ? { at: copy.at } : {}) };
	});
}
