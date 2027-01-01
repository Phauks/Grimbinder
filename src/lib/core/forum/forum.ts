/**
 * The forum (Trevor, 2026-12-23: "a public forum where people can comment and communicate with
 * all users", and he picked "A: In the app, one list"): every post in one list, latest activity
 * first, narrowed by board, game and words. Text only, one level of replies under a reply, and
 * no votes, view counts or endless list, which UK rules for under-16s would count as addictive
 * design (2026-12-23); so the list comes in numbered pages.
 */
import { isObject } from '../data/validate.ts';
import { plainText } from '../workshop/plain-text.ts';

/**
 * Whether everyone signed in, and old enough, may use the forum. False closes it to all but
 * admins, should it ever need that.
 */
export const FORUM_OPEN: boolean = true;

/**
 * In the order the Board drop-down lists them. Only admins start a post in News; Requests asks
 * for something from the app itself.
 */
export const FORUM_BOARDS = [
	'news',
	'rulings',
	'running',
	'workshop',
	'requests',
	'general'
] as const;
export type ForumBoard = (typeof FORUM_BOARDS)[number];

/**
 * App requests (Trevor, 2026-12-25: "Yes, one board for every request", in place of the admins'
 * Feedback list): a fix, a new feature or an answer. Everyone in the forum reads the post; what
 * was sent with it (`RequestSent`), and the whole of a request kept private, only its writer and
 * the admins. Those parts stay with the reports (worker/report-box.ts), never in the forum's own
 * store, so no fault in the forum's list can show them.
 */
export const REQUEST_ASKS = ['feature', 'fix', 'answer'] as const;
export type RequestAsk = (typeof REQUEST_ASKS)[number];

