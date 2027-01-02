/**
 * The grimoire's History: each entry of the engine's log as a short line of words and
 * badges, newest first, worked out from the events it recorded and the game just before
 * and after it. UI wording only; the log itself is the engine's.
 */
import { typeText } from '#lib/features/reference/game-words.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Alignment, CharacterId, PlayerName, ReminderLabel } from '#lib/core/data/index.ts';
import { applyEvents, type GameEvent, type LogEntry } from '#lib/core/engine/index.ts';
import type { StageStarts } from '#lib/features/board/game-progress.ts';
import type { DayMark } from '#lib/core/data/parts/day-mark.ts';
import type { CharacterLookup, DeathCause, Game, SeatId } from '#lib/core/model/index.ts';
import { playerStatsOf } from '#lib/core/model/player-stats.ts';
import { describeEntry as describeDayEntry } from '#lib/features/day/day-port.ts';
import { slot, splitSlots } from '#lib/features/characters/slots.ts';
import { causeCharacter, causeLabel } from './board.ts';
import { appliedEntries } from '#lib/core/engine/applied-entries.ts';
import { reminderPrompt } from '#lib/core/rules/reminders/reminder-prompts.ts';
import type { GamePhase } from '#lib/core/rules/game-phase.ts';
import { joinsGame } from '#lib/core/data/ruleset/ports.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { listed, movedTowns } from './history-towns.ts';

export type HistoryPart =
	/** Words; `seats` are the seats they name (History's filter, Trevor 2026-10-19). */
	| { kind: 'text'; text: string; seats?: SeatId[] }
	/** A seat as it was at the time: its character as a badge with its name, or its name. */
	| {
			kind: 'seat';
			seatId: SeatId;
			/** The seat's PlayerBadge text: the player's name, or "Seat 3". */
			name: PlayerName;
			characterId?: CharacterId;
			alignment?: Alignment;
	  }
	| { kind: 'character'; characterId: CharacterId }
	| { kind: 'reminder'; label: ReminderLabel; characterId: CharacterId };

export interface HistoryItem {
	/** How many log entries were applied before it: going back to it undoes the whole line. */
	from: number;
	/** How many log entries are applied once this one is (the cursor just after it). */
	cursor: number;
	/**
	 * Its place in History, 1 for the oldest line (Trevor, 2026-11-01: "give each entry a
	 * number"). Kept when History is filtered and when the entry is undone.
	 */
	number: number;
	at: number;
	parts: HistoryPart[];
	/** Undone: after the cursor, kept until a new change replaces it. */
	undone: boolean;
	/** The Storyteller who did it, in a game several of them run. */
	by?: string;
	/** The days begun once it was made (`pastDays`), for its stage (historyStage). */
	days: number;
}

/**
 * The stage of the game an entry was made in, Setup, a night or a day (Trevor, 2026-11-19:
 * History by stage): its day from the log, its night from when this device saw the night
 * begin. Without those times a night's entries are in the day before it.
 */
export function historyStage(
	item: Pick<HistoryItem, 'at' | 'days'>,
	starts: StageStarts
): GamePhase {
	const begun = item.days === 0 ? starts.game : starts.nights[item.days + 1];
	if (begun !== undefined && item.at >= begun) return { kind: 'night', number: item.days + 1 };
	return item.days === 0 ? { kind: 'setup' } : { kind: 'day', number: item.days };
}

const text = (t: string): HistoryPart => ({ kind: 'text', text: t });

function seatPart(game: Game | undefined, seatId: SeatId): HistoryPart {
	const seat = game?.seats[seatId];
	const number = (game?.seating.indexOf(seatId) ?? -1) + 1;
	const name = seat?.playerName ?? (number > 0 ? t('common.seat', { number }) : 'A seat');
	return seat?.characterId
		? { kind: 'seat', seatId, name, characterId: seat.characterId, alignment: seat.alignment }
		: { kind: 'seat', seatId, name };
}

