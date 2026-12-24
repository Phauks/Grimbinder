import {
	isTraveller,
	trueCharacter,
	type Game,
	type GameNote,
	type SeatId
} from '#lib/core/model/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { neighbourFollows } from '#lib/core/rules/reminders/reminder-movement.ts';
import type { EngineContext } from '../context.ts';
import type { NoteOwner } from '../commands.ts';
import type { GameEvent } from '../events.ts';
import { applyEvents } from '../reducer.ts';
import {
	MAX_SEATS,
	nextPosition,
	offScript,
	refuse,
	seatNumberNames,
	seatOf,
	type Deciders,
	type Warn
} from './shared.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

/** The next free `n<number>` id in a list of notes. */
function nextNoteId(notes: readonly GameNote[]): string {
	return `n${notes.reduce((max, n) => Math.max(max, Number(n.noteId.slice(1)) || 0), 0) + 1}`;
}

/**
 * The note a `SetGameNote` or `SetSeatNote` writes into `notes`, trimmed, or undefined when
 * nothing changes: a new note with nothing in it is not kept. A new note takes the next
 * free `n<number>` id.
 */
function writtenNote(
	notes: readonly GameNote[] = [],
	command: { noteId?: string; title: string; text: string; hidden: boolean },
	warn: Warn
): GameNote | undefined {
	const before = command.noteId
		? (notes.find((n) => n.noteId === command.noteId) ??
			refuse('unknown-note', `no note ${command.noteId}`))
		: undefined;
	const title = command.title.trim();
	const text = command.text.trim();
	if (!before && !title && !text) {
		warn('no-change', 'a new note with nothing in it is not kept');
		return undefined;
	}
	if (
		before &&
		before.title === title &&
		before.text === text &&
		before.hidden === command.hidden
	) {
		warn('no-change', 'the note is unchanged');
		return undefined;
	}
	const noteId = before?.noteId ?? nextNoteId(notes);
	return { noteId, title, text, hidden: command.hidden };
}

/**
 * The events that put the players in `seating`: the new order, then each token that follows
 * its character's neighbours (the Tea Lady's, the No Dashii's) moving to the new neighbour,
 * with a note saying so.
 */
function reseated(
	game: Game,
	seating: SeatId[],
	reorder: GameEvent,
	ctx: EngineContext,
	warn: Warn
): GameEvent[] {
	const name = (id: SeatId) => game.seats[id].playerName ?? `Seat ${game.seating.indexOf(id) + 1}`;
	const follows = neighbourFollows(game, { ...game, seating }, ctx.characters);
	for (const f of follows) {
		const character = ctx.characters.get(f.reminder.characterId)?.name ?? f.reminder.characterId;
		warn(
			'reminder-followed',
			`${character}’s ${f.reminder.label} moved from ${name(f.fromSeatId)} to ${name(f.toSeatId)}, the new neighbour.`
		);
	}
	return [
		reorder,
		...follows.map((f): GameEvent => ({
			type: 'ReminderMoved',
			reminderId: f.reminderId,
			toSeatId: f.toSeatId
		}))
	];
}

/**
 * Warns at one swap more than a living player's character allows today (`seatSwapsPerDay`, the
 * Matron's three). Before the first dawn nothing is counted: that is the Storyteller seating
 * the players.
 */
function checkSeatSwaps(game: Game, ctx: EngineContext, warn: Warn): void {
	if (game.pastDays.length === 0) return;
	for (const seatId of game.seating) {
		if (game.seats[seatId].dead) continue;
		const id = trueCharacter(game, seatId, ctx.characters);
		const limit =
			id === undefined ? undefined : rulesFor(game, id, ctx.characters)?.seatSwapsPerDay;
		if (limit === undefined || (game.today.swaps ?? 0) < limit) continue;
		const name = ctx.characters.get(id!)?.name ?? id;
		warn('already-used', `the ${name} may swap seats only ${limit} times a day`);
		return;
	}
}

/** Seats, the script, the Storyteller name and game notes. */
export const SEATS_DECIDERS: Deciders<
	| 'ChangeScript'
	| 'AddSeat'
	| 'SetInPlay'
	| 'SetNoPlayer'
	| 'RemoveSeat'
	| 'RenameSeat'
	| 'SetStorytellerName'
	| 'SetSeatNote'
	| 'DeleteSeatNote'
	| 'SetSeatLook'
	| 'SetGameNote'
	| 'DeleteGameNote'
	| 'MoveNote'
	| 'SwapSeats'
	| 'RotateSeats'
	| 'MoveSeat'
	| 'CountOff'
