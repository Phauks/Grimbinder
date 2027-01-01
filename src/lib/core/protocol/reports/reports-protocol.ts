/**
 * In-app reports (Trevor, 2026-10-17): bugs, enhancement requests and the other kinds the
 * GitHub issue forms offer, sent to our Worker instead of GitHub so nobody needs an account.
 * Shared by the app and the Worker (worker/reports.ts).
 *
 *   POST   /api/reports              body: ReportDraft            -> 201 { id }
 *   GET    /api/reports              (signed in)                  -> 200 ReportList
 *   PATCH  /api/reports/<id>         (admin) { status }           -> 204
 *   DELETE /api/reports/<id>         (admin)                      -> 204
 *   GET    /api/reports/<id>/script  (admin, or its sender)       -> 200 the script's JSON
 *   DELETE /api/reports/<id>/message (admin)                      -> 204, deletes the message
 *   GET    /api/reports/<id>/game    (admin, or its sender)       -> 200 the game file
 *
 * Triage needs a signed-in admin, one on the team (admin/team-protocol.ts)
 * (Trevor, 2026-10-22: no admin key, admin is inherent by user type); otherwise it answers 404.
 * A moderator reads those about what people wrote or showed (worker/moderator.ts), any other
 * signed-in account its own. Kinds that ask something of the app are sent here too
 * when they are kept private, and read on the forum's App requests board (Trevor, 2026-12-25;
 * worker/requests.ts).
 */
import {
	FORUM_CHAT,
	REQUEST_STATUSES,
	type RequestAsk,
	type RequestStatus
} from '#lib/core/forum/forum.ts';
import { groupOfChat } from '#lib/core/protocol/messages/messages-protocol.ts';
import { isReportRule, type ReportRule } from './report-rules.ts';

export const REPORTS_API = '/api/reports';

/**
 * The same kinds as `.github/ISSUE_TEMPLATE/`, and a Workshop item (Trevor, 2026-12-18:
 * "allow reporting on each workshop item"), which is for the admins, not GitHub. `removal` is
 * harmful or private content someone wants taken down (Trevor, 2026-12-22; the Terms page).
 * `security` is a hole someone found, told to us before anyone else (the Security page). `word`
 * is a word the app stopped by mistake (core/words), and `picture` one the picture check held,
 * for an admin to look at (core/protocol/pictures/picture-check.ts). `apply` is someone asking to
 * help (the Contribute page): a private request, read by its sender and the admins alone.
 */