/** A seat by its name only (a PlayerBadge), for lines where its character is the news. */
function seatName(game: Game | undefined, seatId: SeatId): HistoryPart {
	const part = seatPart(game, seatId);
	return part.kind === 'seat' ? { kind: 'seat', seatId, name: part.name } : part;
}

function reminderOn(
	game: Game | undefined,
	reminderId: string
): { seatId: SeatId; label: ReminderLabel; characterId: CharacterId } | undefined {
	for (const seatId of game?.seating ?? []) {
		const r = game!.seats[seatId].reminders.find((x) => x.reminderId === reminderId);
		if (r) return { seatId, label: r.label, characterId: r.characterId };
	}
	return undefined;
}

/** A reminder loose on the board, held by no seat. */
function looseReminderOn(
	game: Game | undefined,
	reminderId: string
): { label: ReminderLabel; characterId: CharacterId } | undefined {
	const r = game?.looseReminders.find((x) => x.reminderId === reminderId);
	return r && { label: r.label, characterId: r.characterId };
}

/** A reminder a Fabled or Loric holds, and which one. */
function ruleReminderOn(
	game: Game | undefined,
	reminderId: string
): { holder: CharacterId; label: ReminderLabel; characterId: CharacterId } | undefined {
	for (const [holder, held] of Object.entries(game?.ruleReminders ?? {})) {
		const r = held.find((x) => x.reminderId === reminderId);
		if (r) return { holder, label: r.label, characterId: r.characterId };
	}
	return undefined;
}

/** A cause as words, or the killing character as a badge. */
function causeParts(
	cause: DeathCause,
	characters: CharacterLookup,
	traveller: boolean
): HistoryPart[] {
	const characterId = causeCharacter(cause);
	return characterId
		? [{ kind: 'character', characterId }]
		: [text(causeLabel(cause, characters, traveller))];
}

