/**
 * `/api/scheduled/*` (plan M117, src/lib/core/schedule/schedule.ts). Anyone may open a game's
 * page by its id, which is unguessable, so its link is how it is shared; everything else needs
 * an account. Who is going is for those going, waiting or in a group it shows in, and the place
 * for those going, or those of them its poster picks (`seesPlace`). Posting into a group needs its membership, and a group's list is only for its
 * members. Group codes travel in request bodies only, never a URL (groups.ts).
 */
import {
	draftWords,
	MAX_POSTED_GAMES,
	parseDraft,
	parseScheduleCoverPath,
	parseSchedulePath,
	PUBLIC_VISIBILITY,
	SCHEDULE_ANSWERS,
	SCHEDULE_API,
	SCHEDULE_GROUP_API,
	SCHEDULE_ID_ALPHABET,
	SCHEDULE_ID_LENGTH,
	SCHEDULE_PUBLIC_API,
	SCHEDULE_REMINDERS,
	isHere,
	type ScheduleAccount,
	type ScheduleChange,
	type ScheduleDraft,
	type ScheduleList as ScheduleListBody,
	type ScheduleReminder,
	type ScheduleRole,
	type ScheduleShownIn,
	type ScheduleSummary,
	type ScheduleView
} from '../src/lib/core/schedule/schedule.ts';
import { normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import { knownTags } from '../src/lib/core/sync/public-games.ts';
import { normaliseGroupCode } from '../src/lib/core/protocol/groups/groups-protocol.ts';
import { getUser, readBody, sameOriginJson } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { coverData, coverFile, coverShown, setCover } from './schedule-cover.ts';
import { isSuspended, publicPlayRefusal, userStub } from './account/objects.ts';
import { friendGroup } from './friends/groups.ts';
import { fail, friendBook, json, type FriendsEnv } from './friends/routes.ts';
import { tellDiscord } from './discord/group-posts.ts';
import { pushNotice, pushOpen, pushScheduled } from './schedule-push.ts';
import { ringFor } from './schedule-ringer.ts';
import { remote } from './shared-data.ts';
import { picksPlace, type GameRecord, type ScheduledGame, type ScheduleList } from './schedule.ts';
import { refuseWords } from './stopped-words.ts';
import { tellWebhooks } from './webhooks/tell.ts';

export type ScheduleEnv = FriendsEnv;
type Env = ScheduleEnv;

/** The scheduled game with this id, as its link's preview reads it too (link-preview.ts). */
export function scheduledGame(env: Env, id: string): ScheduledGame | undefined {
	return env.DATA ? remote<ScheduledGame>(env.DATA, 'schedule', id) : undefined;
}

function list(env: Env, key: string): ScheduleList | undefined {
	return env.DATA ? remote<ScheduleList>(env.DATA, 'schedule-list', key) : undefined;
}

export const accountList = (id: string) => `account:${id}`;
export const groupList = (code: string) => `group:${code}`;
export const PUBLIC_LIST = 'public';

/** The lists a game shows in, from its visibility. */
function shownLists(visibility: string[]): string[] {
	return visibility.map((v) => (v === PUBLIC_VISIBILITY ? PUBLIC_LIST : groupList(v)));
}

function newId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(SCHEDULE_ID_LENGTH));
	return [...bytes].map((b) => SCHEDULE_ID_ALPHABET[b & 31]).join('');
}

async function account(env: Env, id: string): Promise<ScheduleAccount | undefined> {
	const user = await userStub(env, id).profile();
	return user ? { id, username: user.username, icon: user.icon } : undefined;
}

export function roleOf(record: GameRecord, viewer: string | undefined): ScheduleRole {
	if (!viewer) return 'signed-out';
	if (record.host === viewer) return 'host';
	if (record.people.some((p) => p.id === viewer)) return 'going';
	if (record.waiting?.includes(viewer)) return 'waiting';
	return SCHEDULE_ANSWERS.find((answer) => record[answer]?.includes(viewer)) ?? 'not';
}

