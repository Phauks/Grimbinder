import {
	ABNORMAL_REASONS,
	GUESS_ANSWERS,
	SPOKE_HOWS,
	getSeat,
	trueCharacter,
	typeOf,
	type AbnormalCause,
	type DayEntry,
	type Game,
	type GuessAnswer,
	type Reminder,
	type SeatId
} from '#lib/core/model/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import type { CharacterId } from '#lib/core/data/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import { DAY_MARKS, type DayMark } from '#lib/core/data/parts/day-mark.ts';
import { actsTwice, dayUsesAllowed } from '#lib/core/rules/abilities/acts-twice.ts';
import {
	dayMarkSeats,
	dayMarkValue,
	markTokenSwap,
	marksInPlay
} from '#lib/core/rules/day/day-marks.ts';
import { dayUseOpen, dayUseUsers, isDayUseAlly } from '#lib/core/rules/day/day-claims.ts';
import { isExiled } from '#lib/core/model/late-players.ts';
import { statsGained } from '#lib/core/model/player-stats.ts';
import { executionSavers, exileSavers, protection } from '#lib/core/rules/abilities/protection.ts';
import { executionsAllowed, executionsToday } from '#lib/core/rules/day/execution-limit.ts';
import { extraExecutionOpen } from '#lib/core/rules/day/nominations.ts';
import { mayBeFalseSource } from '#lib/core/rules/night/info/reliability.ts';
import {
	outcomeHolder,
	outcomeProblem,
	type ExecutionOutcome
} from '#lib/core/rules/day/execution-outcome.ts';
import {
	nominationsUnfinished,
	remindersEndingAt,
	remindersEndingOnNomination,
	type DayTurn
} from '#lib/core/rules/reminders/reminder-ends.ts';
import { dayTallyOf, tallyCount, tallyKills } from '#lib/core/rules/day/day-tally.ts';
import type { EngineContext } from '../context.ts';
import type { GameEvent } from '../events.ts';
import {
	NO_ABILITY_LABEL,
	characterOf,
	checkGuessLimit,
	checkNomination,
	STORYTELLER,
	checkReminder,
	deathEvent,
	endingOnDeath,
	entryOf,
	entryOfKind,
	guessesOf,
	hasPlacedReminder,
	refuse,
	reminderFrom,
	seatOf,
	type Deciders,
	type Warn
} from './shared.ts';
import { releaseVotes } from './votes.ts';

/** One of the Storyteller's answers to an ability guess; anything else is left out. */
const isAnswer = (value: unknown): value is GuessAnswer =>
	(GUESS_ANSWERS as readonly unknown[]).includes(value);

/** Sets a note's answer: one of the standard ones, else the Storyteller's own words. */
function answerNote(
	note: Extract<DayEntry, { kind: 'note' }>,
	command: { answer?: unknown; customAnswer?: unknown }
) {
	if (isAnswer(command.answer)) note.answer = command.answer;
	else if (typeof command.customAnswer === 'string' && command.customAnswer.trim())
		note.customAnswer = command.customAnswer.trim();
}

/**
 * Whether today already has the executions the game allows a day (its `nominations` part: one
 * in Blood on the Clocktower), a player's or the Storyteller's, and those a reminder adds
 * (`extraExecutions`). Never, in a game with no limit.
 */
function executedToday(game: Game, characters: CharacterLookup): boolean {
	const limit = executionsAllowed(game, characters);
	return limit !== undefined && executionsToday(game) >= limit;
}

/**
 * A Minion's recorded nomination marks it for the Town Crier, tokens and all (Trevor,
 * 2026-10-24: use the nominations recorded; https://wiki.bloodontheclocktower.com/Town_Crier).
 */
function minionNominated(
	game: Game,
	nominator: SeatId | undefined,
	ctx: EngineContext
): GameEvent[] {
	const mark = 'minion-nominated';
	if (
		nominator !== undefined &&
		dayMarkValue(game, mark) !== true &&
		dayMarkSeats(game, ctx.characters, mark).length > 0 &&
		typeOf(game, nominator, ctx.characters) === 'minion'
	) {
		return markEvents(game, mark, true, ctx);
	}
	return [];
}

/** Who a nomination is logged as made by: nobody at the table when the Storyteller made it. */
function nominatorOf(game: Game, nominator: SeatId | undefined): { nominator?: SeatId } {
	return nominator === undefined ? {} : { nominator: seatOf(game, nominator).seatId };
}