/** One event as words and badges, using the game just before and just after it. */
function describeEvent(
	event: GameEvent,
	before: Game | undefined,
	after: Game,
	characters: CharacterLookup
): HistoryPart[] {
	switch (event.type) {
		case 'GameCreated':
			return [
				text(`New game: ${event.script.meta?.name || 'None'}, ${event.seatIds.length} seats`)
			];
		case 'ScriptChanged':
			return [text(`Script changed to ${event.script.meta?.name ?? 'a custom script'}`)];
		case 'SeatAdded':
			return [text('Added '), seatName(after, event.seatId)];
		case 'SeatInPlaySet':
			return [
				seatName(after, event.seatId),
				text(event.inPlay ? ' came into play' : ' taken out of play')
			];
		case 'NoPlayerSet':
			return [
				seatName(after, event.seatId),
				text(event.noPlayer ? ' has no player' : ' has a player again')
			];
		case 'SeatRemoved':
			return [text('Removed '), seatPart(before, event.seatId)];
		case 'StorytellerNameSet':
			return event.name
				? [text(`Storyteller named ${event.name}`)]
				: [text('Cleared the Storyteller’s name')];
		case 'SeatRenamed':
			return event.playerName
				? [
						seatName(before, event.seatId),
						text(' renamed '),
						{ kind: 'seat', seatId: event.seatId, name: event.playerName }
					]
				: [text('Cleared the name of '), seatName(before, event.seatId)];
		case 'CharacterAssigned':
			return [
				seatName(after, event.seatId),
				text(' is '),
				{ kind: 'character', characterId: event.characterId }
			];
		case 'CharacterCleared':
			return [text('Removed the character from '), seatPart(before, event.seatId)];
		case 'AlignmentSet':
			return [seatPart(before, event.seatId), text(` is now ${event.alignment}`)];
		case 'DeathSet': {
			const traveller = joinsGame(
				rulesetOf(after.script),
				characters.get(before?.seats[event.seatId]?.characterId ?? '')?.type
			);
			return event.dead
				? [
						seatPart(before, event.seatId),
						...(event.cause === undefined
							? [text(' died')]
							: [text(' died ('), ...causeParts(event.cause, characters, traveller), text(')')])
					]
				: [seatPart(before, event.seatId), text(' is alive again')];
		}
		case 'DeathCauseSet': {
			const traveller = joinsGame(
				rulesetOf(after.script),
				characters.get(before?.seats[event.seatId]?.characterId ?? '')?.type
			);
			return [
				seatPart(before, event.seatId),
				text(': cause of death '),
				...(event.cause === undefined
					? [text(causeLabel(undefined, characters, traveller))]
					: causeParts(event.cause, characters, traveller))
			];
		}
		case 'GhostVoteSpent':
			return [seatPart(before, event.seatId), text(' used their ghost vote')];
		case 'GhostVoteRestored':
			return [seatPart(before, event.seatId), text(' has their ghost vote again')];
		case 'StatSet': {
			const stat = before && playerStatsOf(before).find((s) => s.id === event.stat);
			return [seatPart(before, event.seatId), text(`: ${stat?.name ?? event.stat} ${event.value}`)];
		}
		case 'ReminderAdded':
			return [
				{ kind: 'reminder', label: event.reminder.label, characterId: event.reminder.characterId },
				text(' on '),
				seatPart(before, event.seatId)
			];
		case 'ReminderMoved': {
			const loose = looseReminderOn(before, event.reminderId);
			if (loose) {
				return [
					{ kind: 'reminder', label: loose.label, characterId: loose.characterId },
					text(' put on '),
					seatPart(before, event.toSeatId)
				];
			}
			const held = ruleReminderOn(before, event.reminderId);
			if (held) {
				return [
					{ kind: 'reminder', label: held.label, characterId: held.characterId },
					text(' moved from '),
					{ kind: 'character', characterId: held.holder },
					text(' to '),
					seatPart(before, event.toSeatId)
				];
			}
			const r = reminderOn(before, event.reminderId);
			return r
				? [
						{ kind: 'reminder', label: r.label, characterId: r.characterId },
						text(' moved from '),
						seatPart(before, r.seatId),
						text(' to '),
						seatPart(before, event.toSeatId)
					]
				: [text('Moved a reminder')];
		}
		case 'ReminderRemoved': {
			const loose = looseReminderOn(before, event.reminderId);
			if (loose) {
				return [
					text('Removed '),
					{ kind: 'reminder', label: loose.label, characterId: loose.characterId },
					text(' from the board')
				];
			}
			const held = ruleReminderOn(before, event.reminderId);
			if (held) {
				return [
					text('Removed '),
					{ kind: 'reminder', label: held.label, characterId: held.characterId },
					text(' from '),
					{ kind: 'character', characterId: held.holder }
				];
			}
			const r = reminderOn(before, event.reminderId);
			return r
				? [
						text('Removed '),
						{ kind: 'reminder', label: r.label, characterId: r.characterId },
						text(' from '),
						seatPart(before, r.seatId)
					]
				: [text('Removed a reminder')];
		}
		case 'SeatNoteSaved':
			return event.note.title
				? [text('Note on '), seatPart(before, event.seatId), text(`: ${event.note.title}`)]
				: [text('Note on '), seatPart(before, event.seatId)];
		case 'SeatNoteDeleted':
			return [text('Deleted a note on '), seatPart(before, event.seatId)];
		case 'SeatLookSet':
			return [text('Avatar and frame for '), seatPart(before, event.seatId)];
		case 'GameNoteSet':
			return [text(event.note.title ? `Game note: ${event.note.title}` : 'Game note')];
		case 'GameNoteDeleted':
			return [text('Deleted a game note')];
		case 'SeatsSwapped':
			return [
				text('Swapped '),
				seatPart(before, event.seatA),
				text(' and '),
				seatPart(before, event.seatB)
			];
		case 'SeatingReordered':
			return [text('Changed the seating order')];
		case 'OverrideSet':
		case 'OverrideCleared':
			return [text('Changed an override on '), seatPart(before, event.seatId)];
		// A Fabled or Loric shows as its character, any other rule by its name.
		case 'RuleAdded':
			return [
				text('Added '),
				event.rule.group ? { kind: 'character', characterId: event.rule.id } : text(event.rule.name)
			];
		case 'RuleRemoved': {
			const rule = before?.rules?.find((r) => r.id === event.ruleId);
			return [
				text('Removed '),
				!rule || rule.group ? { kind: 'character', characterId: event.ruleId } : text(rule.name)
			];
		}
		case 'RuleReminderAdded':
			return [
				{ kind: 'reminder', label: event.reminder.label, characterId: event.reminder.characterId },
				text(' on '),
				{ kind: 'character', characterId: event.characterId }
			];
		case 'ReminderMovedToRuleCharacter': {
			const r = reminderOn(before, event.reminderId) ?? ruleReminderOn(before, event.reminderId);
			const to = { kind: 'character' as const, characterId: event.characterId };
			const loose = looseReminderOn(before, event.reminderId);
			if (loose) {
				return [
					{ kind: 'reminder', label: loose.label, characterId: loose.characterId },
					text(' put on '),
					to
				];
			}
			if (!r) return [text('Moved a reminder to '), to];
			const from: HistoryPart =
				'seatId' in r ? seatPart(before, r.seatId) : { kind: 'character', characterId: r.holder };
			return [
				{ kind: 'reminder', label: r.label, characterId: r.characterId },
				text(' moved from '),
				from,
				text(' to '),
				to
			];
		}
		case 'LooseReminderPlaced':
			return [
				{ kind: 'reminder', label: event.reminder.label, characterId: event.reminder.characterId },
				text(' put on the board, not on a player')
			];
		case 'ReminderNoteSet': {
			const r = reminderOn(before, event.reminderId) ?? ruleReminderOn(before, event.reminderId);
			const what: HistoryPart = r
				? { kind: 'reminder', label: r.label, characterId: r.characterId }
				: text('a reminder');
			return event.note ? [text('Wrote on '), what] : [text('Cleared the text on '), what];
		}
		case 'ReminderEffectSet': {
			const r = reminderOn(before, event.reminderId) ?? ruleReminderOn(before, event.reminderId);
			const what: HistoryPart = r
				? { kind: 'reminder', label: r.label, characterId: r.characterId }
				: text('a reminder');
			return event.effect
				? [text('Picked what happens for '), what]
				: [text('Cleared what happens for '), what];
		}
		case 'ReminderLoosened': {
			const r = reminderOn(before, event.reminderId) ?? ruleReminderOn(before, event.reminderId);
			if (!r) return [text('Took a reminder off its holder')];
			const from: HistoryPart =
				'seatId' in r ? seatPart(before, r.seatId) : { kind: 'character', characterId: r.holder };
			return [
				{ kind: 'reminder', label: r.label, characterId: r.characterId },
				text(' taken off '),
				from,
				text(', left on the board')
			];
		}
		case 'BluffsSet':
		case 'BluffSetRemoved':
		case 'BluffSetRenamed':
			return [text(typeText('Changed the {demon_one} bluffs'))];
		case 'FakeEvilInfoSet':
			return [
				text('Changed what '),
				seatName(before, event.seatId),
				text(typeText(' is shown as the {demon_one}'))
			];
		case 'BagBuilt':
			return [text('Filled the bag')];
		case 'BagCleared':
			return [text('Emptied the bag')];
		case 'TileDrawn':
			return [seatName(before, event.seatId), text(' drew a token')];
		case 'DrawConfirmed':
			return [text('Confirmed a draw')];
		case 'DrawCancelled':
			return [text('Put a drawn token back')];
		case 'NightStepOverrideAdded':
		case 'NightStepOverrideReplaced':
		case 'NightStepOverrideRemoved':
			return [text('Changed the night order')];
		case 'DayReminderOverrideAdded':
		case 'DayReminderOverrideReplaced':
		case 'DayReminderOverrideRemoved':
			return [text('Changed the day reminders')];
		case 'DayStarted':
			return [text('Started the day')];
		case 'PrepValueSet':
			return [text('Changed the setup notes')];
		case 'StorytellerPairSet':
			return [text('Changed the Storytellers')];
		case 'StorytellerVisitSet':
			return event.storyteller === undefined
				? [text('Cleared which Storyteller '), seatName(before, event.seatId), text(' went to')]
				: [seatName(before, event.seatId), text(` went to Storyteller ${event.storyteller + 1}`)];
		case 'DayEntryAdded':
		case 'DayEntryReplaced': {
			// Seats and characters go in as slots and come back out as badges.
			const seats: SeatId[] = [];
			const name = (seatId: SeatId | undefined) => {
				if (seatId === undefined) return 'None';
				seats.push(seatId);
				return slot(`s${seats.length - 1}`);
			};
			const ids: CharacterId[] = [];
			const line = describeDayEntry(
				after,
				event.entry,
				name,
				(id) => {
					if (!id) return 'None';
					ids.push(id);
					return slot(`c${ids.length - 1}`);
				},
				characters
			);
			const parts = splitSlots(line).flatMap((part, i): HistoryPart[] => {
				if (i % 2 === 0) return part ? [text(part)] : [];
				const index = Number(part.slice(1));
				return [
					part.startsWith('s')
						? seatName(after, seats[index])
						: { kind: 'character', characterId: ids[index] }
				];
			});
			return event.type === 'DayEntryReplaced' ? [text('Changed: '), ...parts] : parts;
		}
		case 'DayEntryRemoved':
			return [text('Removed from the day log')];
		case 'DayMarkSet':
			return [text(dayMarkLine(event.mark, event.value))];
		case 'DayTallySet':
			return [
				text('Set today’s count for '),
				{ kind: 'character', characterId: event.characterId },
				text(` to ${event.count}`)
			];
		default:
			return [text('Changed the day log')];
	}
}

