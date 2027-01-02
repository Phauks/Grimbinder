/**
 * The address of the page a deck's or a bag's contents are edited on, and which of them is open:
 * their places in the table's file. A table being made is on this device alone, so it leads
 * nowhere on another.
 */
import { resolve } from '$app/paths';

/** Under a deck's page, where a sheet of cards is cut up for it. */
export const SHEET = 'sheet';
type Under = number | typeof SHEET;

export function heldPage(piece: number, under?: Under) {
	const rest = under === undefined ? '' : `.${under === SHEET ? SHEET : under + 1}`;
	return resolve(`/game-designer/cards#${piece + 1}${rest}`);
}

export function readHeldAddress(hash: string): { piece: number; under?: Under } | undefined {
	const [, piece, under] = /^#(\d+)(?:\.(\d+|sheet))?$/.exec(hash) ?? [];
	if (!Number(piece)) return undefined;
	const at = Number(piece) - 1;
	if (under === SHEET) return { piece: at, under };
	return { piece: at, ...(Number(under) ? { under: Number(under) - 1 } : {}) };
}