/** The day log: nominations, executions, exiles, abilities, notes and night information. */
export const DAY_DECIDERS: Deciders<
	| 'Nominate'
	| 'EditNomination'
	| 'ChooseForNomination'
	| 'SetDayMark'
	| 'SetDayTally'
	| 'SetPrepValue'
	| 'Execute'
	| 'NominateStoryteller'
	| 'ExecuteStoryteller'
	| 'Exile'
	| 'UseAbility'
	| 'SpeakForSeat'
	| 'VoteForSeat'
	| 'DayNote'
	| 'EditDayNote'
	| 'RecordNightInfo'
	| 'RemoveDayEntry'
	| 'NewDay'
	| 'Dusk'
> = {
	Nominate(game, command, ctx, warn) {
		const nominator = nominatorOf(game, command.nominator);
		const nominee = seatOf(game, command.nominee).seatId;
		checkNomination(game, ctx.characters, nominator.nominator, nominee, warn);
		return [
			{
				type: 'DayEntryAdded',
				entry: { kind: 'nomination', entryId: ctx.newId(), ...nominator, nominee }
			},
			...minionNominated(game, nominator.nominator, ctx),
			...endingOnNomination(game, nominee, ctx)
		];
	},

	NominateStoryteller(game, command, ctx, warn) {
		const nominator = seatOf(game, command.nominator).seatId;
		checkNomination(game, ctx.characters, nominator, STORYTELLER, warn);
		return [
			{
				type: 'DayEntryAdded',
				entry: { kind: 'storyteller-nomination', entryId: ctx.newId(), nominator }
			},
			...minionNominated(game, nominator, ctx)
		];
	},

	EditNomination(game, command, ctx, warn) {
		const entry = entryOfKind(game, command.entryId, 'nomination');
		const nominator = nominatorOf(game, command.nominator);
		const nominee = seatOf(game, command.nominee).seatId;
		if (entry.nominator === nominator.nominator && entry.nominee === nominee) {
			warn('no-change', 'the nomination is unchanged');
			return [];
		}
		checkNomination(game, ctx.characters, nominator.nominator, nominee, warn, entry.entryId);
		// Whom the nominee chose was the old nominee's choice: a new nominee chooses again.
		const { nominator: _was, ...kept } = entry;
		void _was;
		const next: typeof entry = { ...kept, ...nominator, nominee };
		if (nominee !== entry.nominee) delete next.chosen;
		return [
			{ type: 'DayEntryReplaced', entry: next },
			...(nominee !== entry.nominee ? endingOnNomination(game, nominee, ctx) : [])
		];
	},

	ChooseForNomination(game, command, ctx, warn) {
		const entry = entryOfKind(game, command.entryId, 'nomination');
		const chosen = command.chosen === undefined ? undefined : seatOf(game, command.chosen).seatId;
		if (entry.chosen === chosen) {
			warn('no-change', 'the choice is unchanged');
			return [];
		}
		const next: typeof entry = { ...entry };
		if (chosen) next.chosen = chosen;
		else delete next.chosen;
		return [{ type: 'DayEntryReplaced', entry: next }];
	},

	SetDayMark(game, command, ctx, warn) {
		if (!(DAY_MARKS as readonly string[]).includes(command.mark)) {
			refuse('invalid-day-mark', `unknown day mark ${String(command.mark)}`);
		}
		if (command.value === dayMarkValue(game, command.mark)) {
			warn('no-change', 'already marked');
			return [];
		}
		return markEvents(game, command.mark, command.value, ctx);
	},

	SetDayTally(game, command, ctx, warn) {
		const { characterId, count } = command;
		if (!Number.isInteger(count) || count < 0) {
			refuse('invalid-day-tally', 'a count is a whole number, 0 or more');
		}
		if (!dayTallyOf(game, characterId, ctx.characters)) {
			warn('no-day-tally', 'this character keeps no count by day');
		}
		if (count === tallyCount(game.today, characterId)) {
			warn('no-change', 'the count is unchanged');
			return [];
		}
		const died = tallyKills(game, characterId, ctx.characters)?.died.length ?? 0;
		if (died > count) {
			warn('beyond-tally', 'more players died from this ability today than this count');
		}
		return [{ type: 'DayTallySet', characterId, count }];
	},

	SetPrepValue(game, command, ctx, warn) {
		const value = command.value?.trim() || undefined;
		if (!command.key.trim()) refuse('invalid-prep-value', 'a prep value needs a key');
		if (value === game.prepValues?.[command.key]) {
			warn('no-change', 'the value is unchanged');
			return [];
		}
		const event: GameEvent = { type: 'PrepValueSet', key: command.key };
		if (value !== undefined) event.value = value;
		return [event];
	},

	Execute(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const outcome = command.outcome;
		const used = outcome ? outcomeEvents(game, seat.seatId, outcome, ctx, warn) : undefined;
		if (outcome?.kind === 'failed' && used) {
			// Not an execution (https://wiki.bloodontheclocktower.com/Legion,
			// /Judge): logged as failed, nobody dies, and the day may still have one.
			const entry: DayEntry = {
				kind: 'execution-failed',
				entryId: ctx.newId(),
				seatId: seat.seatId,
				by: used.by
			};
			return [...used.events, { type: 'DayEntryAdded', entry }];
		}
		const forced = outcome?.kind === 'forced' && used ? { forcedBy: used.by } : {};
		const before = used?.events ?? [];
		// A second execution an extra nomination made possible is no surprise (the Butcher).
		if (
			executedToday(game, ctx.characters) &&
			!extraExecutionOpen(game, seat.seatId, ctx.characters)
		) {
			warn('already-executed', 'there is usually one execution a day');
		}
		if (isExiled(game, seat.seatId, ctx.characters)) {
			warn('traveller-executed', '{traveller_many} are exiled, not executed');
		}
		const entry: DayEntry = {
			kind: 'execution',
			entryId: ctx.newId(),
			seatId: seat.seatId,
			died: !seat.dead,
			...forced,
			// Who was alive just before, for a rule checked at this moment (a jinx's game end).
			alive: game.seating.filter((s) => !game.seats[s].dead && !game.seats[s].notInPlay)
		};
		if (seat.dead) {
			warn('already-dead', 'the player was already dead, so the execution is only logged');
			return [...before, { type: 'DayEntryAdded', entry }];
		}
		// The Storyteller's own pick of what saved them (the Pacifist), applied even when the
		// grimoire says it should not (warn, never lock).
		const chosen =
			command.savedBy === undefined
				? undefined
				: executionSavers(game, seat.seatId, ctx.characters).find(
						(s) => s.source.characterId === command.savedBy
					);
		if (command.savedBy !== undefined && (!chosen || chosen.problem)) {
			warn('save-may-not-apply', 'that character may not save this player from execution');
		}
		const saved =
			command.dies === true
				? undefined
				: command.savedBy !== undefined
					? (chosen?.source ?? { characterId: command.savedBy })
					: protection(game, seat.seatId, ctx.characters, 'execution');
		if (saved) {
			warn('survives-execution', 'the player is executed and does not die');
			const savedBy =
				saved === 'override'
					? {}
					: { characterId: saved.characterId, ...(saved.seatId ? { seatId: saved.seatId } : {}) };
			return [...before, { type: 'DayEntryAdded', entry: { ...entry, died: false, savedBy } }];
		}
		return [
			...before,
			{ type: 'DayEntryAdded', entry },
			deathEvent(game, seat.seatId, command.cause ?? 'execution', ctx),
			...endingOnDeath(game, seat.seatId, ctx)
		];
	},

	ExecuteStoryteller(game, command, ctx, warn) {
		if (executedToday(game, ctx.characters))
			warn('already-executed', 'there is usually one execution a day');
		return [
			{ type: 'DayEntryAdded', entry: { kind: 'storyteller-execution', entryId: ctx.newId() } }
		];
	},

	Exile(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (!isExiled(game, seat.seatId, ctx.characters)) {
			warn('not-traveller', 'only {traveller_many} are exiled');
		}
		const entry: DayEntry = {
			kind: 'exile',
			entryId: ctx.newId(),
			seatId: seat.seatId,
			died: !seat.dead
		};
		if (seat.dead) {
			warn('already-dead', 'the player was already dead, so the exile is only logged');
			return [{ type: 'DayEntryAdded', entry }];
		}
		// As an execution: a protection that stops any death (the Tea Lady's) applies, and the
		// Storyteller's own pick (the Deviant they found funny) is applied as given.
		const chosen =
			command.savedBy === undefined
				? undefined
				: exileSavers(game, seat.seatId, ctx.characters).find(
						(s) => s.source.characterId === command.savedBy
					);
		if (command.savedBy !== undefined && (!chosen || chosen.problem)) {
			warn('save-may-not-apply', 'that character may not save this player from exile');
		}
		const saved =
			command.dies === true
				? undefined
				: command.savedBy !== undefined
					? (chosen?.source ?? { characterId: command.savedBy })
					: protection(game, seat.seatId, ctx.characters, 'exile');
		if (saved) {
			warn('survives-exile', 'the player is exiled and does not die');
			const savedBy =
				saved === 'override'
					? {}
					: { characterId: saved.characterId, ...(saved.seatId ? { seatId: saved.seatId } : {}) };
			return [{ type: 'DayEntryAdded', entry: { ...entry, died: false, savedBy } }];
		}
		return [
			{ type: 'DayEntryAdded', entry },
			deathEvent(game, seat.seatId, 'exile', ctx),
			...endingOnDeath(game, seat.seatId, ctx)
		];
	},

	UseAbility(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const character = characterOf(ctx, command.characterId);
		const truly = trueCharacter(game, seat.seatId, ctx.characters);
		const rule = rulesFor(game, character.id, ctx.characters)?.dayUse;
		if (rule?.anyone && ruleCharacterIds(game).includes(character.id)) {
			return anyoneUse(game, command, character, ctx, warn);
		}
		if (seat.characterId !== character.id && truly !== character.id) {
			warn('not-seat-character', `this seat is not the ${character.name}`);
		}
		const entry: Extract<DayEntry, { kind: 'ability' }> = {
			kind: 'ability',
			entryId: ctx.newId(),
			seatId: seat.seatId,
			characterId: character.id
		};
		if (command.on !== undefined) entry.on = seatOf(game, command.on).seatId;
		if (typeof command.passed === 'boolean') entry.passed = command.passed;
		if (command.stops !== undefined) entry.stops = characterOf(ctx, command.stops).id;
		// Only before the day's first nomination (the Psychopath's): warn, never lock.
		if (
			rule?.beforeNominations &&
			game.today.entries.some((e) => e.kind === 'nomination' || e.kind === 'storyteller-nomination')
		)
			warn(
				'after-nominations',
				`the ${character.name} acts only before nominations, which have begun`
			);
		const usesToday = game.today.entries.filter(
			(e): e is Extract<DayEntry, { kind: 'ability' }> =>
				e.kind === 'ability' && e.seatId === seat.seatId && e.characterId === character.id
		);
		// A second use counts as a use of its own while the player acts twice (M15c).
		if (usesToday.length > 0 && actsTwice(game, seat.seatId, ctx.characters)) entry.again = true;
		// The token that marks it spent: "No Ability", or its own (the Golem's May Not Nominate).
		const spent =
			rulesFor(game, character.id, ctx.characters)?.dayUse?.spentToken ?? NO_ABILITY_LABEL;
		if (!character.reminders.includes(spent)) {
			// A player who acts twice may use it twice today (`actsTwice`, M15c).
			if (usesToday.length >= dayUsesAllowed(game, seat.seatId, ctx.characters, false))
				warn('already-used', `the ${character.name} already used it today`);
			return [{ type: 'DayEntryAdded', entry }];
		}
		const placed = seat.reminders.find((r) => r.characterId === character.id && r.label === spent);
		if (placed) {
			// Acting twice, a spent ability may be used once more, or twice if spent today (M15c).
			const spentBefore = !usesToday.some((e) => e.reminderId === placed.reminderId);
			const allowed = dayUsesAllowed(game, seat.seatId, ctx.characters, spentBefore);
			if (usesToday.length >= allowed)
				warn('already-used', `the ${character.name} already has "${spent}"`);
			return [{ type: 'DayEntryAdded', entry }];
		}
		const reminderId = ctx.newId();
		return [
			{
				type: 'ReminderAdded',
				seatId: seat.seatId,
				reminder: { reminderId, characterId: character.id, label: spent }
			},
			{ type: 'DayEntryAdded', entry: { ...entry, reminderId } }
		];
	},

	SpeakForSeat(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (!seat.noPlayer) warn('has-player', 'the seat has a player');
		const entry: Extract<DayEntry, { kind: 'spoke' }> = {
			kind: 'spoke',
			entryId: ctx.newId(),
			seatId: seat.seatId
		};
		if (command.how !== undefined) {
			if (!SPOKE_HOWS.includes(command.how)) refuse('invalid-spoke', 'unknown way of speaking');
			entry.how = command.how;
		}
		return [{ type: 'DayEntryAdded', entry }];
	},

	VoteForSeat(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (!seat.noPlayer) warn('has-player', 'the seat has a player');
		if (game.today.entries.some((e) => e.kind === 'seat-vote' && e.seatId === seat.seatId))
			warn('already-used', 'the seat has already voted today');
		const entry: Extract<DayEntry, { kind: 'seat-vote' }> = {
			kind: 'seat-vote',
			entryId: ctx.newId(),
			seatId: seat.seatId
		};
		// A dead seat votes with its ghost vote, as any dead player does.
		if (seat.dead && seat.ghostVoteUsed) warn('no-vote', 'the seat has no vote left');
		if (seat.dead && !seat.ghostVoteUsed) entry.ghostVote = true;
		return [
			{ type: 'DayEntryAdded', entry },
			...(entry.ghostVote ? [{ type: 'GhostVoteSpent' as const, seatId: seat.seatId }] : [])
		];
	},

	DayNote(game, command, ctx, warn) {
		const characterId = characterOf(ctx, command.characterId).id;
		const guesses = guessesOf(game, ctx, command.guesses);
		checkGuessLimit(game, ctx, characterId, guesses.length, warn);
		const text = typeof command.text === 'string' ? command.text : '';
		if (text.trim() === '' && guesses.length === 0) {
			warn('no-change', 'the note is empty');
			return [];
		}
		const entry: Extract<DayEntry, { kind: 'note' }> = {
			kind: 'note',
			entryId: ctx.newId(),
			characterId,
			text
		};
		if (command.seatId !== undefined) entry.seatId = seatOf(game, command.seatId).seatId;
		if (guesses.length > 0) entry.guesses = guesses;
		if (typeof command.holds === 'boolean') entry.holds = command.holds;
		answerNote(entry, command);
		if (command.forComingDay === true) entry.forComingDay = true;
		checkClaimsPerDay(game, entry, ctx, warn);
		return [{ type: 'DayEntryAdded', entry }];
	},

	EditDayNote(game, command, ctx, warn) {
		const entry = entryOfKind(game, command.entryId, 'note');
		const guesses = guessesOf(game, ctx, command.guesses);
		checkGuessLimit(game, ctx, entry.characterId, guesses.length, warn);
		const text = typeof command.text === 'string' ? command.text : '';
		// Clearing a note removes it: nothing requires a note.
		if (text.trim() === '' && guesses.length === 0) {
			return [{ type: 'DayEntryRemoved', entryId: entry.entryId }];
		}
		const next: Extract<DayEntry, { kind: 'note' }> = { ...entry, text };
		delete next.guesses;
		delete next.holds;
		delete next.answer;
		delete next.customAnswer;
		if (guesses.length > 0) next.guesses = guesses;
		if (typeof command.holds === 'boolean') next.holds = command.holds;
		answerNote(next, command);
		if (JSON.stringify(next) === JSON.stringify(entry)) {
			warn('no-change', 'the note is unchanged');
			return [];
		}
		return [{ type: 'DayEntryReplaced', entry: next }];
	},

	RecordNightInfo(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const characterId = characterOf(ctx, command.characterId).id;
		const text = typeof command.text === 'string' ? command.text.trim() : '';
		const placements = (command.reminders ?? []).map((p) => {
			const target = seatOf(game, p.seatId);
			const reminder: Reminder = reminderFrom(game, p.reminder);
			checkReminder(game, reminder, ctx, warn);
			return { seatId: target.seatId, reminder: { reminderId: ctx.newId(), ...reminder } };
		});
		const abnormal = (command.abnormal ?? []).map((cause): AbnormalCause => {
			if (!(ABNORMAL_REASONS as readonly string[]).includes(cause.reason)) {
				refuse('invalid-abnormal', `unknown abnormal reason ${String(cause.reason)}`);
			}
			return {
				reason: cause.reason,
				...(cause.characterId !== undefined
					? { characterId: characterOf(ctx, cause.characterId).id }
					: {}),
				...(cause.seatId !== undefined ? { seatId: seatOf(game, cause.seatId).seatId } : {})
			};
		});
		if (text === '' && placements.length === 0) {
			warn('no-change', 'nothing to record');
			return [];
		}
		const spent = spendFalseInfo(game, seat.seatId, characterId, abnormal, ctx);
		return [
			...placements.map((p): GameEvent => ({ type: 'ReminderAdded', ...p })),
			...spent.events,
			{
				type: 'DayEntryAdded',
				entry: {
					kind: 'info',
					entryId: ctx.newId(),
					seatId: seat.seatId,
					characterId,
					text,
					reminderIds: [...placements.map((p) => p.reminder.reminderId), ...spent.ids],
					...(abnormal.length > 0 ? { abnormal } : {})
				}
			}
		];
	},

	RemoveDayEntry(game, command) {
		const entry = entryOf(game, command.entryId);
		const events: GameEvent[] = [];
		if ((entry.kind === 'execution' || entry.kind === 'exile') && entry.died) {
			const seat = getSeat(game, entry.seatId);
			if (seat?.dead && seat.deathCause === entry.kind) {
				events.push({ type: 'DeathSet', seatId: seat.seatId, dead: false });
				if (seat.ghostVoteUsed) events.push({ type: 'GhostVoteRestored', seatId: seat.seatId });
			}
		}
		if (entry.kind === 'seat-vote' && entry.ghostVote && getSeat(game, entry.seatId)?.ghostVoteUsed)
			events.push({ type: 'GhostVoteRestored', seatId: entry.seatId });
		// What the nomination's recorded votes spent comes back with it.
		if (entry.kind === 'nomination') events.push(...releaseVotes(game, entry.votes));
		const placed =
			entry.kind === 'info'
				? entry.reminderIds
				: entry.kind === 'ability' && entry.reminderId !== undefined
					? [entry.reminderId]
					: [];
		for (const reminderId of placed) {
			if (hasPlacedReminder(game, reminderId)) events.push({ type: 'ReminderRemoved', reminderId });
		}
		events.push({ type: 'DayEntryRemoved', entryId: entry.entryId });
		return events;
	},

	NewDay(game, command, ctx, warn) {
		if (game.today.entries.length === 0 && game.today.marks === undefined) {
			warn('empty-day', 'nothing was logged since the last new day');
		}
		// Each dawn the "no" token goes on and the "yes" one comes off; the mark itself stays
		// unset until the Storyteller marks it (wiki How to Run:
		// https://wiki.bloodontheclocktower.com/Flowergirl, /Town_Crier).
		// All of a dawn's automatic token changes, which the Storyteller can turn off together.
		const gained = statsGained(game, 'eachDay').map((c): GameEvent => ({ type: 'StatSet', ...c }));
		if (command.keepReminders) return [{ type: 'DayStarted', at: ctx.now() }, ...gained];
		const tokens = marksInPlay(game, ctx.characters).flatMap((mark) =>
			tokenEvents(game, mark, false, ctx)
		);
		// Asking: the Storyteller picks which run-out reminders come off (`remindersRunOutByDawn`).
		const ended = command.askReminders ? [] : endingAt(game, 'dawn', ctx);
		return [{ type: 'DayStarted', at: ctx.now() }, ...gained, ...tokens, ...ended];
	},

	Dusk(game, command, ctx, warn) {
		// Nominations may not end while a token waits on one (the Bishop's): warn, never lock.
		for (const r of nominationsUnfinished(game, ctx.characters)) {
			const name = ctx.characters.get(r.characterId)?.name ?? r.characterId;
			warn(
				'nominations-unfinished',
				`the ${name}'s "${r.label}" is still on, so nominations may not end yet`
			);
		}
		const gained = statsGained(game, 'eachNight').map((c): GameEvent => ({
			type: 'StatSet',
			...c
		}));
		return [...gained, ...(command.keepReminders ? [] : endingAt(game, 'dusk', ctx))];
	}
};