/** One log entry's line: its first event, or a count when it placed several reminders. */
function describeEntry(
	entry: LogEntry,
	before: Game | undefined,
	after: Game,
	characters: CharacterLookup
): HistoryPart[] {
	const [first] = entry.events;
	if (!first) return [text('No change')];
	// Moving players names the unnamed seats first (their seat numbers), so look past them.
	const swap = entry.events.find((e) => e.type === 'SeatsSwapped');
	if (swap?.type === 'SeatsSwapped')
		return [
			text('Swapped '),
			seatPart(before, swap.seatA),
			text(' and '),
			seatPart(before, swap.seatB)
		];
	if (entry.command === 'CountOff') return [text('Counted off the seats')]; // Plan J40.
	// Two players swapping characters (the Barber's, the Snake Charmer's) is one line, with the
	// characters they had.
	if (entry.command === 'SwapCharacters') {
		const [a, b] = entry.events.filter((e) => e.type === 'CharacterAssigned');
		if (a?.type === 'CharacterAssigned' && b?.type === 'CharacterAssigned')
			return [
				text('Swapped the characters of '),
				seatPart(before, a.seatId),
				text(' and '),
				seatPart(before, b.seatId)
			];
	}
	// The deal, checked before anyone sees theirs (Trevor, 2026-12-22): two swapped, or all
	// dealt again.
	if (entry.command === 'MoveDealtTiles') {
		const moved = entry.events.flatMap((e) => (e.type === 'TileDrawn' ? [e.seatId] : []));
		return moved.length === 2
			? [
					text('Swapped the characters of '),
					seatName(before, moved[0]),
					text(' and '),
					seatName(before, moved[1])
				]
			: [text('Dealt the characters again')];
	}
	// A note given to the game or a player (Trevor, 2026-11-19) is one line: whose it is now.
	if (entry.command === 'MoveNote') {
		const kept = entry.events[1];
		const title =
			kept?.type === 'SeatNoteSaved' || kept?.type === 'GameNoteSet' ? kept.note.title : '';
		const named = title ? `: ${title}` : '';
		if (kept?.type === 'SeatNoteSaved')
			return [text('Note given to '), seatPart(before, kept.seatId), text(named)];
		if (kept?.type === 'GameNoteSet') return [text(`Note given to the game${named}`)];
	}
	if (entry.command === 'AddLatePlayer') {
		const added = entry.events.flatMap((e) => (e.type === 'SeatAdded' ? [e.seatId] : []));
		const changed = entry.events.filter((e) => e.type === 'CharacterAssigned').length;
		return [
			text('Added '),
			...listed(added.map((seatId) => seatName(after, seatId))),
			text(added.length === 1 ? ' as a late player' : ' as late players'),
			...(changed ? [text(`, ${changed} changed`)] : [])
		];
	}
	if (entry.command === 'MoveBetweenTowns')
		return movedTowns(
			entry.events.flatMap((e) => (e.type === 'SeatRemoved' ? [seatPart(before, e.seatId)] : [])),
			entry.events.flatMap((e) => (e.type === 'SeatAdded' ? [seatName(after, e.seatId)] : []))
		);
	const reorder = entry.events.find((e) => e.type === 'SeatingReordered');
	if (reorder?.type === 'SeatingReordered' && before) {
		const was = before.seating;
		const now = reorder.seating;
		if (entry.command === 'RotateSeats' && now.length > 1)
			return [text(`Rotated the seats ${now[1] === was[0] ? 'clockwise' : 'anticlockwise'}`)];
		// MoveSeat: the one seat whose removal leaves the same order.
		const moved = now.find((id) => {
			const a = was.filter((x) => x !== id);
			const b = now.filter((x) => x !== id);
			return was.indexOf(id) !== now.indexOf(id) && a.every((x, i) => x === b[i]);
		});
		if (moved) return [seatPart(before, moved), text(` moved to seat ${now.indexOf(moved) + 1}`)];
	}
	// A confirmed draw says who drew which token: the draw and its confirmation are one line
	// (Trevor, 2026-10-18).
	if (first.type === 'DrawConfirmed') {
		const assigned = entry.events.find((e) => e.type === 'CharacterAssigned');
		if (assigned?.type === 'CharacterAssigned')
			return [
				seatName(after, assigned.seatId),
				text(' drew '),
				{ kind: 'character', characterId: assigned.characterId }
			];
	}
	// A used ability reads as its day log line, with whom it was used on (Trevor, 2026-10-30),
	// not as the No Ability token it placed.
	if (entry.command === 'UseAbility') {
		const logged = entry.events.find((e) => e.type === 'DayEntryAdded');
		if (logged) return describeEvent(logged, before, after, characters);
	}
	// Votes read as the nomination they were cast on, not as the ghost vote one of them spent.
	if (entry.command === 'RecordVotes') {
		const voted = entry.events.find((e) => e.type === 'DayEntryReplaced');
		// The line says the votes themselves; only taking them away reads as a change.
		if (voted?.type === 'DayEntryReplaced' && votesOf(voted))
			return describeEvent(
				{ type: 'DayEntryAdded', entry: voted.entry },
				before,
				after,
				characters
			);
		if (voted) return describeEvent(voted, before, after, characters);
	}
	if (entry.events.length > 1 && entry.events.every((e) => e.type === 'ReminderAdded')) {
		return [text(`Placed ${entry.events.length} reminders`)];
	}
	return describeEvent(first, before, after, characters);
}