/** How long before the start `viewer` asked to be reminded. */
function reminderOf(record: GameRecord, viewer: string | undefined): ScheduleReminder {
	const minutes = record.reminders?.find((row) => row.id === viewer)?.minutes;
	return SCHEDULE_REMINDERS.find((m) => m === minutes) ?? 0;
}

function summary(
	id: string,
	record: GameRecord,
	host: ScheduleAccount | null,
	viewer: string | undefined
): ScheduleSummary {
	return {
		id,
		name: record.draft.name,
		games: record.draft.games,
		at: record.draft.at,
		host,
		going: record.people.length,
		seats: record.draft.seats,
		open: record.room !== null,
		role: roleOf(record, viewer),
		remind: reminderOf(record, viewer),
		...(record.cancelled === undefined ? {} : { cancelled: true as const })
	};
}

/** Where a game shows, naming only the groups in `mine` (names by code): others are not the viewer's business. */
function shownTo(record: GameRecord, mine: ReadonlyMap<string, string>): ScheduleShownIn {
	const { visibility } = record.draft;
	const groups = visibility.flatMap((entry) => mine.get(entry) ?? []);
	return {
		...(visibility.includes(PUBLIC_VISIBILITY) ? { public: true as const } : {}),
		...(groups.length ? { groups } : {})
	};
}

/** The names, by code, of the groups in `codes` that any of `games` shows in. */
async function groupNames(
	env: Env,
	codes: readonly string[],
	games: readonly { record: GameRecord }[]
): Promise<Map<string, string>> {
	const shown = codes.filter((code) =>
		games.some(({ record }) => record.draft.visibility.includes(code))
	);
	const infos = await Promise.all(shown.map((code) => friendGroup(env, code).info()));
	return new Map(shown.flatMap((code, i) => (infos[i] ? [[code, infos[i].name]] : [])));
}

/** The games on a list, soonest first; ids whose game is gone are taken off it. */
export async function listed(env: Env, key: string): Promise<{ id: string; record: GameRecord }[]> {
	const store = list(env, key);
	if (!store) return [];
	const now = Date.now();
	const found = await Promise.all(
		(await store.ids()).map(async (id) => {
			const record = await scheduledGame(env, id)?.get(now);
			if (!record) {
				await store.remove(id);
				return undefined;
			}
			return { id, record };
		})
	);
	return found
		.filter((each) => each !== undefined)
		.sort((a, b) => a.record.draft.at - b.record.draft.at);
}

async function readList(
	env: Env,
	key: string,
	viewer: string | undefined,
	shown: (record: GameRecord) => boolean = () => true
): Promise<ScheduleSummary[]> {
	const games = (await listed(env, key)).filter(({ record }) => shown(record));
	const book = viewer && games.length ? friendBook(env, viewer) : undefined;
	const [contents, groups] = await Promise.all([book?.contents(Date.now()), book?.groups()]);
	const friends = new Set(contents?.friends.map((each) => each.id));
	const names = await groupNames(env, groups ?? [], games);
	return Promise.all(
		games.map(async ({ id, record }) => {
			const host = record.host ? ((await account(env, record.host)) ?? null) : null;
			const going = record.people.filter((p) => friends.has(p.id)).length;
			// A count names nobody, but goes only to someone who may read the names.
			const told =
				going > 0 &&
				((await actsAsCohost(env, record, viewer)) || (await seesPeople(env, record, viewer)));
			return {
				...summary(id, record, host, viewer),
				...(told ? { friends: going } : {}),
				shownIn: shownTo(record, names),
				tags: knownTags(record.draft.tags),
				players: record.draft.players ?? 'everyone'
			};
		})
	);
}