/** How far a request is, or a report: `accepted` is To do, and `declined` closes it unbuilt. */
export const REQUEST_STATUSES = ['new', 'accepted', 'in-progress', 'done', 'declined'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const MAX_POST_TITLE = 120;
export const MAX_POST_TEXT = 4000;
/** The most replies one post takes. */
export const MAX_POST_REPLIES = 300;
export const POSTS_A_PAGE = 20;
export const MAX_FORUM_SEARCH = 100;
/** The most posts and replies one account writes in 24 hours, against floods and spam. */
export const POSTS_A_DAY = 5;
export const REPLIES_A_DAY = 60;
/**
 * This many people reporting a post or reply hide it from everyone but its writer and the admins,
 * until an admin has looked at it (the forum's risk papers, 2026-12-23).
 */
export const REPORTS_TO_HIDE = 3;
/** Links an account wrote in its first week stay plain text, so spam gains nothing. */
export const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60 * 1000;

/** When the forum's rules (`forum.rules.text`) last changed: people accept them again. */
export const FORUM_RULES_AT = Date.UTC(2026, 11, 23);

/** Who wrote something: never their account, which the app has no use for. */
export interface ForumWriter {
	username: string;
	/** Their profile icon as they wrote it. */
	icon: string | null;
}

/** One post, as the list shows it. */
export interface ForumPost {
	n: number;
	board: ForumBoard;
	/** The game it is about, by id; none for any game. */
	game?: string;
	/** Empty once deleted, as the writer is none. */
	title: string;
	/** Undefined once its writer or an admin deleted it: others' replies stay. */
	writer?: ForumWriter;
	at: number;
	/** The latest reply, or the post itself. */
	lastAt: number;
	replies: number;
	pinned: boolean;
	/** Takes no more replies. */
	closed: boolean;
	/** Whoever asked marked a reply as the answer. */
	settled: boolean;
	/** Only its writer and the admins see it, until an admin looked at the reports of it. */
	hidden?: true;
	/** On the App requests board. */
	request?: ForumRequest;
}

/** What a request asks for and how far it is. */
export interface ForumRequest {
	ask: RequestAsk;
	status: RequestStatus;
	/** Not in the forum: only its writer and the admins read it, and `n` is its report's number. */
	private?: true;
	/** Sent without an account, so nobody reads a reply. */
	signedOut?: true;
	/** Someone asking to help (the Contribute page), not asking for anything from the app. */
	application?: true;
}

/** What a request was sent with, for its writer and the admins. */
export interface RequestSent {
	/** Its report's number, which its script and game are fetched by. */
	report: number;
	contact?: string;
	page?: string;
	build?: string;
	device?: string;
	details?: string;
	scriptName?: string;
	hasScript?: true;
	hasGame?: true;
}

/** What anyone wrote: a post's own words, or a reply. */
export interface ForumWords {
	/** Undefined once deleted, by someone the reader blocks or is blocked by, or hidden from them. */
	writer?: ForumWriter;
	text: string;
	at: number;
	editedAt?: number;
	/** Its web addresses show as links. */
	links: boolean;
	/** The signed-in account wrote it. */
	mine: boolean;
	/** Reports hid it (`REPORTS_TO_HIDE`): its writer and the admins still see its words. */
	hidden?: true;
}

export interface ForumReply extends ForumWords {
	id: string;
	/** The reply it is under; none for a reply to the post. */
	under?: string;
	/** The writer of the post marked it as the answer. */
	settled: boolean;
}

/** `GET /api/forum/posts/<n>`: a post opened. */
export interface ForumThread {
	post: ForumPost;
	words: ForumWords;
	/** Oldest first, each followed by the replies under it. */
	replies: ForumReply[];
	/** The reader accepted the rules as they are now. */
	accepted: boolean;
	/** What a request was sent with; for its writer and the admins, while it is kept. */
	sent?: RequestSent;
}

/** `POST /api/forum/list`: in the body, so what someone looks for is in no log. */
export interface ForumListRequest {
	board?: ForumBoard;
	game?: string;
	search?: string;
	/** Only requests this far. */
	status?: RequestStatus;
	/** Only posts that reports hid, or with such a reply in them: for admins. */
	hidden?: boolean;
	/** Only the reader's own posts, their private requests among them. */
	mine?: boolean;
	/** From 1. */
	page: number;
	/**
	 * With a later page: the `asOf` its first page came with, so replies since then move no post
	 * from one page to another while someone reads on. App requests isn't held.
	 */
	asOf?: number;
}

export interface ForumList {
	/** Pinned first, then by latest activity. */
	posts: ForumPost[];
	page: number;
	pages: number;
	/** How many there are on every page together. */
	count: number;
	/** The time whose order this is, to ask for the other pages with. */
	asOf: number;
	accepted: boolean;
}

/** `POST /api/forum/posts`, and what `edit` changes on a post. */
export interface ForumPostRequest {
	board: ForumBoard;
	game?: string;
	title: string;
	text: string;
	/** What it asks for: on the App requests board, and only there. */
	ask?: RequestAsk;
}

export const FORUM_API = '/api/forum';
export const FORUM_LIST_API = `${FORUM_API}/list`;
export const FORUM_POSTS_API = `${FORUM_API}/posts`;
/** `POST { at }`: accepts the rules of that time. */
export const FORUM_RULES_API = `${FORUM_API}/rules`;

/**
 * What a post's page does, each a POST that answers with the thread after it:
 * - `reply` `{ text, under? }`
 * - `edit` a `ForumPostRequest`, or `{ reply, text }`: its writer
 * - `remove` `{ reply? }`: its writer; an admin's says why (worker/admin-act.ts `delete-post`)
 * - `settle` `{ reply }`, or null for none: the post's writer
 * - `block` `{ reply? }`: blocks who wrote it, as Friends does
 * - `pin` and `close` `{ on }`: admins
 * - `status` `{ status }`: admins, for a request
 */
export const FORUM_ACTIONS = [
	'reply',
	'edit',
	'remove',
	'settle',
	'block',
	'pin',
	'close',
	'status'
] as const;
export type ForumAction = (typeof FORUM_ACTIONS)[number];

export function postPath(n: number, action?: ForumAction): string {
	return `${FORUM_POSTS_API}/${n}${action ? `/${action}` : ''}`;
}

/** The post and action a path names, for the Worker; undefined for any other path. */
export function parsePostPath(path: string): { n: number; action?: ForumAction } | undefined {
	const match = /^\/api\/forum\/posts\/([1-9]\d{0,8})(?:\/([a-z]+))?$/.exec(path);
	if (!match) return undefined;
	if (!match[2]) return { n: Number(match[1]) };
	const action = FORUM_ACTIONS.find((a) => a === match[2]);
	return action && { n: Number(match[1]), action };
}

/**
 * A request kept private, by its report's number, for its writer and the admins at any age:
 * `reply`, `edit`, `remove` and `status`, as for a post.
 */
export const FORUM_REQUESTS_API = `${FORUM_API}/requests`;
const PRIVATE_ACTIONS: readonly ForumAction[] = ['reply', 'edit', 'remove', 'status'];

export function requestPath(id: number, action?: ForumAction): string {
	return `${FORUM_REQUESTS_API}/${id}${action ? `/${action}` : ''}`;
}

/** The private request and action a path names; undefined for any other path. */
export function parseRequestPath(path: string): { id: number; action?: ForumAction } | undefined {
	const match = /^\/api\/forum\/requests\/([1-9]\d{0,8})(?:\/([a-z]+))?$/.exec(path);
	if (!match) return undefined;
	if (!match[2]) return { id: Number(match[1]) };
	const action = PRIVATE_ACTIONS.find((a) => a === match[2]);
	return action && { id: Number(match[1]), action };
}

export const readStatus = (value: unknown) => REQUEST_STATUSES.find((status) => status === value);
/** Done or not planned: nothing more happens with it. */
export const isClosedStatus = (status: RequestStatus) => status === 'done' || status === 'declined';
const readAsk = (value: unknown) => REQUEST_ASKS.find((ask) => ask === value);
const readBoard = (value: unknown) => FORUM_BOARDS.find((board) => board === value);
const readGame = (value: unknown) =>
	typeof value === 'string' && /^[\w-]{1,40}$/.test(value) ? value : undefined;

/** A search as sent; anything it can't read is left out rather than refused. */
export function readListRequest(body: unknown): ForumListRequest {
	const v = isObject(body) ? body : {};
	const page = typeof v.page === 'number' && Number.isInteger(v.page) ? v.page : 1;
	const asOf = typeof v.asOf === 'number' && Number.isSafeInteger(v.asOf) ? v.asOf : undefined;
	return {
		board: readBoard(v.board),
		game: readGame(v.game),
		search: plainText(v.search, MAX_FORUM_SEARCH) || undefined,
		status: readStatus(v.status),
		hidden: v.hidden === true || undefined,
		mine: v.mine === true || undefined,
		page: Math.max(1, page),
		asOf
	};
}

/** A post as sent, or undefined when it can't be one. */
export function readPost(body: unknown): ForumPostRequest | undefined {
	if (!isObject(body)) return undefined;
	const board = readBoard(body.board);
	const title = plainText(body.title, MAX_POST_TITLE)?.replace(/\s+/g, ' ');
	const text = readPostText(body);
	if (!board || !title || !text) return undefined;
	if (board === 'requests') {
		const ask = readAsk(body.ask);
		return ask && { board, title, text, ask };
	}
	const game = readGame(body.game);
	return { board, title, text, ...(game && { game }) };
}

/** A post's or reply's words, or undefined when there are none or too many. */
export function readPostText(body: unknown): string | undefined {
	return (isObject(body) && plainText(body.text, MAX_POST_TEXT)) || undefined;
}

/** The reply an action is about, by id; undefined when it is about the post. */
export function readReplyId(value: unknown): string | undefined {
	return typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value) ? value : undefined;
}

/** What a post or reply has for its chat in a report (`MessageRef`), `forumLine` its line. */
export const FORUM_CHAT = 'forum';
/** A post, or one of its replies, as a report names it. */
export interface ForumPlace {
	n: number;
	reply?: string;
}
export const forumLine = ({ n, reply }: ForumPlace): string => (reply ? `${n}/${reply}` : `${n}`);
/** What a report is about; undefined when it is about nothing in the forum. */
export function reportedPost(chat: string, line: string): ForumPlace | undefined {
	const match = chat === FORUM_CHAT && /^([1-9]\d{0,8})(?:\/([0-9a-f-]{36}))?$/.exec(line);
	return match ? { n: Number(match[1]), ...(match[2] && { reply: match[2] }) } : undefined;
}

/** `replies`, oldest first, put in reading order: each followed by those under it. */
export function inReadingOrder<T extends { id: string; under?: string }>(
	replies: readonly T[]
): T[] {
	const under = Map.groupBy(replies, (reply) => reply.under);
	return (under.get(undefined) ?? []).flatMap((reply) => [reply, ...(under.get(reply.id) ?? [])]);
}