/** The votes a nomination's new entry carries. */
const votesOf = (event: GameEvent | undefined) =>
	event?.type === 'DayEntryReplaced' && event.entry.kind === 'nomination'
		? event.entry.votes
		: undefined;

/** One log entry with the game just before and just after it. */
interface Step {
	entry: LogEntry;
	before: Game | undefined;
	after: Game;
}

/** The entry's only event, when it has one of this type. */
function onlyEvent<T extends GameEvent['type']>({ entry }: Step, type: T) {
	const [event, ...more] = entry.events;
	return more.length === 0 && event?.type === type
		? (event as Extract<GameEvent, { type: T }>)
		: undefined;
}

/** The seat this step marks dead, and the one it puts a reminder that marks a death on. */
const diedIn = (step: Step) =>
	step.entry.events.flatMap((e) => (e.type === 'DeathSet' && e.dead ? [e.seatId] : []))[0];
function deathReminderIn(step: Step, characters: CharacterLookup): SeatId | undefined {
	const added = onlyEvent(step, 'ReminderAdded');
	if (!added) return undefined;
	const { label, characterId } = added.reminder;
	return reminderPrompt(step.after, label, characterId, characters) === 'markDead'
		? added.seatId
		: undefined;
}

/**
 * The one line two steps in a row make when they are one thing that happened (Trevor,
 * 2026-12-23), or undefined when they are two: a nomination and its votes, a death and the
 * reminder that marks it, a reminder taken off one player and put on another, a player's name
 * and first character, a drawn token and its confirmation.
 */