/** The games scheduled in a group, for its posts on Discord (discord/games.ts). */
export async function groupSchedule(
	env: Env,
	code: string,
	now: number
): Promise<{ id: string; record: GameRecord }[]> {
	const ids = (await list(env, groupList(code))?.ids()) ?? [];
	const games = await Promise.all(
		ids.map(async (id) => {
			const record = await scheduledGame(env, id)?.get(now);
			return record && record.cancelled === undefined ? { id, record } : undefined;
		})
	);
	return games.filter((game) => game !== undefined);
}

const groupsIn = (visibility: readonly string[]) =>
	visibility.filter((entry) => entry !== PUBLIC_VISIBILITY);

/**
 * Whether `id` is a co-host who may act now (plan M240): asked at each request, as the right ends
 * with suspension, and in a public game needs 18 or over as going to one does.
 */
async function actsAsCohost(env: Env, record: GameRecord, id: string | undefined) {
	if (!id || record.cancelled !== undefined || !record.cohosts?.includes(id)) return false;
	return record.draft.visibility.includes(PUBLIC_VISIBILITY)
		? !(await publicPlayRefusal(env, id))
		: !(await isSuspended(env, id));
}

/**
 * Whether `viewer` is told the place: its poster always is, and everyone going, unless the game
 * is or was public. Anyone may say they're going to one of those, or host it, so there the
 * poster picks. A cancelled game no longer needs it.
 */
function seesPlace(record: GameRecord, viewer: string | undefined): boolean {
	if (!viewer) return false;
	if (viewer === record.poster) return true;
	if (record.cancelled !== undefined || !record.people.some((p) => p.id === viewer)) return false;
	return !picksPlace(record) || record.shown?.includes(viewer) === true;
}

/**
 * Whether `viewer` is told who is going: its poster, those going, waiting or who might go, and
 * its groups.
 */
export async function seesPeople(
	env: Env,
	record: GameRecord,
	viewer: string | undefined
): Promise<boolean> {
	if (!viewer) return false;
	if (viewer === record.poster) return true;
	// Can't go doesn't count: anyone may say it, and it puts their own name in front of nobody.
	const role = roleOf(record, viewer);
	if (role !== 'not' && role !== 'declined') return true;
	const member = await Promise.all(
		groupsIn(record.draft.visibility).map((code) => friendGroup(env, code).isMember(viewer))
	);
	return member.includes(true);
}

export async function view(
	env: Env,
	id: string,
	record: GameRecord,
	viewer: string | undefined
): Promise<ScheduleView> {
	const now = Date.now();
	const mine = viewer === record.poster && record.cancelled === undefined;
	const cohost = await actsAsCohost(env, record, viewer);
	// Who can't go is for those running it; a co-host sees who is coming as they do.
	const runs = cohost || (!!viewer && (viewer === record.poster || viewer === record.host));
	const named = cohost || (await seesPeople(env, record, viewer));
	const picks = mine && picksPlace(record);
	const people = (
		await Promise.all(
			(named ? record.people : []).map(async (p) => {
				const found = await account(env, p.id);
				return (
					found && {
						...found,
						here: isHere(p.seen ?? undefined, record.draft.at, now),
						...(picks && record.shown?.includes(p.id) ? { seesPlace: true as const } : {})
					}
				);
			})
		)
	).filter((p) => p !== undefined);
	const host = record.host ? ((await account(env, record.host)) ?? null) : null;
	const accounts = async (ids: readonly string[]) =>
		(await Promise.all(ids.map((each) => account(env, each)))).filter((p) => p !== undefined);
	const waiting = await accounts(named ? (record.waiting ?? []) : []);
	const told = seesPlace(record, viewer);
	const waitingPlace = waiting.findIndex((p) => p.id === viewer) + 1;
	const groups = (
		await Promise.all(
			record.draft.visibility
				.filter((v) => v !== PUBLIC_VISIBILITY)
				.map(async (code) => {
					const info = await friendGroup(env, code).info();
					return info && { name: info.name, ...(mine ? { code } : {}) };
				})
		)
	).filter((g) => g !== undefined);
	const game = scheduledGame(env, id);
	const cover = game ? await coverShown(env, game, record, viewer) : {};
	const role = roleOf(record, viewer);
	const postedBy = (await account(env, record.poster)) ?? {
		id: record.poster,
		username: null,
		icon: null
	};
	return {
		...summary(id, record, host, viewer),
		about: record.draft.about,
		...cover,
		// Kept before the tags changed (2026-12-23): tags this build doesn't know read as none.
		tags: knownTags(record.draft.tags),
		players: record.draft.players ?? 'everyone',
		repeats: record.draft.repeats,
		location: record.draft.location,
		place: told ? record.draft.place : '',
		...(record.draft.place && !told && record.cancelled === undefined
			? { placeHidden: true as const }
			: {}),
		...(picksPlace(record) ? { picksPlace: true as const } : {}),
		public: record.draft.visibility.includes(PUBLIC_VISIBILITY),
		groups,
		postedBy,
		mine,
		people,
		maybe: await accounts(named ? (record.maybe ?? []) : []),
		...(runs ? { declined: await accounts(record.declined ?? []) } : {}),
		cohosts: await accounts(named ? (record.cohosts ?? []) : []),
		cohost,
		waiting,
		...(named ? {} : { peopleHidden: true as const }),
		...(waitingPlace ? { waitingPlace } : {}),
		...(record.room && (role === 'host' || role === 'going') ? { room: record.room } : {})
	};
}

