/** Posts and replies someone started and hasn't sent, each in its own place (typed-words.ts). */
import {
	FORUM_BOARDS,
	REQUEST_ASKS,
	type ForumBoard,
	type RequestAsk
} from '#lib/core/forum/forum.ts';
import { asWords, typedWords } from './typed-words.ts';

const words = typedWords('grim-games:forum-words');
/** The replies started longest ago go first. */
const MOST = 20;

export interface PostWords {
	board: ForumBoard;
	game?: string;
	ask: RequestAsk;
	title: string;
	text: string;
}

type Reply = [to: string, text: string];

function replies(): Reply[] {
	const kept = words.read()?.replies;
	return Array.isArray(kept)
		? kept.filter(
				(each): each is Reply =>
					Array.isArray(each) && typeof each[0] === 'string' && typeof each[1] === 'string'
			)
		: [];
}

export function keptPost(): PostWords | undefined {
	const kept = words.read()?.post as Partial<Record<keyof PostWords, unknown>> | undefined;
	const board = FORUM_BOARDS.find((each) => each === kept?.board);
	return (
		board && {
			board,
			game: asWords(kept?.game) || undefined,
			ask: REQUEST_ASKS.find((each) => each === kept?.ask) ?? 'fix',
			title: asWords(kept?.title),
			text: asWords(kept?.text)
		}
	);
}

function keep(next: { post?: PostWords; replies: Reply[] }): void {
	words.keep(next.post || next.replies.length ? next : undefined);
}

/** Keeps a new post; with nothing typed, or once sent, nothing. */
export function keepPost(typed: PostWords | undefined): void {
	keep({ post: typed && (typed.title || typed.text) ? typed : undefined, replies: replies() });
}

/** What a reply is to: a post or a private request, and someone's reply in it. */
export const replyPlace = (n: number, kept: boolean, under?: string) =>
	[kept ? `request-${n}` : String(n), under].filter(Boolean).join('/');

export const keptReply = (to: string): string =>
	replies().find(([place]) => place === to)?.[1] ?? '';

/** Keeps a reply; with nothing typed, or once sent, nothing. */
export function keepReply(to: string, text: string): void {
	const others = replies().filter(([place]) => place !== to);
	const next: Reply[] = text.trim() ? [...others, [to, text]] : others;
	keep({ post: keptPost(), replies: next.slice(-MOST) });
}
