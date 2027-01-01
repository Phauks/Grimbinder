/**
 * `/api/scheduled/*` with an API key (Trevor, 2026-12-26: "API for scheduling"). It does what
 * its account may do in the app, under the same limits, and reads less (schedule-api.ts). A
 * refusal is a status with an `error`, as every other call's.
 */
import type {
	KeyedGame,
	KeyedGamePage,
	KeyedGames
} from '../src/lib/core/schedule/schedule-api.ts';
import {
	draftWords,
	MAX_POSTED_GAMES,
	parseSchedulePath,
	SCHEDULE_API,
	SCHEDULE_GROUP_API,
	SCHEDULE_PUBLIC_API,
	type ScheduleChange,
	type ScheduleRole,
	type ScheduleView
} from '../src/lib/core/schedule/schedule.ts';
import type { KeyScope } from '../src/lib/core/protocol/account/account-keys.ts';
import { normaliseGroupCode } from '../src/lib/core/protocol/groups/groups-protocol.ts';
import { keyRequester, readBody, requesterMay } from './account/routes.ts';
import { friendGroup } from './friends/groups.ts';
import { fail, json } from './friends/routes.ts';
import {
	accountList,
	act,
	create,
	groupList,
	listed,
	PUBLIC_LIST,
	roleOf,
	scheduledGame,
	view,
	type ScheduleEnv
} from './schedule-routes.ts';
import type { GameRecord } from './schedule.ts';
import { refuseWords } from './stopped-words.ts';

type Refusal = Extract<ScheduleChange, { ok: false }>['reason'];
const REFUSED: Record<Refusal, readonly [status: number, error: string]> = {
	invalid: [400, 'Something in this game is missing or wrong.'],
	limit: [409, `This account already has ${MAX_POSTED_GAMES} games posted.`],
	cohosts: [409, 'This game has as many co-hosts as it can.'],
	full: [409, 'Every seat is taken. Send wait to join the waiting list.'],
	taken: [409, 'Someone else hosts this game.'],
	'not-found': [404, 'This game isn’t there, or it isn’t yours.'],
	'not-member': [403, 'This account isn’t in that group.'],
	age: [403, 'Public games are for 18 or over. Confirm your age in the app first.'],
	suspended: [403, 'This account is suspended.']
};

const POSTED = 'scheduled.posted:read';
const GOING = 'scheduled.going:read';

function keyRole(record: GameRecord, account: string): ScheduleRole {
	const role = roleOf(record, account);
	return role === 'declined' ? 'not' : role;
}

function game({ id, record }: { id: string; record: GameRecord }, account: string): KeyedGame {
	return {
		id,
		name: record.draft.name,
		games: record.draft.games,
		at: record.draft.at,
		seats: record.draft.seats,
		going: record.people.length,
		needsHost: record.host === null,
		open: record.room !== null,
		// Can't go is never read with a key: it reads as no answer.
		role: keyRole(record, account),
		mine: record.poster === account,
		...(record.cancelled === undefined ? {} : { cancelled: true as const })
	};
}

const names = (people: readonly { username: string | null }[]): string[] =>
	people.flatMap(({ username }) => username ?? []);

function page(full: ScheduleView, row: KeyedGame, codes: boolean): KeyedGamePage {
	return {
		...row,
		about: full.about,
		tags: full.tags,
		players: full.players,
		repeats: full.repeats,
		location: full.location,
		place: full.place,
		public: full.public,
		groups: codes ? full.groups : full.groups.map(({ name }) => ({ name })),
		host: full.host?.username ?? null,
		postedBy: full.postedBy.username,
		people: names(full.people),
		maybe: names(full.maybe),
		waiting: names(full.waiting),
		...(full.waitingPlace ? { waitingPlace: full.waitingPlace } : {})
	};
}

/** Handles `/api/scheduled` and below for a request with a key; undefined for any other path. */
export async function handleKeySchedule(
	request: Request,
	env: ScheduleEnv,
	url: URL,
	waitUntil: (promise: Promise<unknown>) => void
): Promise<Response | undefined> {
	const path = url.pathname;
	if (path !== SCHEDULE_API && !path.startsWith(`${SCHEDULE_API}/`)) return undefined;
	if (!env.DATA) return fail(503, 'Scheduled games aren’t available on this site.');
	const requester = (await keyRequester(request, env))?.requester;
	const may = (need: KeyScope) => requester !== undefined && requesterMay(requester, need);
	const refuse = () => fail(401, 'This key isn’t valid, or can’t do this with scheduled games.');
	if (!requester) return refuse();
	const account = requester.userId;
	const reads = may(POSTED) || may(GOING);
	const games = async (key: string, shown: (row: KeyedGame) => boolean = () => true) =>
		json({
			games: (await listed(env, key)).map((each) => game(each, account)).filter(shown)
		} satisfies KeyedGames);
	const target = parseSchedulePath(path);

	if (request.method === 'GET') {
		if (!reads) return refuse();
		if (path === SCHEDULE_PUBLIC_API) return games(PUBLIC_LIST);
		if (path === SCHEDULE_API) {
			return games(
				accountList(account),
				({ mine, role }) => (mine && may(POSTED)) || (role !== 'not' && may(GOING))
			);
		}
		const record =
			target && !target.action && (await scheduledGame(env, target.id)?.get(Date.now()));
		if (!record) return fail(404, 'This game is no longer scheduled.');
		const full = await view(env, target.id, record, account);
		const codes = may('scheduled.posted:write');
		return json(page(full, game({ id: target.id, record }, account), codes));
	}

	if (request.method !== 'POST') return fail(405, 'Method not allowed');
	const body = await readBody(request, 8192);
	if (path === SCHEDULE_GROUP_API) {
		if (!reads) return refuse();
		const code = normaliseGroupCode(body?.code);
		if (!code || !(await friendGroup(env, code).isMember(account))) return fail(404, 'Not found');
		return games(groupList(code));
	}
	const going = target?.action === 'going';
	const posts = path === SCHEDULE_API || target?.action === 'edit' || target?.action === 'cancel';
	// Hosting, opening the room, being here and reminders stay with a signed-in person.
	if (!going && !posts) return fail(403, 'An API key can’t do this.');
	if (!may(going ? 'scheduled.going:write' : 'scheduled.posted:write')) return refuse();
	// A co-host changes a game signed in: a key changes only its account's own.
	if (target?.action === 'edit') {
		const before = await scheduledGame(env, target.id)?.get(Date.now());
		if (before && before.poster !== account) return fail(...REFUSED['not-found']);
	}
	const refused = refuseWords(...draftWords(body?.draft));
	if (refused) return refused;
	const change = target?.action
		? ((await (
				await act(env, account, target.id, target.action, body, waitUntil)
			).json()) as ScheduleChange)
		: await create(env, account, body?.draft, waitUntil);
	return change.ok ? json(change) : fail(...REFUSED[change.reason]);
}
