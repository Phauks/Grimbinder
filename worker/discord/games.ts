/**
 * A group's games as the Discord bot's posts tell of them: the rooms its Storytellers show in it,
 * and the games scheduled in it. Read again each time a post might need to change, so a post
 * never says more than the game does now.
 */
import type {
	GamePost,
	OpenGamePost,
	ScheduledGamePost
} from '../../src/lib/core/discord/posts.ts';
import { SITE_URL } from '../../src/lib/core/brand.ts';
import { SCHEDULE_OVER_AFTER_MS } from '../../src/lib/core/schedule/schedule.ts';
import { GROUP_GAME_TTL_MS } from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { userStub } from '../account/objects.ts';
import { friendGroup } from '../friends/groups.ts';
import type { FriendsEnv } from '../friends/routes.ts';
import { gameName } from '../link-preview.ts';
import { groupSchedule, scheduledGame } from '../schedule-routes.ts';
import type { GameRecord } from '../schedule.ts';

/**
 * A game's place on Discord, by where the game is kept: a room's code or a scheduled game's id for a
 * post, and `event:` with that id for its entry in the server's Events.
 */
export type GameKey = `room:${string}` | `game:${string}` | `event:${string}`;

/** What becomes of a post: it stays as `post` says, is finished with, or is taken down. */
export type Fate = { post: GamePost; done: boolean } | 'delete';

/** The link that opens a room, as the app shares it (core/share/link-preview.ts reads it). */
const joinLink = (room: string) => `${SITE_URL}/join/${room}#pick`;

async function username(env: FriendsEnv, id: string | null): Promise<string | null> {
	return (id && (await userStub(env, id).profile())?.username) || null;
}

async function groupName(env: FriendsEnv, group: string): Promise<string> {
	return (await friendGroup(env, group).info())?.name ?? '';
}

const roomView = (env: FriendsEnv, room: string) =>
	env.ROOMS.get(env.ROOMS.idFromName(room)).friendsView();

/** The rooms showing in the group that were first shown since `since`. */
export async function openGames(
	env: FriendsEnv,
	group: string,
	since: number,
	now: number
): Promise<{ key: GameKey; post: OpenGamePost }[]> {
	const [rooms, name] = await Promise.all([
		friendGroup(env, group).rooms(now),
		groupName(env, group)
	]);
	const found = await Promise.all(
		rooms
			.filter(({ at }) => at >= since)
			.map(async ({ room, storyteller, title, at }) => {
				if (!(await roomView(env, room))?.groups.includes(group)) return undefined;
				const post: OpenGamePost = {
					kind: 'open',
					title,
					host: await username(env, storyteller),
					group: name,
					at,
					link: joinLink(room)
				};
				return { key: `room:${room}` as const, post };
			})
	);
	return found.filter((game) => game !== undefined);
}

/** What becomes of an open game's post. */
export async function openGameFate(
	env: FriendsEnv,
	group: string,
	room: string,
	last: OpenGamePost,
	now: number
): Promise<Fate> {
	const view = await roomView(env, room);
	if (!view) return { post: { ...last, ended: last.ended ?? now }, done: true };
	if (!view.groups.includes(group)) return 'delete';
	// A Storyteller who left the group took the room with them; one only shown long ago is still on.
	const shown = (await friendGroup(env, group).rooms(now)).find((entry) => entry.room === room);
	if (!shown && now - last.at < GROUP_GAME_TTL_MS) return 'delete';
	// The group's owner can rename it.
	const post = { ...last, group: await groupName(env, group) };
	return { post: shown ? { ...post, title: shown.title } : post, done: false };
}

async function describeScheduled(
	env: FriendsEnv,
	group: string,
	id: string,
	{ draft, host, people, room }: GameRecord
): Promise<ScheduledGamePost> {
	const [hostName, name] = await Promise.all([username(env, host), groupName(env, group)]);
	return {
		kind: 'scheduled',
		title: draft.name,
		host: host ? (hostName ?? 'No username') : null,
		group: name,
		at: draft.at,
		going: people.length,
		seats: draft.seats,
		games: draft.games.flatMap((game) => gameName(game) ?? []),
		inPerson: draft.location === 'person',
		state: room ? 'open' : 'coming',
		link: `${SITE_URL}/scheduled/${id}`
	};
}

/** The games scheduled in the group, soonest first. */
export async function scheduledGames(
	env: FriendsEnv,
	group: string,
	now: number
): Promise<{ key: GameKey; id: string; post: ScheduledGamePost }[]> {
	const games = await Promise.all(
		(await groupSchedule(env, group, now)).map(async ({ id, record }) => ({
			key: `game:${id}` as const,
			id,
			post: await describeScheduled(env, group, id, record)
		}))
	);
	return games.sort((a, b) => a.post.at - b.post.at);
}

/** What becomes of a scheduled game's post. `cancelled`: its poster cancelled it. */
export async function scheduledGameFate(
	env: FriendsEnv,
	group: string,
	id: string,
	last: ScheduledGamePost,
	cancelled: boolean,
	now: number
): Promise<Fate> {
	const record = await scheduledGame(env, id)?.get(now);
	if (cancelled || record?.cancelled !== undefined) {
		return { post: { ...last, state: 'cancelled' }, done: true };
	}
	// Over: a game that repeats has moved to its next date, which gets a post of its own.
	if (now >= last.at + SCHEDULE_OVER_AFTER_MS) {
		return { post: { ...last, state: 'over' }, done: true };
	}
	if (!record?.draft.visibility.includes(group)) return 'delete';
	return { post: await describeScheduled(env, group, id, record), done: false };
}