function joinedLine(a: Step, b: Step, characters: CharacterLookup): HistoryPart[] | undefined {
	const line = (step: Step) => describeEntry(step.entry, step.before, step.after, characters);
	// Told by the confirmation's line (Trevor, 2026-10-18).
	const drawn = a.entry.events[0];
	const confirmed = b.entry.events[0];
	if (drawn?.type === 'TileDrawn' && confirmed?.type === 'DrawConfirmed')
		return drawn.tileId === confirmed.tileId ? line(b) : undefined;

	const voted = b.entry.events.find((e) => votesOf(e));
	if (b.entry.command === 'RecordVotes' && voted?.type === 'DayEntryReplaced') {
		const { entryId } = voted.entry;
		const same = a.entry.events.some(
			(e) =>
				(e.type === 'DayEntryAdded' || e.type === 'DayEntryReplaced') && e.entry.entryId === entryId
		);
		return same ? line(b) : undefined;
	}

	const died = diedIn(a);
	if (died !== undefined && died === deathReminderIn(b, characters)) return line(a);
	const marked = deathReminderIn(a, characters);
	if (marked !== undefined && marked === diedIn(b)) return line(b);

	const removed = onlyEvent(a, 'ReminderRemoved');
	const added = onlyEvent(b, 'ReminderAdded');
	const was = removed && reminderOn(a.before, removed.reminderId);
	if (was && added) {
		const { label, characterId } = added.reminder;
		if (was.label !== label || was.characterId !== characterId) return undefined;
		return [
			{ kind: 'reminder', label, characterId },
			text(' moved from '),
			seatPart(a.before, was.seatId),
			text(' to '),
			seatPart(b.before, added.seatId)
		];
	}

	const named = onlyEvent(a, 'SeatRenamed');
	const assigned = b.entry.events[0];
	if (named?.playerName && assigned?.type === 'CharacterAssigned') {
		const { seatId } = assigned;
		if (seatId !== named.seatId || b.before?.seats[seatId]?.characterId) return undefined;
		const number = b.after.seating.indexOf(seatId) + 1;
		return [text(`${t('common.seat', { number })}: `), seatPart(b.after, seatId)];
	}
	return undefined;
}