export const REPORT_KINDS = [
	'bug',
	'enhancement',
	'rules',
	'data',
	'question',
	'workshop',
	'removal',
	'security',
	'word',
	'picture',
	'apply'
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/**
 * Asking to help. It is kept and answered as a private request, but it is about a person, not the
 * app, so admin API keys never read it as feedback (worker/admin-keys.ts).
 */
export const APPLY_KIND = 'apply' satisfies ReportKind;

/**
 * Kinds only the admins and the sender read, never the other signed-in accounts: a report of
 * harm names people and says what was done to them, and a security problem stays private until
 * it is fixed.
 */
export const PRIVATE_REPORT_KINDS: readonly ReportKind[] = [
	'removal',
	'security',
	'workshop',
	'word',
	'picture'
];

/** What a kind asks for on the forum's App requests board; errors in rules and data want a fix. */
const ASK_OF: Partial<Record<ReportKind, RequestAsk>> = {
	enhancement: 'feature',
	question: 'answer'
};
export const askOf = (kind: ReportKind): RequestAsk => ASK_OF[kind] ?? 'fix';
export const KIND_OF: Record<RequestAsk, ReportKind> = {
	fix: 'bug',
	feature: 'enhancement',
	answer: 'question'
};

/** Kinds that say which of the Terms' rules was broken (`ReportDraft.rule`). */
export const RULE_REPORT_KINDS: readonly ReportKind[] = ['removal', 'workshop'];

/**
 * The usual work flow (Trevor, 2026-10-27: "look at what programmers usually use"): New
 * (not looked at yet), To do (`accepted`), In progress, Done, and Won't fix (`declined`).
 * The stored ids stay as they were, so reports and older apps keep reading them.
 */
export const REPORT_STATUSES = REQUEST_STATUSES;
export type ReportStatus = RequestStatus;

/** Done and Won't fix: the report lists under Reports' Closed tab (Trevor, 2026-11-16). */
export { isClosedStatus } from '#lib/core/forum/forum.ts';

export const REPORT_LIMITS = {
	title: 120,
	body: 4000,
	details: 12_000,
	contact: 200,
	page: 200,
	build: 200,
	device: 400,
	scriptName: 200,
	/** The script's JSON text: room for big homebrew scripts, not for embedded images. */
	script: 200_000,
	/**
	 * The game file's JSON text: as much as a room sends of a whole game (MAX_GRIMOIRE_BYTES in
	 * core/sync/shared-grimoire.ts; the Worker reads this file without the app's imports).
	 */
	game: 1024 * 1024
} as const;

/**
 * The most a report's request may hold: the script's and the game's text, up to four times as
 * long once their quotes and letters are written as JSON in UTF-8.
 */
export const MAX_REPORT_BYTES = 4 * (REPORT_LIMITS.script + REPORT_LIMITS.game);

/** In place of a line's id in a `MessageRef`: the name of the channel, or of the chat itself. */
export const CHANNEL_NAME_LINE = 'name';
/** The same for a heading of a group, its chat the group's: this, then the heading's number. */
export const headingLine = (heading: number): string => `heading-${heading}`;
/** The heading a `MessageRef`'s line names; undefined for any other line. */
export function headingOfLine(line: string): number | undefined {
	const found = /^heading-([1-9]\d{0,8})$/.exec(line);
	return found ? Number(found[1]) : undefined;
}
/** What a group's poll has for its chat in a `MessageRef`: this, then the group's code. */
export const POLL_CHAT = 'poll-';

/**
 * A message between accounts (features/messages), as its chat counts it, or a channel's or chat's name
 * (CHANNEL_NAME_LINE in place of the line) or a heading's (headingLine), or a group's poll (POLL_CHAT, its number the line),
 * or a post or reply in the forum (core/forum/forum.ts `forumLine`).
 */
export interface MessageRef {
	chat: string;
	line: string;
}

/**
 * What a report can be about: an account (by username or id), a live game (by its room's code),
 * a group (by its code), a Workshop item, an event on the Events page or a scheduled game (by
 * its id).
 */
export const REPORT_TARGETS = ['account', 'game', 'group', 'item', 'event', 'scheduled'] as const;
export type ReportTargetKind = (typeof REPORT_TARGETS)[number];

/** What the app says a report is about; the server looks it up (worker/report-about.ts). */
export interface ReportTarget {
	kind: ReportTargetKind;
	id: string;
	/** Someone in that game rather than the game: their seat, or the id they speak under. */
	person?: string;
	/** What they wrote there, as several Storytellers may have written as one. */
	line?: string;
	/** The item's unpublished draft (core/drafts/), from someone who works on it. */
	draft?: true;
}

/** What a report turned out to be about; a post comes from the words reported (`MessageRef`). */
export type ReportSubjectKind = ReportTargetKind | 'post';

/** What a listed report is about, for the admins. */
export interface ReportSubject {
	kind: ReportSubjectKind;
	/** Empty for an account a moderator reads about. */
	id: string;
	/** Its name when the report came; empty when it has none. */
	name: string;
	/** An item's draft: the report has a copy of it as it was then (`reportDraftPath`). */
	draft?: true;
	/**
	 * The account it is, or that answers for it: a group's owner, a game's host. Left out when
	 * nobody signed in does, or that account is gone.
	 */
	account?: {
		/** Not for a moderator, like the two after the username. */
		id?: string;
		username?: string;
		createdAt?: number;
		/** Reports about the same account from before this one. */
		earlier?: number;
		/** An admin deleted it, and Accounts can still keep it. */
		closed?: true;
	};
	/** A group an admin deleted, until it is erased at this time. */
	closed?: number;
}

/**
 * What a call recording has for its chat in a `MessageRef`, its id the line
 * (worker/room-record.ts), so an admin can delete it (consent wording, condition 9).
 */
export const RECORDING_CHAT = 'recording';

/**
 * What a live stream of a game has for its chat in a `MessageRef`, its room's code the line
 * (hidden: test builds only, worker/stream-report.ts), so an admin can end it.
 */
export const STREAM_CHAT = 'stream';

/** What a `MessageRef` names, when it isn't a message. */
export type ReportedThing =
	'channel' | 'heading' | 'chat' | 'poll' | 'post' | 'recording' | 'stream';
export function reportedThing({ chat, line }: MessageRef): ReportedThing | undefined {
	if (chat === FORUM_CHAT) return 'post';
	if (chat === STREAM_CHAT) return 'stream';
	if (chat === RECORDING_CHAT) return 'recording';
	if (chat.startsWith(POLL_CHAT)) return 'poll';
	if (headingOfLine(line) !== undefined) return 'heading';
	if (line !== CHANNEL_NAME_LINE) return undefined;
	return groupOfChat(chat) === undefined ? 'chat' : 'channel';
}

/** What the app sends. `details` is only there when the person chose to include it. */
export interface ReportDraft {
	kind: ReportKind;
	title: string;
	body: string;
	details?: string;
	contact?: string;
	page?: string;
	build?: string;
	/** The browser's own description (user agent). */
	device?: string;
	/**
	 * The script it was sent from, in TPI's JSON (Trevor, 2026-10-22), with its name. Only the
	 * script: the game, its players and notes go only as `game`.
	 */
	script?: string;
	scriptName?: string;
	/**
	 * The game it was sent from (Trevor, 2026-10-30: "even if mid-game, so we can exactly walk
	 * through"), only when the Storyteller turns it on: the saved game with its whole History,
	 * and where the board draws its seats and reminders (`ReportGameFile`), as JSON.
	 */
	game?: string;
	/** The message between accounts it is about, so an admin can delete that one message. */
	message?: MessageRef;
	/** What else it is about, so an admin can open it and act on it. */
	about?: ReportTarget;
	/** Which rule was broken, for `RULE_REPORT_KINDS`. */
	rule?: ReportRule;
	/**
	 * Made on the device when the report is saved to send (outbox.svelte.ts), so a report
	 * sent again after a dropped connection is stored once (`isSendId`).
	 */
	sendId?: string;
}

/** A listed report: the script and game are fetched on their own (`reportScriptPath`). */
export interface Report extends Omit<
	ReportDraft,
	'script' | 'game' | 'message' | 'about' | 'sendId'
> {
	id: number;
	status: ReportStatus;
	createdAt: number;
	/** Sent while signed in to an account; reports sent signed out are for admins only. */
	fromAccount?: boolean;
	/** The sender's username today, when the account has one. */
	reporter?: string;
	/** Sent from the account reading the list. */
	mine?: boolean;
	/** Sent with a script; its name is in `scriptName` for those who may see it. */
	hasScript?: boolean;
	/** Sent with its game (`reportGamePath`), for those who may see it. */
	hasGame?: boolean;
	/**
	 * The message it is about, for the admins: its words, as our server read them when the report
	 * came, so nobody can have an admin delete some other message; and whether it was deleted.
	 */
	message?: { text: string; deleted?: true; about?: ReportedThing };
	/** What it is about, for the admins: a reported message's is the account that wrote it. */
	about?: ReportSubject;
	/** A moderator sent it to the admins. */
	forAdmins?: true;
}

/** What the list shows the reader: everything to an admin, else the public part (above). */
export interface ReportList {
	reports: Report[];
	/** The reader may triage (status, delete, admins). */
	admin: boolean;
	/** The reader is a moderator: the reports not `mine` are theirs to answer. */
	moderator?: true;
}

export interface CreatedReport {
	id: number;
}

/** What a report was sent with: shown only to its sender and the admins. */
export const REPORT_OPTIONAL_FIELDS = [
	'details',
	'contact',
	'page',
	'build',
	'device',
	'scriptName'
] as const;

export function isReportKind(value: unknown): value is ReportKind {
	return (REPORT_KINDS as readonly unknown[]).includes(value);
}

export function isReportStatus(value: unknown): value is ReportStatus {
	return (REPORT_STATUSES as readonly unknown[]).includes(value);
}

function optional(value: unknown, max: number): string | undefined | false {
	if (value === undefined || value === null) return undefined;
	if (typeof value !== 'string' || value.length > max) return false;
	const trimmed = value.trim();
	return trimmed === '' ? undefined : trimmed;
}

/** A well-formed draft, or why not. Used by the Worker; the form enforces the same limits. */
export function parseReportDraft(raw: unknown): ReportDraft | { error: string } {
	if (typeof raw !== 'object' || raw === null) return { error: 'Not a report' };
	const input = raw as Record<string, unknown>;
	if (!isReportKind(input.kind)) return { error: 'Unknown kind' };
	const title = typeof input.title === 'string' ? input.title.trim() : '';
	const body = typeof input.body === 'string' ? input.body.trim() : '';
	if (!title || title.length > REPORT_LIMITS.title) return { error: 'Bad title' };
	if (!body || body.length > REPORT_LIMITS.body) return { error: 'Bad description' };
	const draft: ReportDraft = { kind: input.kind, title, body };
	for (const key of REPORT_OPTIONAL_FIELDS) {
		const value = optional(input[key], REPORT_LIMITS[key]);
		if (value === false) return { error: `Bad ${key}` };
		if (value !== undefined) draft[key] = value;
	}
	if (input.script !== undefined && input.script !== null) {
		if (!isScriptJson(input.script)) return { error: 'Bad script' };
		draft.script = input.script;
	} else {
		delete draft.scriptName;
	}
	if (input.game !== undefined && input.game !== null) {
		if (!isGameJson(input.game)) return { error: 'Bad game' };
		draft.game = input.game;
	}
	if (input.message !== undefined && input.message !== null) {
		const { chat, line } = input.message as Record<string, unknown>;
		if (typeof chat !== 'string' || typeof line !== 'string') return { error: 'Bad message' };
		const longest = chat === RECORDING_CHAT || chat === FORUM_CHAT ? 64 : 20;
		if (chat.length > 80 || line.length > longest) return { error: 'Bad message' };
		draft.message = { chat, line };
	}
	if (input.about !== undefined && input.about !== null) {
		const about = parseTarget(input.about);
		if (!about) return { error: 'Bad about' };
		draft.about = about;
	}
	if (input.rule !== undefined && input.rule !== null) {
		if (!isReportRule(input.rule)) return { error: 'Bad rule' };
		if (RULE_REPORT_KINDS.includes(draft.kind)) draft.rule = input.rule;
	}
	if (input.sendId !== undefined && input.sendId !== null) {
		if (!isSendId(input.sendId)) return { error: 'Bad sendId' };
		draft.sendId = input.sendId;
	}
	return draft;
}

function parseTarget(value: unknown): ReportTarget | undefined {
	const { kind, id, person, line, draft } = value as Record<string, unknown>;
	const short = (text: unknown): text is string =>
		typeof text === 'string' && text !== '' && text.length <= 80;
	if (!(REPORT_TARGETS as readonly unknown[]).includes(kind) || !short(id)) return undefined;
	if (person !== undefined && !short(person)) return undefined;
	if (line !== undefined && !short(line)) return undefined;
	return {
		kind: kind as ReportTargetKind,
		id,
		...(person === undefined ? {} : { person }),
		...(line === undefined ? {} : { line }),
		...(kind === 'item' && draft === true ? { draft } : {})
	};
}

/** A send id as the app makes them: a random UUID, or other short letters, digits and dashes. */
export function isSendId(value: unknown): value is string {
	return typeof value === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(value);
}

/** A script's JSON text within the limit: an array, as TPI's format is. */
function isScriptJson(value: unknown): value is string {
	if (typeof value !== 'string' || value.length > REPORT_LIMITS.script) return false;
	try {
		return Array.isArray(JSON.parse(value));
	} catch {
		return false;
	}
}

/** A game file's JSON text within the limit: an object holding a saved game. */
function isGameJson(value: unknown): value is string {
	if (typeof value !== 'string' || value.length > REPORT_LIMITS.game) return false;
	try {
		const parsed: unknown = JSON.parse(value);
		if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return false;
		const { saved } = parsed as { saved?: unknown };
		return typeof saved === 'object' && saved !== null && !Array.isArray(saved);
	} catch {
		return false;
	}
}

/** Where a report's script is read. */
export function reportScriptPath(id: number): string {
	return `${REPORTS_API}/${id}/script`;
}

/** `/api/reports/<id>/script` -> id, else undefined. */
export function parseReportScriptPath(pathname: string): number | undefined {
	const match = pathname.match(/^\/api\/reports\/(\d{1,9})\/script$/);
	return match ? Number(match[1]) : undefined;
}

/** Where a report's game file is read. */
export function reportGamePath(id: number): string {
	return `${REPORTS_API}/${id}/game`;
}

/** `/api/reports/<id>/game` -> id, else undefined. */
export function parseReportGamePath(pathname: string): number | undefined {
	const match = pathname.match(/^\/api\/reports\/(\d{1,9})\/game$/);
	return match ? Number(match[1]) : undefined;
}

/** Where the copy of a reported draft is read, by admins alone: it is several people's words. */
export function reportDraftPath(id: number): string {
	return `${REPORTS_API}/${id}/draft`;
}

/** `/api/reports/<id>/draft` -> id, else undefined. */
export function parseReportDraftPath(pathname: string): number | undefined {
	const match = pathname.match(/^\/api\/reports\/(\d{1,9})\/draft$/);
	return match ? Number(match[1]) : undefined;
}

/** `/api/reports/<id>` -> id, else undefined. */
export function parseReportIdPath(pathname: string): number | undefined {
	const match = pathname.match(/^\/api\/reports\/(\d{1,9})$/);
	return match ? Number(match[1]) : undefined;
}