/**
 * Warns when a player logs more of a character's day claims today than its `claimsPerDay`
 * allows (the Alsaahir's once each day): for a `guesses` claim, the notes that hold guesses.
 * Counted for the note's player, so each player bluffing the character has their own.
 */
function checkClaimsPerDay(
	game: Game,
	note: Extract<DayEntry, { kind: 'note' }>,
	ctx: EngineContext,
	warn: Warn
): void {
	const rules = rulesFor(game, note.characterId, ctx.characters);
	const limit = rules?.claimsPerDay;
	if (limit === undefined) return;
	const counts = (e: Extract<DayEntry, { kind: 'note' }>) =>
		rules?.dayClaim !== 'guesses' || (e.guesses?.length ?? 0) > 0;
	if (!counts(note)) return;
	const before = game.today.entries.filter(
		(e) =>
			e.kind === 'note' &&
			e.characterId === note.characterId &&
			e.seatId === note.seatId &&
			// A note for the coming day counts towards that day, not the one ending.
			!e.forComingDay === !note.forComingDay &&
			counts(e)
	).length;
	if (before < limit) return;
	const name = characterOf(ctx, note.characterId).name;
	warn(
		'already-used',
		limit === 1
			? `the ${name} already used it today`
			: `the ${name} may use it only ${limit} times a day`
	);
}

