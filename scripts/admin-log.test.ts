import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * Every place the server asks whether someone is an admin or a moderator, and what follows (Trevor, 2026-12-27:
 * "log all admin actions"). What an admin changes writes a line in the Admin log: `logs` counts
 * the checks that lead to one, and `reads` those that only show something or let the admin use a
 * part of the app. A new check fails here until it is counted, and one that changes something for
 * others has to call `addLog` (or `asAdmin` in the Workshop) first.
 */
const CHECKS: Record<string, { logs?: number; reads?: number }> = {
	// Making and changing an admin key.
	'account/key-routes.ts': { logs: 2 },
	// What the app shows of an account's own role.
	'account/account-type.ts': { reads: 1 },
	'admin-accounts.ts': { logs: 1 },
	'admin-act.ts': { logs: 1 },
	'admin-copies.ts': { logs: 1 },
	'admin-groups.ts': { reads: 1 },
	'admin-site-status.ts': { logs: 1 },
	'admin-status.ts': { reads: 1 },
	'call-days.ts': { reads: 1 },
	'counts.ts': { reads: 1 },
	// Whether the forum may be read, and everything done in it.
	'forum/routes.ts': { logs: 1, reads: 1 },
	'helper/routes.ts': { reads: 1 },
	// Changing when admins are emailed about the server's load.
	'load.ts': { logs: 1 },
	// Watching a live game leaves no line (Trevor, 2026-12-27).
	'live-games.ts': { reads: 1 },
	// An admin may use the closed site.
	'maintenance.ts': { reads: 1 },
	'moderator.ts': { logs: 1 },
	'news/routes.ts': { logs: 1 },
	'events/routes.ts': { logs: 1 },
	// The Credits page's names and pictures, only theirs until Support opens.
	'payments/credits.ts': { reads: 1 },
	'payments/routes.ts': { reads: 1 },
	// Opening a picture by its link, and deciding about one.
	'pictures/routes.ts': { logs: 2 },
	// Codes admins hand out.
	'promo/admin.ts': { logs: 1 },
	// Surveys, and which of them admins are only trying out.
	'surveys/admin.ts': { logs: 1 },
	'surveys/routes.ts': { reads: 1 },
	'reports.ts': { logs: 1 },
	// A scheduled game's cover: taking one out, and seeing one still waiting for its check.
	'schedule-cover.ts': { logs: 1, reads: 1 },
	// Whether to offer an admin that button.
	'schedule-routes.ts': { reads: 1 },
	'team.ts': { logs: 1 },
	// Opening one person's usage, and clearing a sign.
	'usage/routes.ts': { logs: 1 },
	// Changed: an issue. Read: a hidden item, before anything is done on it.
	'workshop-issue-routes.ts': { logs: 1, reads: 1 },
	// Changed: a review, taking down, hiding, credits, picking and the AI statement.
	// Read: a hidden item's page, numbers and pictures.
	'workshop-routes.ts': { logs: 6, reads: 3 }
};

const sources = readdirSync('worker', { recursive: true, encoding: 'utf8' })
	.filter((path) => /\.ts$/.test(path) && !/\.(test|d)\.ts$/.test(path) && path !== 'admins.ts')
	.map((path) => ({ path, code: readFileSync(`worker/${path}`, 'utf8') }));

it('counts every check of an admin, so that a new admin action is logged', () => {
	const found = Object.fromEntries(
		sources
			.map(
				({ path, code }) =>
					[path, code.match(/(?:isAdmin|roleRights)\(env, url,/g)?.length ?? 0] as const
			)
			.filter(([, count]) => count > 0)
	);
	expect(found).toEqual(
		Object.fromEntries(
			Object.entries(CHECKS).map(([path, { logs = 0, reads = 0 }]) => [path, logs + reads])
		)
	);
});

it('writes a line in each file that changes something as an admin', () => {
	const silent = sources
		.filter(({ path }) => CHECKS[path]?.logs)
		.filter(({ code }) => !/\.addLog\(|\basAdmin\(/.test(code));
	expect(silent.map(({ path }) => path)).toEqual([]);
});