/**
 * The draft's groups that `poster` is a member of, its group codes tidied; undefined if any
 * isn't. One in `before`, which the game already showed in, is dropped instead of refused, so a
 * poster who left a group can still edit the game.
 */
async function checkVisibility(
	env: Env,
	poster: string,
	draft: ScheduleDraft,
	before: string[] = []
): Promise<string[] | undefined> {
	const out: string[] = [];
	for (const entry of draft.visibility) {
		if (entry === PUBLIC_VISIBILITY) {
			out.push(entry);
			continue;
		}
		const code = normaliseGroupCode(entry);
		if (!code) return undefined;
		if (await friendGroup(env, code).isMember(poster)) out.push(code);
		else if (!before.includes(code)) return undefined;
	}
	return out;
}

/** Counts one more of `account`'s notifications to groups, unless the day's are used up. */
export async function mayNotifyGroups(env: Env, account: string): Promise<boolean> {
	return !!(await list(env, accountList(account))?.mayNotify(Date.now()));
}

/**
 * A game newly showing in the groups `codes`: their members' webhooks, and those who asked to hear
 * of games there, are told, once each, however many of the groups they are in. A group hears of a game once,
 * nobody hears from someone they blocked or were blocked by, and a poster notifies only so often.
 */
async function tellMembers(
	env: Env,
	codes: string[],
	game: { id: string; name: string; at: number },
	poster: string
): Promise<void> {
	try {
		const fresh = await scheduledGame(env, game.id)?.tellGroups(codes);
		if (!fresh?.length) return;
		if (!(await mayNotifyGroups(env, poster))) return;
		const apart = new Set([poster, ...(await friendBook(env, poster).apart())]);
		const members = await Promise.all(fresh.map((code) => friendGroup(env, code).members()));
		const others = members.flat().filter((member) => !apart.has(member));
		await tellWebhooks(env, others, 'game.new', { game: game.id });
		const told = new Set(apart);
		for (const code of fresh) {
			const group = friendGroup(env, code);
			const [info, members] = await Promise.all([group.info(), group.notified(poster)]);
			const people = members.filter((member) => !told.has(member));
			for (const member of people) told.add(member);
			if (info && people.length) await pushScheduled(env, info.name, { ...game, people });
		}
	} catch {
		// Only the notification is missed; the game still shows in its groups.
	}
}