/** Takes off the reminders that come off once a player like `nominee` is nominated. */
function endingOnNomination(game: Game, nominee: SeatId, ctx: EngineContext): GameEvent[] {
	return remindersEndingOnNomination(game, nominee, ctx.characters).map(
		(reminderId): GameEvent => ({ type: 'ReminderRemoved', reminderId })
	);
}

/** Takes off the reminders that last only until `end` (`reminderEnds`). */
function endingAt(game: Game, end: DayTurn, ctx: EngineContext): GameEvent[] {
	return remindersEndingAt(game, end, ctx.characters).map((reminderId): GameEvent => ({
		type: 'ReminderRemoved',
		reminderId
	}));
}

/**
 * What recording an execution's `outcome` sets off: a warning when it may not apply (warn,
 * never lock), and the day use marked on the executed player when the character's use is
 * marked (`dayUse`: the Judge's once-per-game ruling). `by` is the character, and its seat
 * when one is in play.
 */
function outcomeEvents(
	game: Game,
	seatId: SeatId,
	outcome: ExecutionOutcome,
	ctx: EngineContext,
	warn: Warn
): { by: { characterId: CharacterId; seatId?: SeatId }; events: GameEvent[] } {
	const characterId = characterOf(ctx, outcome.characterId).id;
	const problem = outcomeProblem(game, seatId, outcome, ctx.characters);
	if (problem)
		warn('outcome-may-not-apply', `that ability may not decide this execution (${problem})`);
	const holder = outcomeHolder(game, outcome, ctx.characters);
	const by = { characterId, ...(holder ? { seatId: holder.seatId } : {}) };
	const marked = holder && rulesFor(game, characterId, ctx.characters)?.dayUse;
	const events =
		marked && problem !== 'used'
			? DAY_DECIDERS.UseAbility(
					game,
					{ type: 'UseAbility', seatId: holder.seatId, characterId, on: seatId },
					ctx,
					warn
				)
			: [];
	return { by, events };
}

