/** What a table is made of as its maker's scripts see it (world.ts): its seats, its things, and what
 * can happen to them. */
import type { Piece } from '../../open-table/pieces.ts';
import type { Place } from '../lying.ts';
import type { Json } from '../save-json.ts';

/** Someone at the table, who plays the colour a script knows them by. */
export interface Seat {
	member: string;
	name: string;
	color: string;
	host: boolean;
}

export interface Thing {
	guid: string;
	/** As the file has it; a script's changes to its name and such are kept here. */
	save: Json;
	/** The piece it is, while it is one on the table or in a hand. */
	piece?: string;
	/** Taken off the table by a script that put it out of sight, until it comes back. */
	away?: Piece;
	at: Place;
	turned: Place;
	scale: Place;
}

export type Happening =
	| { what: 'move' | 'turn' | 'shake'; thing: Thing; by: string }
	| { what: 'spawn' | 'destroy'; thing: Thing }
	| { what: 'leave' | 'enter'; container: Thing; thing: Thing }
	| { what: 'zone-in' | 'zone-out'; zone: Thing; thing: Thing };

/** The colours a seat can have, in the order people are given them. */
export const SEAT_COLORS = [
	...['White', 'Brown', 'Red', 'Orange', 'Yellow'],
	...['Green', 'Teal', 'Blue', 'Purple', 'Pink']
] as const;

/** Whether a place is inside a zone, whichever way that is turned. */
export function within(at: Place, zone: { at: Place; turned: number; scale: Place }): boolean {
	const angle = (zone.turned * Math.PI) / 180;
	const [x, z] = [at.x - zone.at.x, at.z - zone.at.z];
	const across = x * Math.cos(angle) - z * Math.sin(angle);
	const along = x * Math.sin(angle) + z * Math.cos(angle);
	return Math.abs(across) <= zone.scale.x / 2 && Math.abs(along) <= zone.scale.z / 2;
}

/** What the file would say of a piece it doesn't have, such as a pile people made. */
export function plainSave(piece: Piece): Json {
	const names = {
		...{ card: 'Card', token: 'Custom_Tile', board: 'Custom_Board', bag: 'Bag' },
		tray: 'Custom_Board',
		...{ counter: 'Counter', clock: 'Digital_Clock' },
		die: piece.die?.sides === 2 ? 'Quarter' : `Die_${piece.die?.sides}`
	};
	const many = piece.shape === 'card' && piece.pile.length > 1;
	return {
		Name: many ? 'DeckCustom' : names[piece.shape],
		Nickname: piece.pile.length > 1 ? '' : (piece.pile[0].front.words ?? '')
	};
}

/** Whether it was rolled, or is a pile that was shuffled: as many, the same way up, another order. */
export const wasShaken = (was: Piece, now: Piece): boolean =>
	now.die
		? (now.die.rolls ?? 0) > (was.die?.rolls ?? 0)
		: now.pile.length > 1 &&
			now.pile.length === was.pile.length &&
			!!now.down === !!was.down &&
			now.rev !== was.rev;

/** How many it is made of, in its pile and in the bag. */
export const countAll = (piece: Piece): number => piece.pile.length + (piece.inside?.length ?? 0);

/** Whether this pile or bag has the one of that name in it. */
export const holds = (piece: Piece, guid: string): boolean =>
	(piece.pile.length > 1 && piece.pile.some((sides) => sides.guid === guid)) ||
	(piece.inside ?? []).some(
		(item) => item.guid === guid || (item.pile.length === 1 && item.pile[0].guid === guid)
	);
