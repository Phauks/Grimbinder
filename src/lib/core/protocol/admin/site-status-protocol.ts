/**
 * What admins write about the problems on the public status page (core/status/status.ts). 404
 * unless an admin account asks.
 *
 *   POST /api/admin/site-status  {} or ProblemChange -> SiteProblems, as they are after it
 */
import {
	MAX_STATUS_NOTE,
	MAX_STATUS_TITLE,
	type Problem,
	type ProblemChange
} from '#lib/core/status/status.ts';

export const SITE_STATUS_API = '/api/admin/site-status';

export interface SiteProblems {
	/** Newest first. */
	problems: Problem[];
}

/** A change as it was meant; `null` when none is asked for, undefined when it can't be read. */
export function parseProblemChange(raw: unknown): ProblemChange | null | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { problem, title, note, remove } = raw as Record<string, unknown>;
	if (problem === undefined) return null;
	if (!Number.isSafeInteger(problem)) return undefined;
	const change: ProblemChange = { problem: problem as number };
	if (title !== undefined) {
		if (typeof title !== 'string' || title.trim().length > MAX_STATUS_TITLE) return undefined;
		change.title = title.trim();
	}
	if (note !== undefined) {
		if (typeof note !== 'string' || !note.trim() || note.trim().length > MAX_STATUS_NOTE)
			return undefined;
		change.note = note.trim();
	}
	if (remove !== undefined) {
		if (!Number.isSafeInteger(remove)) return undefined;
		change.remove = remove as number;
	}
	return change;
}
