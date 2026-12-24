import { trueCharacter, type AbnormalCause, type Game } from '#lib/core/model/index.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import { mayBeFalseSource } from '#lib/core/rules/night/info/reliability.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import type { EngineContext } from '../context.ts';
import type { GameEvent } from '../events.ts';

/**
 * False information given by a character whose `falseInfo` may make it false once (the
 * Fibbin, https://wiki.bloodontheclocktower.com/Fibbin: "loses their ability"): its
 * `spentToken` goes on its token, beside a rule character or on the seat that holds it. The
 * info entry lists the token, so removing the entry takes it back.
 */
export function spendFalseInfo(
	game: Game,
	seatId: string,
	characterId: string,
	abnormal: readonly AbnormalCause[],
	ctx: EngineContext
): { events: GameEvent[]; ids: string[] } {
	const type = ctx.characters.get(characterId)?.type;
	const by = mayBeFalseSource(game, seatId, type, ctx.characters);
	const label = by ? rulesFor(game, by, ctx.characters)?.falseInfo?.spentToken : undefined;
	if (!by || !label || !abnormal.some((c) => c.characterId === by)) return { events: [], ids: [] };
	const reminder = { reminderId: ctx.newId(), characterId: by, label };
	if (ruleCharacterIds(game).includes(by)) {
		return {
			events: [{ type: 'RuleReminderAdded', characterId: by, reminder }],
			ids: [reminder.reminderId]
		};
	}
	const holder = game.seating.find((s) => trueCharacter(game, s, ctx.characters) === by);
	if (!holder) return { events: [], ids: [] };
	return {
		events: [{ type: 'ReminderAdded', seatId: holder, reminder }],
		ids: [reminder.reminderId]
	};
}