/**
 * The whole log as History lines, newest first; undone entries are marked. Steps in a row that
 * are one thing that happened are one line (`joinedLine`), but never across the cursor or
 * `kept`, an ended game's last change, so each line is wholly done or wholly undone.
 */
export function historyItems(
	entries: readonly LogEntry[],
	cursor: number,
	characters: CharacterLookup,
	kept = cursor
): HistoryItem[] {
	const items: HistoryItem[] = [];
	let game: Game | undefined;
	let last: Step | undefined;
	entries.forEach((entry, i) => {
		const before = game;
		game = applyEvents(game, entry.events);
		if (!game) return;
		const step: Step = { entry, before, after: game };
		const joined =
			last && i !== cursor && i !== kept ? joinedLine(last, step, characters) : undefined;
		const from = joined ? items.pop()!.from : i;
		items.push({
			from,
			cursor: i + 1,
			number: items.length + 1,
			at: entry.at,
			parts: joined ?? describeEntry(entry, before, game, characters),
			undone: i + 1 > cursor,
			days: game.pastDays.length,
			...(entry.by && { by: entry.by })
		});
		last = step;
	});
	return items.reverse();
}

/** What a change to the game `before` did, in History's words. */
export function changeParts(
	entry: LogEntry,
	before: Game | undefined,
	characters: CharacterLookup
): HistoryPart[] {
	const after = applyEvents(before, entry.events);
	return after ? describeEntry(entry, before, after, characters) : [];
}

