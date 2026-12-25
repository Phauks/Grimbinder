import type { PushKind } from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import type { PushAddress } from '../../src/lib/core/sync/web-push.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import { friendBook, type BookEnv } from './routes.ts';

/**
 * The devices account `id` gets `kind` notifications on. A device keeps its push address while
 * another account is in use on it (Trevor, 2026-12-23), so one the account has since been signed
 * out of, there or from elsewhere, is forgotten here rather than told anything more.
 */
export async function devicesToPush(
	env: AccountEnv & BookEnv,
	id: string,
	kind: PushKind = 'invites'
): Promise<PushAddress[]> {
	const book = friendBook(env, id);
	const devices = await book.invitePushTargets(Date.now(), kind);
	if (!devices.length) return [];
	const live = new Set(await userStub(env, id).liveSessions(Date.now()));
	const gone = devices.filter(({ session }) => session !== undefined && !live.has(session));
	if (gone.length) {
		await book.dropPushDevices(
			gone.map(({ endpoint }) => endpoint),
			kind
		);
	}
	return devices
		.filter((device) => !gone.includes(device))
		.map(({ endpoint, keys }) => ({ endpoint, keys }));
}
