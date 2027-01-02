/**
 * The changelog, made from the repository's history at build time (build-info.ts) instead
 * of by hand: every merged PR, newest first, by the day it merged. Releases come from git tags
 * (`v0.5.0`), so until the first one everything is unreleased: under the running version's name
 * while that is a release candidate. This replaces the Keep a Changelog page that was to stay
 * empty until 1.0 (2026-10-15).
 */
import type { BuildCommit, Changes } from './update-notes.ts';

/** One line of the changelog: a merged PR (or a commit straight on the branch). */
export interface Change extends BuildCommit {
	/** The UTC day it landed, YYYY-MM-DD. */
	date: string;
	/** The oldest release whose tag contains it, such as '0.5.0'; absent while unreleased. */
	release?: string;
}

export interface ChangeHistory {
	/** Newest first. */
	changes: Change[];
	/** False when the build's clone stopped short of the first commit, so older ones are missing. */
	complete: boolean;
}

/** A version still being tested before its release, such as `1.0.0.RC1`. */
const CANDIDATE = /\.RC\d+$/;

export interface ChangelogDay {
	date: string;
	changes: Changes;
}

export interface ChangelogRelease {
	/** e.g. '0.5.0', or the candidate being tested; `null` for other changes not yet released. */
	version: string | null;
	/** The day of its newest change. */
	date: string;
	count: number;
	days: ChangelogDay[];
}

/**
 * The history in the page's order: a block per release (unreleased changes first), and in each
 * a list per day. Only the very last list is marked incomplete when the history stops short.
 * `running` is the build's version: a release candidate names the changes no tag holds yet,
 * which are all part of it.
 */
export function changelogReleases(history: ChangeHistory, running?: string): ChangelogRelease[] {
	const candidate = running && CANDIDATE.test(running) ? running : null;
	const releases: ChangelogRelease[] = [];
	for (const change of history.changes) {
		const version = change.release ?? candidate;
		let release = releases.at(-1);
		if (!release || release.version !== version) {
			release = { version, date: change.date, count: 0, days: [] };
			releases.push(release);
		}
		let day = release.days.at(-1);
		if (!day || day.date !== change.date) {
			day = { date: change.date, changes: { commits: [], complete: true } };
			release.days.push(day);
		}
		const { sha, subject, pr, commits } = change;
		day.changes.commits.push({
			sha,
			subject,
			...(pr === undefined ? {} : { pr }),
			...(commits === undefined ? {} : { commits })
		});
		release.count++;
	}
	const last = releases.at(-1)?.days.at(-1);
	if (last && !history.complete) last.changes.complete = false;
	return releases;
}

/**
 * The changes the last update brought, newest first: those above `previous`, the commit of the
 * build this device ran before. None when that build isn't in the list.
 */
export function changesAfter(changes: readonly Change[], previous: string | undefined): Change[] {
	const at = changes.findIndex((change) => change.sha === previous);
	return at > 0 ? changes.slice(0, at) : [];
}

/**
 * What `next` brings to a device running `running`, newest first, however far apart they are.
 * Null when the history doesn't name both, such as a build made from a working branch.
 */
export function changesBetween(
	{ changes }: ChangeHistory,
	running: string,
	next: string
): Changes | null {
	const from = changes.findIndex((change) => change.sha === next);
	const to = changes.findIndex((change) => change.sha === running);
	if (from === -1 || to === -1) return null;
	if (from >= to) return { commits: [], complete: true, notNewer: true };
	return { commits: changes.slice(from, to), complete: true };
}

/** Where each build publishes its history (`changeHistory` in vite.config.ts). */
export const CHANGE_HISTORY_PATH = '/change-history.json';

/**
 * The history as the build running here has it. The server's can be newer, while an update waits:
 * the changes above this build's own are left out. All of it when it doesn't name this build.
 */
export function historyOf(history: ChangeHistory, commit: string): ChangeHistory {
	const at = history.changes.findIndex((change) => change.sha === commit);
	return at > 0 ? { ...history, changes: history.changes.slice(at) } : history;
}

/** The history file as read; null when it isn't one, such as the app's page in its place. */
export function parseHistory(raw: unknown): ChangeHistory | null {
	const history = raw as Partial<ChangeHistory> | null | undefined;
	return Array.isArray(history?.changes) && typeof history.complete === 'boolean'
		? (history as ChangeHistory)
		: null;
}
