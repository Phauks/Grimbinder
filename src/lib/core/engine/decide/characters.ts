import { hostPicksTeam } from '#lib/core/model/late-players.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { defaultAlignment } from '#lib/core/data/index.ts';
import {
	OVERRIDE_FIELDS,
	isOnScript,
	registersAsDead,
	replacedBy,
	typeJoins,
	typeOf
} from '#lib/core/model/index.ts';
import { extraEvilPlayers } from '#lib/core/rules/setup/extra-evil.ts';
import { cantTurnGood } from '#lib/core/rules/abilities/becomes.ts';
import { PRETEND_TYPES, pretendTeamSource } from '#lib/core/rules/abilities/pretend.ts';
import {
	barredAbilities,
	givenInstead,
	jinxForbidsBecoming
} from '#lib/core/rules/jinxes/jinxes.ts';
import { tallyKiller, tallyKills } from '#lib/core/rules/day/day-tally.ts';
import { neighbourFollows } from '#lib/core/rules/reminders/reminder-movement.ts';
import type { Game, SeatId } from '#lib/core/model/index.ts';
import { plainRule, ruleOfCharacter } from '#lib/core/model/game-rule.ts';
import { ruleCharacterIds, typeIsRule } from '#lib/core/model/selectors.ts';
import type { EngineContext } from '../context.ts';
import type { GameEvent } from '../events.ts';
import {
	allowsDuplicates,
	characterOf,
	checkReminder,
	deathCause,
	deathEvent,
	endingOnDeath,
	refuse,
	reminderFrom,
	seatOf,
	seatableCharacter,
	trulyInPlay,
	type Deciders,
	type Warn
} from './shared.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

/** Characters on seats, alignment, death, ghost votes, overrides and Fabled or Loric in play. */
export const CHARACTERS_DECIDERS: Deciders<
	| 'AssignCharacter'
	| 'ClearCharacter'
	| 'SwapCharacters'
	| 'SetAlignment'
	| 'SetHeldAbility'
	| 'SetStorytellerAbility'
	| 'Reincarnate'
	| 'SetOptionalRule'
	| 'SetDead'
	| 'SetDeathCause'
	| 'SpendGhostVote'
	| 'RestoreGhostVote'
	| 'SetOverride'
	| 'ClearOverride'
	| 'AddRuleCharacter'
	| 'RemoveRuleCharacter'
	| 'AddRule'
	| 'RemoveRule'
	| 'SetPretend'
