/**
 * `/api/friends/room-blocks`: who in a live room this account blocks, so the app covers what they
 * write in the game's chat (Trevor, 2026-12-25), and blocking or unblocking one of them from
 * there. Only someone whose own account is in the room may ask. It answers with speaker ids,
 * never accounts.
 */
import { normaliseRoomCode } from '../../src/lib/core/sync/room-code.ts';
import type { RoomBlocksResponse } from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { act, friendBook, type FriendsEnv } from './routes.ts';

export async function roomBlocks(
	env: FriendsEnv,
	accountId: string,
	body: Record<string, unknown> | undefined
): Promise<RoomBlocksResponse> {
	const code = typeof body?.code === 'string' ? normaliseRoomCode(body.code) : undefined;
	if (!code) return { blocked: [] };
	const speakers = await env.ROOMS.get(env.ROOMS.idFromName(code)).speakerAccounts(accountId);
	if (!speakers) return { blocked: [] };
	const { speaker, block } = body ?? {};
	const other =
		typeof speaker === 'string' && Object.hasOwn(speakers, speaker) ? speakers[speaker] : undefined;
	if (other && other !== accountId && typeof block === 'boolean') {
		await setBlock(env, accountId, other, block);
	}
	const { blocked } = await friendBook(env, accountId).contents(Date.now());
	const ids = new Set(blocked.map(({ id }) => id));
	return { blocked: Object.keys(speakers).filter((who) => ids.has(speakers[who])) };
}

/**
 * Refused where Add friend is: the Friends page lists whom you block by username, which someone
 * who can't be found doesn't show to the people they play with.
 */
async function setBlock(
	env: FriendsEnv,
	accountId: string,
	other: string,
	block: boolean
): Promise<void> {
	const relation = await friendBook(env, accountId).relationTo(other);
	if (relation.blocked === block) return;
	if (block && !relation.friend && !(await friendBook(env, other).isFindable())) return;
	await act(env, accountId, block ? 'block' : 'unblock', other);
}