export async function create(
	env: Env,
	poster: string,
	raw: unknown,
	waitUntil: (promise: Promise<unknown>) => void
): Promise<ScheduleChange> {
	const now = Date.now();
	const draft = parseDraft(raw, now);
	if (!draft || draft.at < now) return { ok: false, reason: 'invalid' };
	const visibility = await checkVisibility(env, poster, draft);
	if (!visibility) return { ok: false, reason: 'not-member' };
	const mine = list(env, accountList(poster));
	if (!mine) return { ok: false, reason: 'invalid' };
	const posted = (await listed(env, accountList(poster))).filter(
		({ record }) => record.poster === poster
	).length;
	if (posted >= MAX_POSTED_GAMES) return { ok: false, reason: 'limit' };
	const refusal = await publicRefusal(env, poster, visibility);
	if (refusal) return { ok: false, reason: refusal };
	const { host, ...rest } = draft;
	for (let tries = 0; tries < 5; tries++) {
		const id = newId();
		const made = await scheduledGame(env, id)?.create(
			{
				draft: { ...rest, visibility },
				poster,
				host: host === 'me' ? poster : null,
				room: null,
				created: now
			},
			now
		);
		if (!made) continue;
		await mine.add(id, now);
		await Promise.all(shownLists(visibility).map((key) => list(env, key)?.add(id, now)));
		await tellDiscord(env, groupsIn(visibility));
		waitUntil(tellMembers(env, groupsIn(visibility), { id, ...rest }, poster));
		return { ok: true, id };
	}
	return { ok: false, reason: 'invalid' };
}

/** Why the account may not post or go to a game shown to `visibility`: only Public games ask. */
const publicRefusal = async (env: Env, account: string, visibility: readonly string[] = []) =>
	visibility.includes(PUBLIC_VISIBILITY) ? publicPlayRefusal(env, account) : undefined;

async function edit(
	env: Env,
	poster: string,
	id: string,
	raw: unknown,
	waitUntil: (promise: Promise<unknown>) => void
): Promise<ScheduleChange> {
	const now = Date.now();
	const draft = parseDraft(raw, now);
	if (!draft) return { ok: false, reason: 'invalid' };
	const stub = scheduledGame(env, id);
	const before = await stub?.get(now);
	const cohost = !!before && before.poster !== poster && (await actsAsCohost(env, before, poster));
	if (!stub || !before || (before.poster !== poster && !cohost)) {
		return { ok: false, reason: 'not-found' };
	}
	// A co-host leaves where it shows alone, and may not be in those groups.
	const visibility = cohost
		? before.draft.visibility
		: await checkVisibility(env, poster, draft, before.draft.visibility);
	if (!visibility) return { ok: false, reason: 'not-member' };
	const refusal = await publicRefusal(env, poster, visibility);
	if (refusal) return { ok: false, reason: refusal };
	const { host, ...rest } = draft;
	// A co-host who isn't told the place can't have seen it to change it.
	if (cohost && before.draft.place && !seesPlace(before, poster) && rest.location !== 'online') {
		rest.place = before.draft.place;
	}
	if (!(await stub.edit(poster, { ...rest, visibility }, host, now))) {
		return { ok: false, reason: 'not-found' };
	}
	const was = new Set(shownLists(before.draft.visibility));
	const after = new Set(shownLists(visibility));
	await Promise.all([
		...[...was].filter((k) => !after.has(k)).map((k) => list(env, k)?.remove(id)),
		...[...after].filter((k) => !was.has(k)).map((k) => list(env, k)?.add(id, now))
	]);
	await afterChange(env, id, now);
	await tellDiscord(env, groupsIn([...new Set([...before.draft.visibility, ...visibility])]));
	const added = groupsIn(visibility).filter((code) => !before.draft.visibility.includes(code));
	waitUntil(tellMembers(env, added, { id, ...rest }, poster));
	return { ok: true, id };
}

