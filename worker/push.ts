import { DurableObject } from 'cloudflare:workers';
import { makeSigningKey, type SigningKey } from './app-signing.ts';
import type { AppLine } from './app-line.ts';
import { noStore } from './http.ts';
import {
	appLine,
	isAppPush,
	makePushKeys,
	parsePushAddress,
	publicPushKey,
	pushAddressGone,
	pushRequest,
	type PushAddress,
	type PushKeys
} from '../src/lib/core/sync/web-push.ts';
import {
	CALL_TOWN_PUSH_TTL_SECONDS,
	pushTargets,
	setPushAddress,
	type PushAddresses,
	type PushMessage
} from '../src/lib/core/sync/room-push.ts';
import { appPush } from '../src/lib/core/protocol/push/shown.ts';

export interface PushEnv {
	PUSH_KEYS: DurableObjectNamespace<PushKeyStore>;
	APP_LINES: DurableObjectNamespace<AppLine>;
	/** "off" in the local e2e server: no push leaves for a push service. */
	OTHER_SITES?: string;
}

/** Where phones get the key they subscribe with (core/sync/web-push.ts). */
export const PUSH_KEY_API = '/api/push-key';

function keyStore(env: PushEnv) {
	return env.PUSH_KEYS.get(env.PUSH_KEYS.idFromName('vapid'));
}

/**
 * The app's push signing keys (VAPID, RFC 8292), made here the first time they are needed and
 * kept, so there is no secret to set up (plan U12). Each deployment's storage has its own, and
 * a phone's push address only works with the keys it subscribed with.
 */
export class PushKeyStore extends DurableObject {
	async keys(): Promise<PushKeys> {
		const kept = await this.ctx.storage.get<PushKeys>('keys');
		if (kept) return kept;
		const keys = await makePushKeys();
		await this.ctx.storage.put('keys', keys);
		return keys;
	}

	/**
	 * What our own app's updates are signed with (app-files.ts), in a store of its own. Without
	 * it, installed apps can't update any more.
	 */
	async updateKey(): Promise<SigningKey> {
		const kept = await this.ctx.storage.get<SigningKey>('update-key');
		if (kept) return kept;
		const key = await makeSigningKey();
		await this.ctx.storage.put('update-key', key);
		return key;
	}
}

/** `GET /api/push-key`: the public key phones subscribe with. Undefined for other paths. */
export async function handlePushKey(
	request: Request,
	env: PushEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== PUSH_KEY_API) return undefined;
	if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
	const key = await publicPushKey(await keyStore(env).keys());
	return Response.json({ key }, { headers: noStore });
}

/** Whom to forget when the address is gone, the address, and the account it is for. */
export type PushTarget = [id: string, address: PushAddress, account?: string];

/**
 * Pushes `message` to each phone, and returns the members whose address the push service says
 * is gone, for the room (or account) to forget. A push that fails otherwise is only missed.
 * `ttl`: how long the push service may hold it for a phone that is off, in seconds.
 */
export async function pushToPhones(
	env: PushEnv,
	to: PushTarget[],
	message: PushMessage,
	ttl = CALL_TOWN_PUSH_TTL_SECONDS
): Promise<string[]> {
	if (!to.length || env.OTHER_SITES === 'off') return [];
	const keys = await keyStore(env).keys();
	const gone = await Promise.all(
		to.map(async ([id, address, account]) => {
			try {
				const line = appLine(address);
				if (line) {
					const news = { ...appPush(message), ...(account && { to: account }) };
					const stub = env.APP_LINES.get(env.APP_LINES.idFromName(line));
					return (await stub.tell(news.tag, news, ttl)) ? undefined : id;
				}
				const about = isAppPush(address) ? appPush(message) : message;
				const body = JSON.stringify({ ...about, ...(account && { to: account }) });
				const { url, init } = await pushRequest(address, body, keys, Date.now(), ttl);
				const response = await fetch(url, init);
				return pushAddressGone(response.status) ? id : undefined;
			} catch {
				return undefined;
			}
		})
	);
	return gone.filter((id) => id !== undefined);
}

/** A room's lists of addresses: for Back to town, and for a slow game's news (plan M198). */
export type PushList = 'push' | 'slow-push';

/**
 * Sets the push address Back to town reaches member `id` at in a room's storage (plan U12), or
 * forgets it when the phone sent none. An address that isn't a push service's is ignored.
 */
export async function setRoomPushAddress(
	storage: DurableObjectStorage,
	id: string,
	sent: unknown,
	key: PushList = 'push'
): Promise<void> {
	const address = sent === undefined ? undefined : parsePushAddress(sent);
	if (sent !== undefined && !address) return;
	const addresses = (await storage.get<PushAddresses>(key)) ?? {};
	const next = setPushAddress(addresses, id, address);
	if (next !== addresses) await storage.put(key, next);
}

/** Pushes a room's Back to town call to its phones not `showing` the app, and forgets gone ones. */
export async function pushCallTown(
	env: PushEnv,
	storage: DurableObjectStorage,
	showing: ReadonlySet<string>
): Promise<void> {
	const addresses = (await storage.get<PushAddresses>('push')) ?? {};
	const code = await storage.get<string>('code');
	const gone = await pushToPhones(env, pushTargets(addresses, showing), {
		type: 'call-town',
		...(code ? { code } : {})
	});
	for (const id of gone) await setRoomPushAddress(storage, id, undefined);
}
