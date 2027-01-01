/**
 * When two Storytellers change one game at the same moment: whether they did the same thing, or
 * changed the same part of it (shared-game.ts).
 */
import type { GameEvent } from '#lib/core/engine/index.ts';

/** What names the part of the game an event changes, beside its type. */
const NAMED_BY = [
	'seatId',
	'seatA',
	'reminderId',
	'tokenId',
	'ruleId',
	'entryId',
	'tileId',
	'noteId',
	'via',
	'field',
	'stat',
	'set',
	'index',
	'key'
] as const;

/** What an event adds or replaces carries its own id, which names it too. */
const HOLDS_ID = ['reminder', 'token', 'rule', 'entry', 'tile', 'note', 'override'] as const;

/** Events that undo each other change the same part. */
const SAME_PART: Partial<Record<GameEvent['type'], GameEvent['type']>> = {
	CharacterCleared: 'CharacterAssigned',
	GhostVoteRestored: 'GhostVoteSpent',
	OverrideCleared: 'OverrideSet',
	BagCleared: 'BagBuilt',
	SeatsSwapped: 'SeatingReordered',
	RuleRemoved: 'RuleAdded',
	SeatNoteDeleted: 'SeatNoteSaved',
	GameNoteDeleted: 'GameNoteSet'
};

type Fields = Record<string, unknown>;

/** The part of the game `event` changes. */
function partOf(event: GameEvent): string {
	const fields = event as unknown as Fields;
	const held = HOLDS_ID.flatMap((name) => {
		const value = fields[name];
		return typeof value === 'object' && value ? [value as Fields] : [];
	});
	const names = NAMED_BY.flatMap((name) =>
		[fields, ...held].flatMap((of) => (of[name] === undefined ? [] : [`${name}:${of[name]}`]))
	);
	// Seats in a new order are one part, whichever two swapped.
	const type = SAME_PART[event.type] ?? event.type;
	return [type, ...(type === 'SeatingReordered' ? [] : names)].join(' ');
}

/** Whether both changed the same part of the game, such as one seat's character. */
export function samePart(a: readonly GameEvent[], b: readonly GameEvent[]): boolean {
	const parts = new Set(a.map(partOf));
	return b.some((event) => parts.has(partOf(event)));
}

/** An event without the ids made for what it adds, or when it happened. */
function plain(event: GameEvent): string {
	return JSON.stringify(event, function (this: unknown, key, value: unknown) {
		if (key === 'at' || key === 'createdAt') return undefined;
		const inside = this !== event && key !== '';
		return inside && /^(reminder|token|entry|note|tile|rule)Id$/.test(key) ? undefined : value;
	});
}

/** Whether both did the same thing, such as adding one reminder to one seat. */
export function sameChange(a: readonly GameEvent[], b: readonly GameEvent[]): boolean {
	return a.length === b.length && a.every((event, i) => plain(event) === plain(b[i]));
}