> = {
	SetPretend(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (command.characterId === game.pretend?.[seat.seatId]) {
			warn('no-change', 'the pretend character is unchanged');
			return [];
		}
		if (command.characterId === undefined) return [{ type: 'PretendSet', seatId: seat.seatId }];
		const character = characterOf(ctx, command.characterId);
		if (!pretendTeamSource(game, ctx.characters)) {
			warn('no-pretend-team', 'no character in play allows a pretend evil team');
		}
		if (!(PRETEND_TYPES as readonly string[]).includes(character.type)) {
			warn('not-pretend-type', `${character.name} is not {minion_a} or {demon_one}`, [
				character.id
			]);
		}
		if (!isOnScript(game.script, character.id)) {
			warn('not-on-script', `${character.name} is not on the script`, [character.id]);
		}
		return [{ type: 'PretendSet', seatId: seat.seatId, characterId: character.id }];
	},

	AssignCharacter(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const character = seatableCharacter(game, ctx, command.characterId);
		if (!typeJoins(game, character.type) && !isOnScript(game.script, character.id)) {
			warn('not-on-script', `${character.name} is not on the script`, [character.id]);
		}
		const elsewhere = game.seating.some(
			(id) => id !== seat.seatId && game.seats[id].characterId === character.id
		);
		if (elsewhere && !allowsDuplicates(character)) {
			warn('already-in-play', `${character.name} is already on another seat`, [character.id]);
		}
		// A jinx may say only one of the two can be in play (the Pit-Hag cannot create a
		// Heretic, https://wiki.bloodontheclocktower.com/Djinn): warn, never lock.
		const jinxed = jinxForbidsBecoming(game, seat.seatId, character.id, ctx.characters);
		if (jinxed) {
			const other = ctx.characters.get(jinxed)?.name ?? jinxed;
			warn(
				'jinxed-character',
				`${character.name} and ${other} are jinxed: only one of them can be in play.`,
				[character.id, jinxed]
			);
		}
		// The host picks a late player's team where the game says so.
		const typeDefault = hostPicksTeam(game, seat, character.type)
			? undefined
			: defaultAlignment(character.type, rulesetOf(game.script));
		let alignment = command.alignment;
		if (alignment === undefined && seat.characterId !== undefined) {
			alignment = seat.alignment;
			if (alignment !== undefined && typeDefault !== undefined && alignment !== typeDefault) {
				warn('kept-alignment', `kept ${alignment}: a character change does not change alignment`);
			}
		}
		alignment ??= typeDefault;
		// A Traveller's alignment may be chosen later: the first night step asks for it
		// (Trevor, 2026-10-16).
		const assigned: GameEvent = {
			type: 'CharacterAssigned',
			seatId: seat.seatId,
			characterId: character.id
		};
		if (alignment !== undefined) assigned.alignment = alignment;
		if (command.by !== undefined) assigned.by = characterOf(ctx, command.by).id;
		// A changed character is really that character: the seat's "Is The Drunk" style token,
		// which said they were secretly someone else, comes off (a Drunk the Cacklejack changes
		// is sober, https://wiki.bloodontheclocktower.com/Cacklejack).
		const hidden =
			seat.characterId === undefined || seat.characterId === character.id
				? []
				: seat.reminders.filter((r) => replacedBy(r, ctx.characters));
		for (const r of hidden) {
			const name = ctx.characters.get(r.characterId)?.name ?? r.characterId;
			warn('no-longer-hidden', `No longer the ${name}: the “${r.label}” reminder came off.`);
		}
		const lifted = hidden.map((r): GameEvent => ({
			type: 'ReminderRemoved',
			reminderId: r.reminderId
		}));
		// Only a Traveller sits out (Trevor, 2026-11-02): any other character comes into play.
		if (seat.notInPlay && !typeJoins(game, character.type)) {
			lifted.push({ type: 'SeatInPlaySet', seatId: seat.seatId, inPlay: true });
		}
		return [assigned, ...lifted];
	},

	ClearCharacter(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (seat.characterId === undefined) {
			warn('no-change', 'the seat has no character');
			return [];
		}
		return [{ type: 'CharacterCleared', seatId: seat.seatId }];
	},

	SwapCharacters(game, command, ctx, warn) {
		const a = seatOf(game, command.seatId);
		const b = seatOf(game, command.withSeatId);
		if (a.seatId === b.seatId) refuse('same-seat', 'a player cannot swap with themselves');
		if (a.characterId === undefined || b.characterId === undefined) {
			refuse('unknown-character', 'both players need a character to swap');
		}
		const keep = command.keepAlignments === true;
		if (a.characterId === b.characterId && (keep || a.alignment === b.alignment)) {
			warn('no-change', 'they have the same character and alignment');
			return [];
		}
		const to = (seat: typeof a, from: typeof b): GameEvent => {
			const alignment = keep ? seat.alignment : from.alignment;
			return {
				type: 'CharacterAssigned',
				seatId: seat.seatId,
				characterId: from.characterId!,
				...(alignment !== undefined ? { alignment } : {})
			};
		};
		const events: GameEvent[] = [to(a, b), to(b, a)];
		const after: Game = {
			...game,
			seats: {
				...game.seats,
				[a.seatId]: {
					...a,
					characterId: b.characterId,
					alignment: keep ? a.alignment : b.alignment
				},
				[b.seatId]: {
					...b,
					characterId: a.characterId,
					alignment: keep ? b.alignment : a.alignment
				}
			}
		};
		// With alignments, a whole player swap: a token's "Is The …" reminder (the Philosopher's)
		// goes with the token, so a Philosopher with the Snake Charmer's ability makes the Demon a
		// poisoned Philosopher (https://wiki.bloodontheclocktower.com/Snake_Charmer).
		if (!keep) {
			for (const [from, toSeat] of [
				[a, b],
				[b, a]
			] as const) {
				for (const r of from.reminders) {
					if (!replacedBy(r, ctx.characters)) continue;
					events.push({ type: 'ReminderMoved', reminderId: r.reminderId, toSeatId: toSeat.seatId });
				}
			}
		}
		// Tokens that mark a character's neighbours (the No Dashii's Poisoned) go to its new
		// neighbours (https://wiki.bloodontheclocktower.com/No_Dashii).
		for (const f of neighbourFollows(game, after, ctx.characters)) {
			const name = ctx.characters.get(f.reminder.characterId)?.name ?? f.reminder.characterId;
			warn(
				'reminder-followed',
				`${name}’s ${f.reminder.label} moved to the new neighbour of the ${name}.`
			);
			events.push({ type: 'ReminderMoved', reminderId: f.reminderId, toSeatId: f.toSeatId });
		}
		if (command.mark) {
			const reminder = reminderFrom(game, command.mark);
			checkReminder(game, reminder, ctx, warn);
			events.push({
				type: 'ReminderAdded',
				seatId: a.seatId,
				reminder: { reminderId: ctx.newId(), ...reminder }
			});
		}
		return events;
	},

	SetAlignment(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (seat.alignment === command.alignment) {
			warn('no-change', `already ${command.alignment}`);
			return [];
		}
		// A jinx may say they can't turn good by an ability they have (the Boffin's Demon with the
		// Goon ability, an evil player the Pit-Hag turned into the Cult Leader): warn, never lock,
		// as something else may turn them good.
		const stays =
			command.alignment === 'good' ? cantTurnGood(game, seat.seatId, ctx.characters) : undefined;
		if (stays) {
			const ability = ctx.characters.get(stays.characterId)?.name ?? stays.characterId;
			const via = ctx.characters.get(stays.via)?.name ?? stays.via;
			warn(
				'jinxed-alignment',
				`${via} and ${ability} are jinxed: this player can't turn good by the ${ability} ability`,
				[stays.via, stays.characterId]
			);
		}
		if (command.alignment === 'evil') {
			const limiter = [...trulyInPlay(game, ctx)].find(
				(id) => rulesFor(game, id, ctx.characters)?.limitsExtraEvil
			);
			if (limiter && extraEvilPlayers(game, ctx.characters, seat.seatId) > 1) {
				const name = ctx.characters.get(limiter)?.name ?? limiter;
				warn('extra-evil-limit', `${name}: there can't be more than 1 extra evil player`);
			}
		}
		return [{ type: 'AlignmentSet', seatId: seat.seatId, alignment: command.alignment }];
	},

	SetHeldAbility(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const via = characterOf(ctx, command.via);
		if (command.characterId !== undefined) {
			const given = seatableCharacter(game, ctx, command.characterId);
			// A jinx may bar the ability (the Boffin's Demon cannot have the Drunk ability,
			// https://wiki.bloodontheclocktower.com/Boffin#Related_Jinxes): warn, never lock.
			if (barredAbilities(via.id, game.script, ctx.characters).includes(given.id))
				warn(
					'jinxed-ability',
					`${via.name} and ${given.name} are jinxed: the ${via.name} cannot give that ability`,
					[via.id, given.id]
				);
			// An ability meant for the Storyteller goes to a player only by a jinx that sends it
			// to a Minion (the Plague Doctor's Spy).
			const rule = rulesFor(game, via.id, ctx.characters)?.givesAbility;
			const toMinion =
				givenInstead(via.id, given.id, game.script, ctx.characters)?.instead === 'a-minion';
			if (rule?.to === 'storyteller' && !toMinion)
				warn('not-given-to-player', `the ${via.name} gives this ability to the Storyteller`, [
					via.id,
					given.id
				]);
			if (toMinion && typeOf(game, seat.seatId, ctx.characters) !== 'minion')
				warn('not-minion', `${via.name} and ${given.name} are jinxed: {minion_a} gains it`, [
					via.id,
					given.id
				]);
		}
		const held = seat.abilities?.find((a) => a.via === command.via)?.characterId;
		if (held === command.characterId) {
			warn('no-change', command.characterId ? 'already has that ability' : 'has no such ability');
			return [];
		}
		return [
			{
				type: 'HeldAbilitySet',
				seatId: seat.seatId,
				via: command.via,
				...(command.characterId !== undefined ? { characterId: command.characterId } : {})
			}
		];
	},

	SetStorytellerAbility(game, command, ctx, warn) {
		const via = characterOf(ctx, command.via);
		if (command.characterId !== undefined) {
			const given = seatableCharacter(game, ctx, command.characterId);
			// A jinx may send the ability elsewhere (the Plague Doctor's Spy goes to a Minion,
			// https://wiki.bloodontheclocktower.com/Plague_Doctor#Related_Jinxes): warn, never lock.
			if (givenInstead(via.id, given.id, game.script, ctx.characters))
				warn(
					'jinxed-ability',
					`${via.name} and ${given.name} are jinxed: the Storyteller does not gain that ability`,
					[via.id, given.id]
				);
		}
		const held = game.storytellerAbilities?.find((a) => a.via === command.via)?.characterId;
		if (held === command.characterId) {
			warn('no-change', command.characterId ? 'already has that ability' : 'has no such ability');
			return [];
		}
		return [
			{
				type: 'StorytellerAbilitySet',
				via: command.via,
				...(command.characterId !== undefined ? { characterId: command.characterId } : {})
			}
		];
	},

	Reincarnate(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const character = seatableCharacter(game, ctx, command.characterId);
		if (!seat.dead) refuse('not-dead', 'only a dead player is reincarnated');
		if (!typeJoins(game, character.type))
			warn('not-traveller', `${character.name} is not {traveller_a}`);
		const elsewhere = game.seating.some(
			(id) => id !== seat.seatId && game.seats[id].characterId === character.id
		);
		if (elsewhere && !allowsDuplicates(character)) {
			warn('already-in-play', `${character.name} is already on another seat`, [character.id]);
		}
		const events: GameEvent[] = [
			{
				type: 'CharacterAssigned',
				seatId: seat.seatId,
				characterId: character.id,
				...(seat.alignment !== undefined ? { alignment: seat.alignment } : {})
			},
			{ type: 'DeathSet', seatId: seat.seatId, dead: false }
		];
		if (seat.ghostVoteUsed) events.push({ type: 'GhostVoteRestored', seatId: seat.seatId });
		events.push({ type: 'SeatReincarnated', seatId: seat.seatId });
		return events;
	},

	SetDead(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const cause = command.cause === undefined ? undefined : deathCause(ctx, command.cause);
		if (!command.dead && cause !== undefined) {
			warn('cause-ignored', 'a living player has no cause of death');
		}
		// Every death has a cause (Trevor, 2026-10-16): still allowed, as an override.
		if (command.dead && cause === undefined && !seat.dead) {
			warn('no-cause', 'every death has a cause; record one');
		}
		if (seat.dead === command.dead) {
			// Marking a dead player dead again with a new cause records the cause.
			if (command.dead && cause !== undefined && cause !== seat.deathCause) {
				return [
					{ type: 'DeathCauseSet', seatId: seat.seatId, cause },
					...tallyDeath(game, seat.seatId, cause, ctx, warn)
				];
			}
			warn('no-change', command.dead ? 'already dead' : 'already alive');
			return [];
		}
		const death: GameEvent = command.dead
			? deathEvent(game, seat.seatId, cause, ctx)
			: { type: 'DeathSet', seatId: seat.seatId, dead: false };
		const events: GameEvent[] = [death];
		if (command.dead)
			events.push(
				...tallyDeath(game, seat.seatId, cause, ctx, warn),
				...endingOnDeath(game, seat.seatId, ctx)
			);
		// A player who comes back to life has their vote again.
		if (!command.dead && seat.ghostVoteUsed) {
			events.push({ type: 'GhostVoteRestored', seatId: seat.seatId });
		}
		return events;
	},

	SetDeathCause(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const cause = command.cause === undefined ? undefined : deathCause(ctx, command.cause);
		if (cause === seat.deathCause) {
			warn('no-change', cause === undefined ? 'no cause is recorded' : `already ${cause}`);
			return [];
		}
		if (!seat.dead) refuse('not-dead', 'only a dead player has a cause of death');
		const event: GameEvent = { type: 'DeathCauseSet', seatId: seat.seatId };
		if (cause !== undefined) event.cause = cause;
		return [event, ...tallyDeath(game, seat.seatId, cause, ctx, warn)];
	},

	SpendGhostVote(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (seat.ghostVoteUsed) {
			warn('no-change', 'the ghost vote is already used');
			return [];
		}
		if (!registersAsDead(game, seat.seatId, ctx.characters)) {
			warn('ghost-vote-while-alive', 'living players do not use their ghost vote');
		}
		return [{ type: 'GhostVoteSpent', seatId: seat.seatId }];
	},

	RestoreGhostVote(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (!seat.ghostVoteUsed) {
			warn('no-change', 'the ghost vote is not used');
			return [];
		}
		return [{ type: 'GhostVoteRestored', seatId: seat.seatId }];
	},

	SetOverride(game, command, ctx) {
		const seat = seatOf(game, command.seatId);
		const { override } = command;
		if (!(OVERRIDE_FIELDS as readonly string[]).includes(override.field)) {
			refuse('unknown-override', `no override ${String(override.field)}`);
		}
		if (override.field === 'character') characterOf(ctx, override.value);
		const copy = { ...override };
		const note = copy.note?.trim();
		if (note) copy.note = note;
		else delete copy.note;
		return [{ type: 'OverrideSet', seatId: seat.seatId, override: copy }];
	},

	ClearOverride(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (!seat.overrides.some((o) => o.field === command.field)) {
			warn('no-change', `no ${command.field} override`);
			return [];
		}
		return [{ type: 'OverrideCleared', seatId: seat.seatId, field: command.field }];
	},

	SetOptionalRule(game, command, ctx, warn) {
		const character = characterOf(ctx, command.characterId);
		if (!rulesFor(game, character.id, ctx.characters)?.optionalRule)
			refuse('no-optional-rule', `${character.name} has no optional rule`);
		if ((game.optionalRules?.includes(character.id) ?? false) === command.on) {
			warn(
				'no-change',
				`${character.name}'s optional rule is already ${command.on ? 'on' : 'off'}`
			);
			return [];
		}
		return [{ type: 'OptionalRuleSet', characterId: character.id, on: command.on }];
	},

	AddRuleCharacter(game, command, ctx, warn) {
		const character = characterOf(ctx, command.characterId);
		if (!typeIsRule(game, character.type)) {
			refuse('not-rule-character', `${character.name} is not one of the game's rule characters`);
		}
		if (ruleCharacterIds(game).includes(character.id)) {
			warn('no-change', `${character.name} is already in play`);
			return [];
		}
		return [{ type: 'RuleAdded', rule: ruleOfCharacter(character) }];
	},

	RemoveRuleCharacter(game, command, _ctx, warn) {
		if (!ruleCharacterIds(game).includes(command.characterId)) {
			warn('no-change', `${command.characterId} is not in play`);
			return [];
		}
		return [{ type: 'RuleRemoved', ruleId: command.characterId }];
	},

	AddRule(game, command, _ctx, warn) {
		const kept = game.rules?.find((r) => r.id === command.rule.id);
		if (kept && JSON.stringify(kept) === JSON.stringify(command.rule)) {
			warn('no-change', `${command.rule.name} is already in play`);
			return [];
		}
		return [{ type: 'RuleAdded', rule: plainRule(command.rule) }];
	},

	RemoveRule(game, command, _ctx, warn) {
		if (!game.rules?.some((r) => r.id === command.ruleId)) {
			warn('no-change', `${command.ruleId} is not in play`);
			return [];
		}
		return [{ type: 'RuleRemoved', ruleId: command.ruleId }];
	}
};

/**
 * A death by an ability with a `kills` day tally (the Yaggababble's) is logged against today's
 * count, and warns once more have died than the count allows (warn, never lock).
 */
function tallyDeath(
	game: Game,
	seatId: SeatId,
	cause: string | undefined,
	ctx: EngineContext,
	warn: Warn
): GameEvent[] {
	const characterId = tallyKiller(game, cause, ctx.characters);
	if (!characterId) return [];
	const kills = tallyKills(game, characterId, ctx.characters);
	const died = kills?.died.filter((s) => s !== seatId).length ?? 0;
	if (died + 1 > (kills?.count ?? 0)) {
		warn('beyond-tally', 'more players die from this ability than its count today allows');
	}
	return [{ type: 'DayTallyDeath', characterId, seatId }];
}