/** Seats or the start may have changed: free seats are filled, and reminders looked at again. */
async function afterChange(env: Env, id: string, now: number): Promise<void> {
	try {
		const seated = await scheduledGame(env, id)?.fillSeats(now);
		if (seated) await pushNotice(env, 'seat', { id, ...seated });
		await ringFor(env, id);
	} catch {
		// The shared data Worker is older than this app: nobody waits or is reminded there yet.
	}
}

/** Takes a game off every list it was on. */
async function unlist(env: Env, id: string, people: string[], visibility: string[]) {
	await Promise.all([
		...people.map((p) => list(env, accountList(p))?.remove(id)),
		...shownLists(visibility).map((key) => list(env, key)?.remove(id))
	]);
}

export async function act(
	env: Env,
	accountId: string,
	id: string,
	action: string,
	body: Record<string, unknown> | undefined,
	waitUntil: (promise: Promise<unknown>) => void
): Promise<Response> {
	const stub = scheduledGame(env, id);
	if (!stub) return fail(503, 'Scheduled games aren’t available on this site.');
	const now = Date.now();
	// Going to a public game, or hosting it, is playing with strangers: for 18 or over.
	if (
		(action === 'going' && body?.going === true) ||
		(action === 'answer' && body?.answer === 'maybe') ||
		(action === 'host' && body?.host === true)
	) {
		const visibility = (await stub.get(now))?.draft.visibility;
		const refusal = await publicRefusal(env, accountId, visibility);
		if (refusal) return json({ ok: false, reason: refusal } satisfies ScheduleChange);
	}
	switch (action) {
		case 'edit':
			return json(await edit(env, accountId, id, body?.draft, waitUntil));
		case 'cancel': {
			const gone = await stub.cancel(accountId, now);
			if (!gone) return json({ ok: false, reason: 'not-found' } satisfies ScheduleChange);
			// First, and waited for: a post whose game is gone without this is deleted, not updated.
			await tellDiscord(env, groupsIn(gone.visibility), id);
			// It stays on the lists of those who were going, which say it is cancelled.
			await unlist(env, id, [accountId], gone.visibility);
			waitUntil(pushNotice(env, 'cancelled', { id, ...gone }));
			return json({ ok: true, id } satisfies ScheduleChange);
		}
		case 'going': {
			const on = body?.going === true;
			const answer = await stub.going(accountId, on, now, body?.wait === true);
			if (answer === 'not-found') return json({ ok: false, reason: 'not-found' });
			if (answer === 'full') return json({ ok: false, reason: 'full' } satisfies ScheduleChange);
			const record = await stub.get(now);
			const mine = list(env, accountList(accountId));
			if (on) await mine?.add(id, now);
			else if (record?.poster !== accountId && answer === 'ok') await mine?.remove(id);
			if (!on && answer === 'ok') waitUntil(afterChange(env, id, now));
			waitUntil(tellDiscord(env, groupsIn(record?.draft.visibility ?? [])));
			return json({ ok: true, id } satisfies ScheduleChange);
		}
		case 'answer': {
			const given = SCHEDULE_ANSWERS.find((each) => each === body?.answer);
			if (!given) return fail(400, 'Bad answer.');
			const answer = await stub.answer(accountId, given, now);
			if (answer !== 'ok') return json({ ok: false, reason: 'not-found' } satisfies ScheduleChange);
			await list(env, accountList(accountId))?.add(id, now);
			// A seat or a place in line they gave up goes to whoever is next.
			waitUntil(afterChange(env, id, now));
			const record = await stub.get(now);
			waitUntil(tellDiscord(env, groupsIn(record?.draft.visibility ?? [])));
			return json({ ok: true, id } satisfies ScheduleChange);
		}
		case 'cohost': {
			const who = typeof body?.id === 'string' ? body.id : '';
			const answer = await stub.cohost(accountId, who, body?.on === true, now);
			if (answer !== 'ok' && answer !== 'added') {
				return json({ ok: false, reason: answer } satisfies ScheduleChange);
			}
			const record = answer === 'added' ? await stub.get(now) : undefined;
			if (record) {
				const { name, at } = record.draft;
				waitUntil(pushNotice(env, 'cohost', { id, name, at, people: [who] }));
			}
			return json({ ok: true, id } satisfies ScheduleChange);
		}
		case 'host': {
			const answer = await stub.host(accountId, body?.host === true, now);
			if (answer !== 'ok') return json({ ok: false, reason: answer } satisfies ScheduleChange);
			if (body?.host === true) await list(env, accountList(accountId))?.add(id, now);
			waitUntil(tellDiscord(env, groupsIn((await stub.get(now))?.draft.visibility ?? [])));
			return json({ ok: true, id } satisfies ScheduleChange);
		}
		case 'open': {
			const room = typeof body?.room === 'string' ? normaliseRoomCode(body.room) : undefined;
			if (!room) return fail(400, 'Bad room code.');
			const before = await stub.get(now);
			const refused =
				before &&
				before.host !== accountId &&
				before.poster !== accountId &&
				!(await actsAsCohost(env, before, accountId));
			const people = refused ? undefined : await stub.open(accountId, room, now);
			if (!people) return json({ ok: false, reason: 'not-found' } satisfies ScheduleChange);
			const record = await stub.get(now);
			if (people.length && record) waitUntil(pushOpen(env, id, record.draft.name, people));
			waitUntil(tellDiscord(env, groupsIn(record?.draft.visibility ?? [])));
			return json({ ok: true, id } satisfies ScheduleChange);
		}
		case 'remind': {
			const minutes = SCHEDULE_REMINDERS.find((m) => m === body?.minutes);
			if (minutes === undefined) return fail(400, 'Bad reminder.');
			if (!(await stub.remind(accountId, minutes, now))) {
				return json({ ok: false, reason: 'not-found' } satisfies ScheduleChange);
			}
			await ringFor(env, id);
			return json({ ok: true, id } satisfies ScheduleChange);
		}
		case 'place': {
			const shown =
				typeof body?.account === 'string' &&
				(await stub.showPlace(accountId, body.account, body.on === true, now));
			return json(
				(shown ? { ok: true, id } : { ok: false, reason: 'not-found' }) satisfies ScheduleChange
			);
		}
		case 'here':
			await stub.here(accountId, now);
			return json({ ok: true, id } satisfies ScheduleChange);
	}
	return fail(404, 'Not found');
}

