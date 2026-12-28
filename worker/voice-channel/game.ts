/** The game that someone started from a voice channel, in a room of their own. */
import { GROUP_GAME_TTL_MS } from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import type { ChannelGame } from '../../src/lib/core/sync/voice-channel.ts';
import { userStub } from '../account/objects.ts';
import { friendBook } from '../friends/routes.ts';
import type { RoomEnv } from '../room-env.ts';
import type { CallPlacesEnv } from './place.ts';

/**
 * A channel's game as it keeps it, only while its room has people in it, and for 12 hours at most,
 * as a game shown in a group is.
 */
export interface KeptGame extends ChannelGame {
	/** Who started it. */
	account: string;
	/** When they pressed Play a game. */
	startedAt: number;
	/** Everyone they blocked or who blocked them, by account. */
	apart: readonly string[];
}

const isOver = (startedAt: number) => Date.now() >= startedAt + GROUP_GAME_TTL_MS;

type GameEnv = RoomEnv & CallPlacesEnv;
const roomAt = (env: GameEnv, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

/** Room `code` as the game `account` starts; undefined unless they run it and it's open. */
export async function gameOf(
	env: GameEnv,
	account: string,
	code: string
): Promise<KeptGame | undefined> {
	if (!(await roomAt(env, code).friendsRoom(account))) return undefined;
	return gameNow(env, { account, code, startedAt: Date.now() });
}

/**
 * The game as it is now, whoever runs its room since: undefined once nobody is in the room, its
 * 12 hours are over, or the account that started it is closed.
 */
export async function gameNow(
	env: GameEnv,
	{ account, code, startedAt }: Pick<KeptGame, 'account' | 'code' | 'startedAt'>
): Promise<KeptGame | undefined> {
	if (isOver(startedAt)) return undefined;
	const [here, profile, apart] = await Promise.all([
		roomAt(env, code).peopleHere(),
		userStub(env, account).profile(),
		friendBook(env, account).apart()
	]);
	if (!here || !profile?.username || profile.suspended) return undefined;
	return { account, startedAt, apart, by: profile.username, code, here };
}

/** The game for `account`, unless they and its starter are kept apart. */
export function gameSeenBy(
	game: KeptGame | undefined,
	account: string,
	apart: readonly string[]
): { game?: ChannelGame } {
	if (
		!game ||
		isOver(game.startedAt) ||
		game.apart.includes(account) ||
		apart.includes(game.account)
	)
		return {};
	const { by, code, here } = game;
	return { game: { by, code, here } };
}
