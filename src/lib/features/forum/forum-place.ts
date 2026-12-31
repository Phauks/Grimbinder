/**
 * Where someone is in the forum's list, in the address after `#` (Trevor picked it, 2026-12-31):
 * so the browser's Back, a reload and a link keep the board and page. After the `#`, no server
 * log has what someone looked for.
 */
import {
	FORUM_BOARDS,
	MAX_FORUM_SEARCH,
	readStatus,
	type ForumListRequest
} from '#lib/core/forum/forum.ts';

export type ListPlace = Omit<ForumListRequest, 'asOf'>;

export const FIRST_PLACE: ListPlace = { page: 1 };

/** In place of a board: someone's own posts, and for admins what reports hid. */
export const MINE = 'mine';
export const HIDDEN = 'hidden';

/** The list's address after the page's own; empty for every post, from the first page. */
export function placeHash({ board, mine, hidden, game, status, search, page }: ListPlace): string {
	const parts = new URLSearchParams();
	const from = mine ? MINE : hidden ? HIDDEN : board;
	if (from) parts.set('board', from);
	if (game) parts.set('game', game);
	if (status) parts.set('status', status);
	const find = search?.trim().slice(0, MAX_FORUM_SEARCH);
	if (find) parts.set('find', find);
	if (page > 1) parts.set('page', String(page));
	const text = parts.toString();
	return text && `#${text}`;
}

/** The place an address names; whatever it can't read is left out. */
export function readPlace(hash: string): ListPlace {
	const parts = new URLSearchParams(hash.replace(/^#/, ''));
	const from = parts.get('board');
	const board = FORUM_BOARDS.find((each) => each === from);
	const game = parts.get('game');
	const status = readStatus(parts.get('status'));
	const search = parts.get('find')?.slice(0, MAX_FORUM_SEARCH);
	const page = Number(parts.get('page'));
	return {
		...(board && { board }),
		...(from === MINE && { mine: true }),
		...(from === HIDDEN && { hidden: true }),
		...(game && { game }),
		...(status && { status }),
		...(search && { search }),
		page: Number.isSafeInteger(page) && page > 1 ? page : 1
	};
}
