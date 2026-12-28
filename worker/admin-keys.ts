/**
 * What an admin key reaches (Trevor, 2026-12-24: "Look, and update feedback"): the server's
 * numbers, the lists of games and the feedback people sent, and a piece of feedback's status.
 * It is the one way to admin data past the second step, so it is a list of its own: a request
 * with a key never gets to the admins' other routes, and `isAdmin` knows no keys.
 *
 * Left out of what a key reads: room codes, the names of the people playing, and who sent a
 * piece of feedback, how to reach them and what they sent with it. Reports of harm, security
 * problems and Workshop items are never here (`PRIVATE_REPORT_KINDS`), nor are applications to
 * help (`APPLY_KIND`). The API page shows admins the calls (core/api-guide/admin.ts).
 */
import {
	isAdminKey,
	scopesAllow,
	type KeyScope
} from '../src/lib/core/protocol/account/account-keys.ts';
import { ADMIN_CALL_DAYS_API } from '../src/lib/core/protocol/admin/call-days-protocol.ts';
import { ADMIN_STATUS_API } from '../src/lib/core/protocol/admin/admin-status-protocol.ts';
import { ADMIN_COUNTS_API, countPeriod } from '../src/lib/core/protocol/errors/counts-protocol.ts';
import { GAME_HISTORY_API, type LedgerGame } from '../src/lib/core/sync/game-ledger.ts';
import { LIVE_GAMES_API, type LiveGame } from '../src/lib/core/sync/live-games.ts';
import {
	APPLY_KIND,
	isReportStatus,
	parseReportIdPath,
	PRIVATE_REPORT_KINDS,
	REPORTS_API
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import type {
	KeyedLedger,
	KeyedLedgerGame,
	KeyedOpenGame,
	KeyedOpenGames,
	KeyedReport,
	KeyedReports,
	KeyedStatus
} from '../src/lib/core/protocol/admin/keyed-admin.ts';
import { readCappedJson } from '../src/lib/core/sync/request-body.ts';
import { isKeyRequest, keyRequester, type Env } from './account/routes.ts';
import { serverStatus } from './admin-status.ts';
import { isAdminAccount } from './admins.ts';
import { everyCallDay } from './call-days.ts';
import { readCounts, type CountsEnv } from './counts.ts';
import { forum } from './forum/api.ts';
import { fail } from './friends/routes.ts';
import { noStore } from './http.ts';
import { openGames, playedGames, type LiveGamesEnv } from './live-games.ts';
import { allowed } from './rate-limits.ts';
import { reportBox, type StoredReport } from './report-box.ts';
import type { VoiceBudgetEnv } from './voice-budget.ts';

export type AdminKeysEnv = Env &
	LiveGamesEnv &
	CountsEnv &
	VoiceBudgetEnv & {
		/** Requests a minute with one admin key (wrangler.jsonc). */
		ADMIN_KEY_USES: RateLimit;
	};

interface Asked {
	request: Request;
	env: AdminKeysEnv;
	url: URL;
}

/** An open room without its code, its Storyteller or anyone's name. */
function openGame({
	preview,
	active,
	phones,
	storyteller,
	phase,
	ended,
	games,
	opened
}: LiveGame): KeyedOpenGame {
	const { script, seats, seated } = preview;
	return {
		script: script && { name: script.name, official: script.official, ruleset: script.ruleset },
		seats,
		seated,
		phones,
		storyteller,
		phase,
		ended,
		games,
		opened,
		active
	};
}

/** A played game without its room's code. */
const playedGame = (game: LedgerGame): KeyedLedgerGame => ({
	site: game.site,
	started: game.started,
	ended: game.ended,
	finish: game.finish,
	script: game.script,
	official: game.official,
	players: game.players,
	phones: game.phones,
	winner: game.winner,
	reason: game.reason
});

/** A room's code, which the app already leaves out of the page a report names. */
const ROOM_CODE = /\d{6}/g;

/**
 * Every request for the app: those kept private with their own words, and those in the forum with
 * the words and the status they have there; none that is hidden or gone, and nobody's application
 * to help.
 */
async function everyRequest(env: AdminKeysEnv): Promise<StoredReport[]> {
	const reports = (await reportBox(env).list()).filter(
		({ kind }) => !PRIVATE_REPORT_KINDS.includes(kind) && kind !== APPLY_KIND
	);
	const words = await forum(env)?.requestWords(reports.flatMap(({ post }) => post ?? []));
	const posts = new Map(words?.map((post) => [post.n, post]));
	return reports.flatMap((report) => {
		if (report.post === undefined) return report;
		const post = posts.get(report.post);
		return post ? { ...report, title: post.title, body: post.text, status: post.status } : [];
	});
}

/** What someone wrote, and where in which version it was. */
const feedback = (report: StoredReport): KeyedReport => ({
	id: report.id,
	kind: report.kind,
	title: report.title,
	body: report.body,
	page: report.page?.replace(ROOM_CODE, '••••'),
	build: report.build,
	device: report.device,
	status: report.status,
	createdAt: report.createdAt
});

/** Every read a key may make, and the permission it needs. */
const READS: Record<string, { need: KeyScope; read: (asked: Asked) => Promise<unknown> }> = {
	[ADMIN_STATUS_API]: {
		need: 'admin.server:read',
		read: ({ env }): Promise<KeyedStatus> => serverStatus(env)
	},
	[ADMIN_CALL_DAYS_API]: {
		need: 'admin.server:read',
		read: async ({ env }) => ({ days: await everyCallDay(env) })
	},
	[ADMIN_COUNTS_API]: {
		need: 'admin.server:read',
		read: async ({ env, url }) => {
			const asked = url.searchParams.get('days') ?? '30';
			const days = countPeriod({ days: asked === 'all' ? asked : Number(asked) });
			return days && readCounts(env, days);
		}
	},
	[LIVE_GAMES_API]: {
		need: 'admin.games:read',
		read: async ({ env }): Promise<KeyedOpenGames> => ({
			games: (await openGames(env)).map(openGame)
		})
	},
	[GAME_HISTORY_API]: {
		need: 'admin.games:read',
		read: async ({ env, url }): Promise<KeyedLedger> => {
			const { games, rooms } = await playedGames(env, url);
			return {
				games: games.map(playedGame),
				rooms: rooms.map(({ site, opened }) => ({ site, opened }))
			};
		}
	},
	[REPORTS_API]: {
		need: 'admin.feedback:read',
		read: async ({ env }): Promise<KeyedReports> => ({
			reports: (await everyRequest(env)).map(feedback)
		})
	}
};

/** `PATCH /api/reports/<id>`: the status alone, written down with the key's name. */
async function setStatus(
	{ request, env }: Asked,
	id: number,
	admin: string,
	key: string
): Promise<Response> {
	const status = ((await readCappedJson(request, 1000)) as { status?: unknown } | undefined)
		?.status;
	if (!isReportStatus(status)) return fail(400, 'There’s no such status.');
	const box = reportBox(env);
	if (!(await box.setFeedbackStatus(id, status))) return fail(404, 'There’s no such feedback.');
	const post = (await box.sentWith({ id }))?.post;
	if (post !== undefined) await forum(env)?.mark(post, status);
	await box.addLog({ at: Date.now(), admin, action: 'key-status', report: id, key, status });
	return new Response(null, { status: 204, headers: noStore });
}

/**
 * Answers every request made with an API key under `/api/admin/` and `/api/reports`; undefined
 * for others. The key's account must be an admin's now, not only when the key was made.
 */
export async function handleAdminKey(
	request: Request,
	env: AdminKeysEnv,
	url: URL
): Promise<Response | undefined> {
	const path = url.pathname;
	const admins = path.startsWith('/api/admin/');
	if (!admins && path !== REPORTS_API && !path.startsWith(`${REPORTS_API}/`)) return undefined;
	if (!isKeyRequest(request)) return undefined;

	const read = request.method === 'GET' && Object.hasOwn(READS, path) ? READS[path] : undefined;
	const report = request.method === 'PATCH' ? parseReportIdPath(path) : undefined;
	const need = read?.need ?? (report === undefined ? undefined : 'admin.feedback:write');
	if (!need) return fail(403, 'An API key can’t do this.');

	const keyed = await keyRequester(request, env);
	const scopes = keyed?.requester.scopes;
	if (
		!keyed ||
		!scopes ||
		scopes === 'all' ||
		!isAdminKey(scopes) ||
		!scopesAllow(scopes, need) ||
		!(await isAdminAccount(env, url, keyed.requester.user))
	) {
		return fail(401, 'This key isn’t valid, or can’t do this.');
	}
	if (!(await allowed(env, env.ADMIN_KEY_USES, keyed.keyId)))
		return fail(429, 'Too many calls. Wait a minute, then try again.');

	const asked = { request, env, url };
	if (report !== undefined) {
		const name = (await keyed.stub.keyInfo(keyed.keyId, Date.now()))?.name ?? '';
		return setStatus(asked, report, keyed.requester.userId, name);
	}
	const answer = await read!.read(asked);
	return answer === undefined
		? fail(400, 'Something in the call is wrong.')
		: Response.json(answer, { headers: noStore });
}