/** Marks one of today's facts and swaps the tokens that show it. */
function markEvents(
	game: Game,
	mark: DayMark,
	value: boolean | undefined,
	ctx: EngineContext
): GameEvent[] {
	const event: GameEvent = { type: 'DayMarkSet', mark };
	if (value !== undefined) event.value = value;
	return [event, ...tokenEvents(game, mark, value, ctx)];
}

/** The token swap on each seat that shows `mark` as `value`. */
function tokenEvents(
	game: Game,
	mark: DayMark,
	value: boolean | undefined,
	ctx: EngineContext
): GameEvent[] {
	const swap = markTokenSwap(game, mark, value, ctx.characters);
	return [
		...swap.remove.map((reminderId): GameEvent => ({ type: 'ReminderRemoved', reminderId })),
		...swap.add.map((p): GameEvent => ({
			type: 'ReminderAdded',
			seatId: p.seatId,
			reminder: { reminderId: ctx.newId(), characterId: p.characterId, label: p.label }
		}))
	];
}

/**
 * False information given by a character whose `falseInfo` may make it false once (the
 * Fibbin, https://wiki.bloodontheclocktower.com/Fibbin: "loses their ability"): its
 * `spentToken` goes on its token, beside a rule character or on the seat that holds it. The
 * info entry lists the token, so removing the entry takes it back.
 */
function spendFalseInfo(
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

/**
 * A day ability any living player may use once per game, of a character no player holds
 * (`dayUse.anyone`: the Doomsayer, https://wiki.bloodontheclocktower.com/Doomsayer). Only the
 * use is logged; its kill is the Storyteller's `SetDead` with the character as cause. Warns,
 * never refuses: when its player is dead or already used it this game, when too few players
 * live (`dayUse.minAlive`), or when `on` is not a living player of its player's alignment.
 */
function anyoneUse(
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
