/**
 * Game invite notifications (plan F8): an account that turned on "Notify me of game invites"
 * keeps each such device's push address on its friend book, and a friend's new invite (plan
 * F4) is pushed to them through the app's one push sender (worker/push.ts). Invites only, and
 * nothing until the switch is on. The push carries who sent it and the script's name, never the
 * room code: a tap opens Friends, whose invite has Join.
 */
import {
	FRIEND_PUSH_API,
	PUSH_KINDS,
	type InvitePushState,
	type PushKind
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import {
	groupGamePushMessage,
	INVITE_PUSH_TTL_SECONDS,
	invitePushMessage
} from '../../src/lib/core/sync/invite-push.ts';
import { parsePushAddress, type PushAddress } from '../../src/lib/core/sync/web-push.ts';
import { readBody } from '../account/routes.ts';
import { userStub } from '../account/objects.ts';
import { pushToPhones, type PushTarget } from '../push.ts';
import { devicesToPush } from './push-devices.ts';
import { fail, friendBook, json, type FriendsEnv } from './routes.ts';

/** A push address's endpoint as sent, or undefined. */
function endpointOf(value: unknown): string | undefined {
	return typeof value === 'string' && value.length <= 1024 ? value : undefined;
}

/**
 * The devices `other` gets invite notifications on, unless `from` already has an invite to
 * `code` waiting there (sending it again renews it without a second notification). Empty while
 * the shared data Worker is older than this app.
 */
export async function invitePushTargets(
	env: FriendsEnv,
	other: string,
	from: string,
	code: string
): Promise<PushAddress[]> {
	try {
		const book = friendBook(env, other);
		const waiting = await book.invites(Date.now());
		if (waiting.some((invite) => invite.sender === from && invite.code === code)) return [];
		return await devicesToPush(env, other);
	} catch {
		return [];
	}
}

/** Pushes `from`'s invite to `other`'s devices, and forgets those the push service says are gone. */
export async function pushInvite(
	env: FriendsEnv,
	other: string,
	from: string,
	title: string,
	to: PushAddress[]
): Promise<void> {
	if (!to.length) return;
	try {
		const sender = await userStub(env, from).profile();
		const message = invitePushMessage(sender?.username ?? null, title);
		const targets = to.map((address): PushTarget => [address.endpoint, address, other]);
		const gone = await pushToPhones(env, targets, message, INVITE_PUSH_TTL_SECONDS);
		if (gone.length) await friendBook(env, other).dropPushDevices(gone);
	} catch {
		// The invite still waits on Friends; only the notification is missed.
	}
}

/**
 * A new game in one of `members`' groups (plan M119), pushed to each one's group devices: who
 * started it, the script and the group's name, never a code. A member's devices the push
 * service says are gone are forgotten.
 */
export async function pushGroupGame(
	env: FriendsEnv,
	members: string[],
	from: string,
	group: string,
	title: string,
	/** The game is already on and asks for more players (plan M242). */
	needs = false
): Promise<void> {
	if (!members.length) return;
	try {
		// Blocked either way, one doesn't hear of the other's game.
		const apart = new Set(await friendBook(env, from).apart());
		const sender = await userStub(env, from).profile();
		const message = groupGamePushMessage(sender?.username ?? null, group, title, needs);
		await Promise.all(
			members
				.filter((member) => !apart.has(member))
				.map(async (member) => {
					try {
						const book = friendBook(env, member);
						const to = await devicesToPush(env, member, 'groups');
						if (!to.length) return;
						const targets = to.map((address): PushTarget => [address.endpoint, address, member]);
						const gone = await pushToPhones(env, targets, message, INVITE_PUSH_TTL_SECONDS);
						if (gone.length) await book.dropPushDevices(gone, 'groups');
					} catch {
						// That member only misses the notification; the game still shows in the group.
					}
				})
		);
	} catch {
		// Nobody is told; the game still shows in the group.
	}
}

/** Handles `/api/friends/push` for `accountId`; undefined for any other path. */
export async function handleInvitePush(
	request: Request,
	env: FriendsEnv,
	path: string,
	accountId: string,
	session: string
): Promise<Response | undefined> {
	if (path !== FRIEND_PUSH_API) return undefined;
	if (request.method !== 'PUT' && request.method !== 'POST') return fail(404, 'Not found');
	const body = await readBody(request, 4096);
	const book = friendBook(env, accountId);
	// Game invites unless it says otherwise: each kind keeps its own devices.
	const kind: PushKind = PUSH_KINDS.find((known) => known === body?.kind) ?? 'invites';
	try {
		if (request.method === 'POST') {
			const endpoint = endpointOf(body?.endpoint);
			if (!endpoint) return fail(400, 'Bad push address.');
			return json((await book.pushDevice(endpoint, kind, session)) satisfies InvitePushState);
		}
		if (body?.on === true) {
			const address = parsePushAddress(body.address);
			if (!address) return fail(400, 'Bad push address.');
			await book.addPushDevice(address, Date.now(), kind, session);
			return json({ on: true } satisfies InvitePushState);
		}
		const endpoint = endpointOf(body?.endpoint);
		if (body?.on !== false || !endpoint) return fail(400, 'Bad push address.');
		await book.dropPushDevices([endpoint], kind);
		return json({ on: false } satisfies InvitePushState);
	} catch {
		// The shared data Worker is older than this app: there is nowhere to keep it yet.
		return fail(503, 'Not available yet. Try again later.');
	}
}
