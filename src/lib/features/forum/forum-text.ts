import { resolve } from '$app/paths';
import {
	FORUM_BOARDS,
	REQUEST_ASKS,
	REQUEST_STATUSES,
	type ForumBoard,
	type ForumPost,
	type ForumRequest,
	type ForumWriter,
	type RequestStatus
} from '#lib/core/forum/forum.ts';
import { APP_GAMES } from '#lib/core/data/games/app-games.ts';
import { sinceText } from '#lib/features/workshop/workshop-text.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

export const boardName = (board: ForumBoard): string => t(`forum.board.${board}`);

export const boardOptions = (boards: readonly ForumBoard[] = FORUM_BOARDS) =>
	boards.map((board) => ({ value: board, label: boardName(board) }));

/** The games a post can be about: those the app has, which everyone knows by the same id. */
export const gameOptions = () => APP_GAMES.map(({ id, name }) => ({ value: id, label: name }));

export const askOptions = () =>
	REQUEST_ASKS.map((value) => ({ value, label: t(`forum.ask.${value}`) }));

/** What a request asks for, in a word or two. */
export const requestTag = ({ ask, application }: ForumRequest): string =>
	application ? t('forum.askTag.apply') : t(`forum.askTag.${ask}`);

/** How far a request is: said as a report's status is, but for one that won't be built. */
export const statusName = (status: RequestStatus): string =>
	status === 'declined' ? t('forum.notPlanned') : t(`reports.status.${status}`);
export const statusOptions = () =>
	REQUEST_STATUSES.map((value) => ({ value, label: statusName(value) }));

export const postHref = (n: number): string => resolve('/forum/[n]', { n: String(n) });
export const requestHref = (id: number): string =>
	resolve('/forum/request/[id]', { id: String(id) });
export const hrefOf = ({ n, request }: ForumPost): string =>
	request?.private ? requestHref(n) : postHref(n);

/** Who wrote it; a request can come from someone with no account, or no username yet. */
export const writerName = (writer?: ForumWriter, request?: ForumRequest): string =>
	writer?.username || t(request?.signedOut ? 'reports.signedOut' : 'reports.noUsername');

/** A post's game by name; undefined for none, or one a newer build has. */
export const gameOf = (post: ForumPost): string | undefined =>
	gameOptions().find((game) => game.value === post.game)?.label;

export const postTitle = (post: ForumPost): string => post.title || t('forum.deletedPost');

const MINUTE_MS = 60 * 1000;

/** How long ago something was written, to the minute within the hour: a talk moves that fast. */
export function agoText(at: number): string {
	const minutes = Math.floor(Math.max(0, Date.now() - at) / MINUTE_MS);
	return minutes < 60 ? intl.relative(-minutes, 'minute') : sinceText(at);
}
