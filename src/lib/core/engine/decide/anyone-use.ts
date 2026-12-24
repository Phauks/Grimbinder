import type { DayEntry, Game } from '#lib/core/model/index.ts';
import { dayUseOpen, dayUseUsers, isDayUseAlly } from '#lib/core/rules/day/day-claims.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import type { EngineContext } from '../context.ts';
import type { GameEvent } from '../events.ts';
import { seatOf, type Warn } from './shared.ts';

/**
 * A day ability any living player may use once per game, of a character no player holds
 * (`dayUse.anyone`: the Doomsayer, https://wiki.bloodontheclocktower.com/Doomsayer). Only the
 * use is logged; its kill is the Storyteller's `SetDead` with the character as cause. Warns,
 * never refuses: when its player is dead or already used it this game, when too few players
 * live (`dayUse.minAlive`), or when `on` is not a living player of its player's alignment.
 */
export function anyoneUse(
	game: Game,
	command: { seatId: string; on?: string },
	character: { id: string; name: string },
	ctx: EngineContext,
	warn: Warn
): GameEvent[] {
	const seat = seatOf(game, command.seatId);
	if (seat.dead) warn('already-dead', `only living players may use the ${character.name}`);
	if (dayUseUsers(game, character.id).includes(seat.seatId)) {
		warn('already-used', `this player already used the ${character.name} this game`);
	}
	if (!dayUseOpen(game, character.id, ctx.characters)) {
		warn('too-few-alive', `too few players live to use the ${character.name}`);
	}
	const entry: Extract<DayEntry, { kind: 'ability' }> = {
		kind: 'ability',
		entryId: ctx.newId(),
		seatId: seat.seatId,
		characterId: character.id
	};
	if (command.on !== undefined) {
		entry.on = seatOf(game, command.on).seatId;
		const rule = rulesFor(game, character.id, ctx.characters)?.dayUse;
		if (rule?.who === 'ally' && !isDayUseAlly(game, seat.seatId, entry.on)) {
			warn('not-ally', `the ${character.name} kills a living player of its user's alignment`);
		}
	}
	return [{ type: 'DayEntryAdded', entry }];
}
