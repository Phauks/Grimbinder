import { FORUM_BOARDS, type ForumBoard, type ForumPost } from '#lib/core/forum/forum.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import { TABLE_GAMES } from '#lib/features/modes/table-games.ts';
import { sinceText } from '#lib/features/workshop/workshop-text.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

export const boardName = (board: ForumBoard): string => t(`forum.board.${board}`);

export const boardOptions = (boards: readonly ForumBoard[] = FORUM_BOARDS) =>
	boards.map((board) => ({ value: board, label: boardName(board) }));

/** The games a post can be about: those the app has, which everyone knows by the same id. */
export const gameOptions = () =>
	[...ALL_RULESETS, ...TABLE_GAMES].map(({ id, name }) => ({ value: id, label: name }));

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