/** One change to who a seat is during the game, for the seat sheet (Trevor, 2026-10-16). */
export type SeatChange =
	| { kind: 'character'; at: number; from: CharacterId; to: CharacterId }
	| { kind: 'alignment'; at: number; from: Alignment; to: Alignment };

/**
 * A seat's character and alignment changes, oldest first, from the applied log entries: a
 * Fang Gu jumping into an Outsider, a Snake Charmer swap, a Pit-Hag, a turned alignment.
 * The first character a seat gets is not a change; a character removed and later replaced
 * counts as one change from the old character to the new. A deal put right before anyone
 * sees theirs is no change either: the seat starts with what it ends up with.
 */
export function seatChanges(
	entries: readonly LogEntry[],
	cursor: number,
	seatId: SeatId
): SeatChange[] {
	const out: SeatChange[] = [];
	let character: CharacterId | undefined;
	let alignment: Alignment | undefined;
	const turn = (at: number, to: Alignment | undefined) => {
		if (alignment !== undefined && to !== undefined && to !== alignment)
			out.push({ kind: 'alignment', at, from: alignment, to });
		if (to !== undefined) alignment = to;
	};
	for (const entry of appliedEntries({ entries, cursor })) {
		for (const event of entry.events) {
			if (!('seatId' in event) || event.seatId !== seatId) continue;
			if (event.type === 'CharacterAssigned') {
				if (entry.command === 'MoveDealtTiles') character = alignment = undefined;
				if (character !== undefined && character !== event.characterId)
					out.push({ kind: 'character', at: entry.at, from: character, to: event.characterId });
				character = event.characterId;
				turn(entry.at, event.alignment);
			} else if (event.type === 'AlignmentSet') {
				turn(entry.at, event.alignment);
			} else if (event.type === 'SeatRemoved') {
				return [];
			}
		}
	}
	return out;
}

/**
 * The seats an entry names, so History can be filtered by player (Trevor, 2026-10-19): a
 * seat whose character changes stays one player, and two seats with one character stay two.
 */
export function itemSeats(item: HistoryItem): SeatId[] {
	return [
		...new Set(
			item.parts.flatMap((p) =>
				p.kind === 'seat' ? [p.seatId] : p.kind === 'text' ? (p.seats ?? []) : []
			)
		)
	];
}

/** A day mark's History line: marked yes, marked no, or cleared. */
const DAY_MARK_LINES: Record<DayMark, { yes: string; no: string; cleared: string }> = {
	'demon-voted': {
		yes: '{demon_one} voted',
		no: '{demon_one} did not vote',
		cleared: 'Cleared {demon_one} voted'
	},
	'minion-nominated': {
		yes: '{minion_one} nominated',
		no: 'No {minion_one} nominated',
		cleared: 'Cleared {minion_one} nominated'
	}
};
function dayMarkLine(mark: DayMark, value: boolean | undefined): string {
	const lines = DAY_MARK_LINES[mark];
	return typeText(value === undefined ? lines.cleared : value ? lines.yes : lines.no);
}