/**
 * A member left the group `code`, or it was deleted (no `poster`): the games they posted, or
 * all of them, stop showing in it. A game stays with its poster, who can still edit it.
 */
export async function unlistFromGroup(env: Env, code: string, poster?: string): Promise<void> {
	const shown = list(env, groupList(code));
	if (!shown) return;
	const now = Date.now();
	await Promise.all(
		(await shown.ids()).map(async (id) => {
			const stub = scheduledGame(env, id);
			if (poster && (await stub?.get(now))?.poster !== poster) return;
			await stub?.hideFrom(code);
			await shown.remove(id);
		})
	);
	await tellDiscord(env, [code]);
}

/** Every game the account posted or is going to, as its page shows it, for "Download my data". */
export async function accountSchedule(env: Env, accountId: string): Promise<ScheduleView[]> {
	const ids = (await list(env, accountList(accountId))?.ids()) ?? [];
	const now = Date.now();
	const games = await Promise.all(
		ids.map(async (id) => {
			const record = await scheduledGame(env, id)?.get(now);
			return record && view(env, id, record, accountId);
		})
	);
	const found = games.filter((g) => g !== undefined);
	return Promise.all(
		found.map(async (game) => {
			const stub = game.mine && game.cover ? scheduledGame(env, game.id) : undefined;
			const record = await stub?.get(now);
			const picture = stub && record && (await coverData(stub, record));
			return picture ? { ...game, picture } : game;
		})
	);
}