> = {
	ChangeScript(game, command, ctx, warn) {
		if (JSON.stringify(command.script) === JSON.stringify(game.script)) {
			warn('no-change', 'that is already the script');
			return [];
		}
		for (const id of offScript(game, command.script, ctx)) {
			const name = ctx.characters.get(id)?.name ?? id;
			warn('not-on-script', `${name} is not on the script`, [id]);
		}
		return [{ type: 'ScriptChanged', script: command.script }];
	},

	AddSeat(game, command, ctx, warn) {
		const position = command.position ?? game.seating.length;
		if (!Number.isInteger(position) || position < 0 || position > game.seating.length) {
			refuse('invalid-position', `position must be from 0 to ${game.seating.length}`);
		}
		if (game.seating.length >= MAX_SEATS) {
			refuse('invalid-player-count', `a game has at most ${MAX_SEATS} seats`);
		}
		const playerName = command.playerName?.trim() || undefined;
		const event: GameEvent = { type: 'SeatAdded', seatId: ctx.newId(), position };
		if (playerName !== undefined) event.playerName = playerName;
		if (command.notInPlay) event.notInPlay = true;
		if (command.notInPlay || game.pastDays.length > 0) {
			event.late = true;
			if (rulesetOf(game.script).latePlayers.join !== 'any-time')
				warn('late-player-in-play', 'this game takes no new players once it has started');
		}
		return [event];
	},

	SetInPlay(game, command, ctx, warn) {
		const events: GameEvent[] = [];
		for (const id of new Set(command.seatIds)) {
			const seat = seatOf(game, id);
			if (!seat.notInPlay === command.inPlay) continue;
			// Only a Traveller sits out (Trevor, 2026-11-02); a seat with no character yet may be
			// an arriving one. The Storyteller still can, with a warning.
			if (
				!command.inPlay &&
				seat.characterId !== undefined &&
				!isTraveller(game, seat.seatId, ctx.characters)
			) {
				warn('not-traveller', 'only {traveller_a} can be not in play');
			}
			events.push({ type: 'SeatInPlaySet', seatId: seat.seatId, inPlay: command.inPlay });
		}
		if (events.length === 0) warn('no-change', 'nothing changes');
		return events;
	},

	SetNoPlayer(game, command, _ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (!!seat.noPlayer === command.noPlayer) {
			warn('no-change', 'nothing changes');
			return [];
		}
		return [{ type: 'NoPlayerSet', seatId: seat.seatId, noPlayer: command.noPlayer }];
	},

	RemoveSeat(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const events: GameEvent[] = [];
		if (seat.characterId !== undefined) {
			warn('seat-has-character', 'the removed seat had a character');
		}
		for (const tile of Object.values(game.bag?.tiles ?? {})) {
			if (tile.drawnBySeat === seat.seatId && !tile.confirmed) {
				warn('draw-cancelled', 'the tile this player was holding went back in the bag');
				events.push({
					type: 'DrawCancelled',
					tileId: tile.tileId,
					position: nextPosition(game.bag!.order.length, ctx)
				});
			}
		}
		events.push({ type: 'SeatRemoved', seatId: seat.seatId });
		return events;
	},

	RenameSeat(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const playerName = command.playerName?.trim() || undefined;
		if (playerName === seat.playerName) {
			warn('no-change', 'the name is unchanged');
			return [];
		}
		const event: GameEvent = { type: 'SeatRenamed', seatId: seat.seatId };
		if (playerName !== undefined) event.playerName = playerName;
		return [event];
	},

	SetStorytellerName(game, command, ctx, warn) {
		const name = command.name?.trim() || undefined;
		if (name === game.storytellerName) {
			warn('no-change', 'the name is unchanged');
			return [];
		}
		const event: GameEvent = { type: 'StorytellerNameSet' };
		if (name !== undefined) event.name = name;
		return [event];
	},

	SetSeatNote(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const note = writtenNote(seat.notes, command, warn);
		return note ? [{ type: 'SeatNoteSaved', seatId: seat.seatId, note }] : [];
	},

	DeleteSeatNote(game, command) {
		const seat = seatOf(game, command.seatId);
		if (!seat.notes?.some((n) => n.noteId === command.noteId))
			refuse('unknown-note', `no note ${command.noteId}`);
		return [{ type: 'SeatNoteDeleted', seatId: seat.seatId, noteId: command.noteId }];
	},

	SetSeatLook(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		if (command.avatar === seat.avatar && command.frame === seat.frame) {
			warn('no-change', 'the look is unchanged');
			return [];
		}
		const event: GameEvent = { type: 'SeatLookSet', seatId: seat.seatId };
		if (command.avatar !== undefined) event.avatar = command.avatar;
		if (command.frame !== undefined) event.frame = command.frame;
		return [event];
	},

	SetGameNote(game, command, ctx, warn) {
		const note = writtenNote(game.notes, command, warn);
		return note ? [{ type: 'GameNoteSet', note }] : [];
	},

	DeleteGameNote(game, command) {
		if (!game.notes?.some((n) => n.noteId === command.noteId))
			refuse('unknown-note', `no note ${command.noteId}`);
		return [{ type: 'GameNoteDeleted', noteId: command.noteId }];
	},

	MoveNote(game, command, ctx, warn) {
		const notesOf = (owner: NoteOwner) =>
			owner === 'game' ? (game.notes ?? []) : (seatOf(game, owner).notes ?? []);
		const note =
			notesOf(command.from).find((n) => n.noteId === command.noteId) ??
			refuse('unknown-note', `no note ${command.noteId}`);
		const to = notesOf(command.to);
		if (command.from === command.to) {
			warn('no-change', 'the note is already there');
			return [];
		}
		const moved = { ...note, noteId: nextNoteId(to) };
		return [
			command.from === 'game'
				? { type: 'GameNoteDeleted', noteId: note.noteId }
				: { type: 'SeatNoteDeleted', seatId: command.from, noteId: note.noteId },
			command.to === 'game'
				? { type: 'GameNoteSet', note: moved }
				: { type: 'SeatNoteSaved', seatId: command.to, note: moved }
		];
	},

	SwapSeats(game, command, ctx, warn) {
		const a = seatOf(game, command.seatA);
		const b = seatOf(game, command.seatB);
		if (a.seatId === b.seatId) refuse('same-seat', 'choose two different seats');
		const seating = game.seating.map((id) =>
			id === a.seatId ? b.seatId : id === b.seatId ? a.seatId : id
		);
		checkSeatSwaps(game, ctx, warn);
		const swap: GameEvent = { type: 'SeatsSwapped', seatA: a.seatId, seatB: b.seatId };
		return [...seatNumberNames(game), ...reseated(game, seating, swap, ctx, warn)];
	},

	RotateSeats(game, command, ctx, warn) {
		const { seating } = game;
		if (command.direction !== 'clockwise' && command.direction !== 'anticlockwise') {
			refuse('invalid-direction', 'rotate clockwise or anticlockwise');
		}
		if (seating.length < 2) {
			warn('no-change', 'there are fewer than 2 seats');
			return [];
		}
		const rotated =
			command.direction === 'clockwise'
				? [seating[seating.length - 1], ...seating.slice(0, -1)]
				: [...seating.slice(1), seating[0]];
		return [...seatNumberNames(game), { type: 'SeatingReordered', seating: rotated }];
	},

	MoveSeat(game, command, ctx, warn) {
		const seat = seatOf(game, command.seatId);
		const { position } = command;
		const last = game.seating.length - 1;
		if (!Number.isInteger(position) || position < 0 || position > last) {
			refuse('invalid-position', `position must be from 0 to ${last}`);
		}
		if (game.seating.indexOf(seat.seatId) === position) {
			warn('no-change', 'the player is already there');
			return [];
		}
		const seating = game.seating.filter((id) => id !== seat.seatId);
		seating.splice(position, 0, seat.seatId);
		return [
			...seatNumberNames(game),
			...reseated(game, seating, { type: 'SeatingReordered', seating }, ctx, warn)
		];
	},

	CountOff(game, command, ctx, warn) {
		const listed = command.seats.flatMap((s) => (s.seatId ? [s.seatId] : []));
		const all =
			listed.length === game.seating.length &&
			new Set(listed).size === listed.length &&
			listed.every((id) => Object.hasOwn(game.seats, id));
		if (!all) refuse('invalid-position', 'every seat at the table must be listed once');
		if (command.seats.length > MAX_SEATS) {
			refuse('invalid-player-count', `a game has at most ${MAX_SEATS} seats`);
		}
		const events: GameEvent[] = [];
		let position = game.seating.length;
		const seating = command.seats.map((entry) => {
			const playerName = entry.playerName?.trim() || undefined;
			if (!entry.seatId) {
				const event: GameEvent = { type: 'SeatAdded', seatId: ctx.newId(), position: position++ };
				if (playerName) event.playerName = playerName;
				events.push(event);
				return event.seatId;
			}
			if (playerName && playerName !== game.seats[entry.seatId].playerName)
				events.push({ type: 'SeatRenamed', seatId: entry.seatId, playerName });
			return entry.seatId;
		});
		// Neighbours' reminders follow on the table with its new seats in it.
		const grown = applyEvents(game, events)!;
		const same = seating.every((id, i) => grown.seating[i] === id);
		if (same && events.length === 0) {
			warn('no-change', 'everyone is already in that seat');
			return [];
		}
		return same
			? events
			: [...events, ...reseated(grown, seating, { type: 'SeatingReordered', seating }, ctx, warn)];
	}
};
