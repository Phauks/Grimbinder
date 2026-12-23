/**
 * Polls in a group (Trevor picked them, 2026-12-22, from Discord's features): a member asks which
 * night, which game or anything else, the others switch on every answer that works for them, and
 * the winning night or game can be scheduled from it. Everyone sees how many picked each answer;
 * who picked what is never sent.
 */

/** What a poll's answers are: starts in ms since the epoch, ids of the app's games, or words. */
export const POLL_KINDS = ['times', 'games', 'words'] as const;
export type PollKind = (typeof POLL_KINDS)[number];

export const MAX_POLL_QUESTION = 120;
export const MAX_POLL_ANSWER = 80;
export const MIN_POLL_ANSWERS = 2;
export const MAX_POLL_ANSWERS = 10;
/** How many days a poll may stay open. */
export const POLL_DAYS = [1, 3, 7] as const;
/** Polls open at once in one group. */
export const MAX_OPEN_POLLS = 5;
/** Polls a group keeps at once, those that ended too; the oldest of those make room. */
export const MAX_KEPT_POLLS = 20;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** A poll is deleted this long after it ends; the privacy page says so. */
export const POLL_KEPT_MS = 7 * DAY_MS;

/** A new poll as its form sends it. */
export interface PollDraft {
	question: string;
	kind: PollKind;
	answers: string[];
	days: (typeof POLL_DAYS)[number];
}

export interface PollAnswer {
	/** As in `PollDraft.answers`. */
	value: string;
	/** How many picked it. */
	picks: number;
	mine: boolean;
}

/** A poll as one member sees it. */
export interface Poll {
	id: number;
	question: string;
	kind: PollKind;
	answers: PollAnswer[];
	/** How many members picked anything. */
	voted: number;
	endsAt: number;
	ended: boolean;
}

const GAME_ID = /^[a-z0-9-]{1,40}$/;

function words(value: unknown, max: number): string | undefined {
	if (typeof value !== 'string') return undefined;
	return value.trim().replace(/\s+/g, ' ').slice(0, max).trim() || undefined;
}

function answer(value: unknown, kind: PollKind, now: number): string | undefined {
	const text = words(value, MAX_POLL_ANSWER);
	if (kind === 'games') return text && GAME_ID.test(text) ? text : undefined;
	if (kind === 'words') return text;
	const at = Number(text);
	return Number.isSafeInteger(at) && at > now && at < now + 366 * DAY_MS ? String(at) : undefined;
}

/**
 * A poll as it may be posted at `now`: its answers cleaned, one given twice kept once, and nights
 * soonest first. Undefined when a part is missing or wrong.
 */
export function parsePollDraft(raw: unknown, now: number): PollDraft | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const from = raw as Record<string, unknown>;
	const question = words(from.question, MAX_POLL_QUESTION);
	const kind = POLL_KINDS.find((one) => one === from.kind);
	const days = POLL_DAYS.find((one) => one === from.days);
	if (!question || !kind || !days || !Array.isArray(from.answers)) return undefined;
	if (from.answers.length > MAX_POLL_ANSWERS) return undefined;
	const answers = from.answers.map((one) => answer(one, kind, now));
	if (answers.includes(undefined)) return undefined;
	const kept = [...new Set(answers as string[])];
	if (kept.length < MIN_POLL_ANSWERS) return undefined;
	if (kind === 'times') kept.sort((a, b) => Number(a) - Number(b));
	return { question, kind, answers: kept, days };
}

/** The answer most picked, the first of several that tie; none before anyone picks. */
export function winnerOf(poll: Pick<Poll, 'answers'>): PollAnswer | undefined {
	const most = Math.max(0, ...poll.answers.map(({ picks }) => picks));
	return most ? poll.answers.find(({ picks }) => picks === most) : undefined;
}