/** Called when an account is deleted: it leaves every game, and the games it posted go. */
export async function forgetSchedule(env: Env, accountId: string): Promise<void> {
	const mine = list(env, accountList(accountId));
	if (!mine) return;
	try {
		const ids = await mine.ids();
		await Promise.all(
			ids.map(async (id) => {
				const gone = await scheduledGame(env, id)?.forget(accountId);
				if (gone?.deleted) await unlist(env, id, gone.people, gone.visibility);
				else await afterChange(env, id, Date.now());
				const shown = gone?.deleted
					? gone.visibility
					: ((await scheduledGame(env, id)?.get(Date.now()))?.draft.visibility ?? []);
				await tellDiscord(env, groupsIn(shown));
			})
		);
		await Promise.all(ids.map((id) => mine.remove(id)));
		await mine.forgetNotices();
	} catch {
		// The shared data Worker is older than this app: it holds none of these yet.
	}
}

/** Handles `/api/scheduled` and below; undefined for any other path. */
export async function handleSchedule(
	request: Request,
	env: Env,
	url: URL,
	waitUntil: (promise: Promise<unknown>) => void
): Promise<Response | undefined> {
	const path = url.pathname;
	if (path !== SCHEDULE_API && !path.startsWith(`${SCHEDULE_API}/`)) return undefined;
	const method = request.method;
	if (method !== 'GET' && !sameOriginJson(request, url)) {
		return fail(403, 'This request must come from the app.');
	}
	if (!env.DATA) return fail(503, 'Scheduled games aren’t available on this site.');
	const auth = await getUser(request, env);
	const viewer = auth?.userId;

	if (path === SCHEDULE_PUBLIC_API) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		return json({ games: await readList(env, PUBLIC_LIST, viewer) } satisfies ScheduleListBody);
	}
	const covered = parseScheduleCoverPath(path);
	if (covered) {
		const game = scheduledGame(env, covered.id);
		if (method !== 'GET' || !game) return fail(405, 'Method not allowed');
		return coverFile(request, env, url, game, covered.hash);
	}
	const target = parseSchedulePath(path);
	if (target && !target.action) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		const record = await scheduledGame(env, target.id)?.get(Date.now());
		if (!record) return fail(404, 'This game is no longer scheduled.');
		const shown = await view(env, target.id, record, viewer);
		const admin = shown.cover && auth && (await isAdmin(env, url, auth));
		return json(admin ? { ...shown, admin: true } : shown);
	}

	if (!viewer) return fail(401, 'Sign in first.');
	// A picture is longer than the other changes' bodies.
	if (target?.action === 'cover' && method === 'POST') {
		const game = scheduledGame(env, target.id);
		if (!game) return fail(503, 'Scheduled games aren’t available on this site.');
		return setCover(request, env, url, target.id, game);
	}
	if (path === SCHEDULE_API) {
		if (method === 'GET') {
			// One they can't go to leaves their own list, unless they posted it.
			const games = await readList(
				env,
				accountList(viewer),
				viewer,
				(record) => record.poster === viewer || roleOf(record, viewer) !== 'declined'
			);
			return json({ games } satisfies ScheduleListBody);
		}
		if (method !== 'POST') return fail(405, 'Method not allowed');
		const body = await readBody(request, 8192);
		const refused = refuseWords(...draftWords(body?.draft));
		if (refused) return refused;
		return json(await create(env, viewer, body?.draft, waitUntil));
	}
	if (method !== 'POST') return fail(405, 'Method not allowed');
	const body = await readBody(request, 8192);
	if (path === SCHEDULE_GROUP_API) {
		const code = normaliseGroupCode(body?.code);
		if (!code || !(await friendGroup(env, code).isMember(viewer))) return fail(404, 'Not found');
		return json({ games: await readList(env, groupList(code), viewer) } satisfies ScheduleListBody);
	}
	if (!target?.action) return fail(404, 'Not found');
	const refused = refuseWords(...draftWords(body?.draft));
	if (refused) return refused;
	return act(env, viewer, target.id, target.action, body, waitUntil);
}
