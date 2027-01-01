/**
 * The kinds of game played a round at a time with cards and a clock, on the Game designer:
 * their parts as far as they are written, and what changes them (`core/word-games/*-edit.ts`).
 */
import type { AskParts } from '#lib/core/data/ruleset/read-ask.ts';
import type { BluffParts } from '#lib/core/data/ruleset/read-bluff.ts';
import type { PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
import type { QuickParts } from '#lib/core/data/ruleset/read-quick.ts';
import type { TrickParts } from '#lib/core/data/ruleset/read-trick.ts';
import type { RoomsParts } from '#lib/core/data/ruleset/read-rooms.ts';
import { roomsDraft } from '#lib/core/two-rooms/edit.ts';
import { trickDraft } from '#lib/core/trick-games/edit.ts';
import { askDraft, withAskLines } from '#lib/core/word-games/ask-edit.ts';
import { bluffDraft } from '#lib/core/word-games/bluff-edit.ts';
import { placeDraft } from '#lib/core/word-games/place-edit.ts';
import { quickDraft } from '#lib/core/word-games/quick-edit.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Designer } from '../designer.svelte.ts';
import type { TableKind } from '../table/table-kinds.ts';
import type { RoomsShown } from './rooms-screens.ts';

const ROUND_KINDS = ['ask', 'place', 'quick', 'bluff', 'trick', 'rooms'] as const;
export type RoundKind = (typeof ROUND_KINDS)[number];

/** As many players as any played at one table may take (`read-ask.ts` and the others). */
export const MOST_PLAYERS = 20;

export const isRoundKind = (id: TableKind['id'] | undefined): id is RoundKind =>
	ROUND_KINDS.some((kind) => kind === id);

/** A game of one of the kinds, told apart by `kind`. */
export type RoundGame =
	| { kind: 'ask'; game: AskParts }
	| { kind: 'place'; game: PlaceParts }
	| { kind: 'quick'; game: QuickParts }
	| { kind: 'bluff'; game: BluffParts }
	| { kind: 'trick'; game: TrickParts }
	| ({ kind: 'rooms' } & RoomsShown);

export function roundGame(
	kind: RoundKind,
	parts: unknown,
	{ plan = 0, chosen }: { plan?: number; chosen?: number } = {}
): RoundGame {
	switch (kind) {
		case 'ask':
			return { kind, game: askDraft(parts) };
		case 'place':
			return { kind, game: placeDraft(parts) };
		case 'quick':
			return { kind, game: quickDraft(parts) };
		case 'bluff':
			return { kind, game: bluffDraft(parts) };
		case 'trick':
			return { kind, game: trickDraft(parts) };
		case 'rooms':
			return { kind, game: roomsDraft(parts), plan, chosen };
	}
}

/** Changes the game, with something for the table to read when each side wins. */
export function changeAsk(designer: Designer, change: (game: AskParts) => AskParts): void {
	const lineOf = (team: string) => t('round-designer.ask.winLine', { team });
	designer.set(['game'], withAskLines(change(askDraft(designer.gameParts)), lineOf));
}
export function changePlace(designer: Designer, change: (game: PlaceParts) => PlaceParts): void {
	designer.set(['game'], change(placeDraft(designer.gameParts)));
}
export function changeQuick(designer: Designer, change: (game: QuickParts) => QuickParts): void {
	designer.set(['game'], change(quickDraft(designer.gameParts)));
}
export function changeBluff(designer: Designer, change: (game: BluffParts) => BluffParts): void {
	designer.set(['game'], change(bluffDraft(designer.gameParts)));
}
export function changeTrick(designer: Designer, change: (game: TrickParts) => TrickParts): void {
	designer.set(['game'], change(trickDraft(designer.gameParts)));
}
export function changeRooms(designer: Designer, change: (game: RoomsParts) => RoomsParts): void {
	designer.set(['game'], change(roomsDraft(designer.gameParts)));
}
