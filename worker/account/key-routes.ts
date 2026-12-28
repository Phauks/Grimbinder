/**
 * `/api/account/keys`: listing, making, changing and revoking an account's API keys. A signed-in
 * session only, never a key; making and changing one also need the owner (confirm-routes.ts).
 *
 * An admin key (worker/admin-keys.ts) is made and changed only by a session with admin rights.
 * Every admin is emailed about it, and it goes in the admin log (Trevor, 2026-12-24).
 */
import {
	adminKeyAllowed,
	isAdminKey,
	readItems,
	readKeyName,
	readKeyTimes,
	readScopes,
	type AccountKey,
	type CreateKeyResponse,
	type KeyRequest,
	type KeysResponse
} from '../../src/lib/core/protocol/account/account-keys.ts';
import { readAddresses } from '../../src/lib/core/protocol/account/key-addresses.ts';
import type { KeyAction } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { emailAdmins } from '../admin-emails.ts';
import { isAdmin } from '../admins.ts';
import { reportBox } from '../report-box.ts';
import { logSecurity } from '../security-log.ts';
import { adminKeyEmail } from './email.ts';
import { userStub, type Authenticated } from './objects.ts';
import { fail, json, readBody, type Env } from './routes.ts';

/** A key as sent: undefined when any part of it can't be. */
function readKeyRequest(
	body: Record<string, unknown> | undefined,
	now: number
): KeyRequest | undefined {
	const name = readKeyName(body?.name);
	const scopes = readScopes(body?.scopes);
	const items = readItems(body?.items === undefined ? null : body.items);
	const addresses = readAddresses(body?.addresses);
	const times = readKeyTimes(body?.startsAt ?? null, body?.expiresAt ?? null, now);
	if (!name || !scopes || items === undefined || addresses === undefined || !times) {
		return undefined;
	}
	return { name, scopes, items, addresses, ...times };
}

const BAD_KEY = 'Check the key’s name, permissions, dates and addresses.';

const BAD_ADMIN_KEY =
	'An admin key can only have admin permissions, and must expire within 90 days.';

/** Writes in the admin log that an admin key was made, changed or revoked. */
async function logAdminKey(
	env: Env,
	admin: string,
	action: Exclude<KeyAction, 'key-status'>,
	{ name, scopes }: Pick<AccountKey, 'name' | 'scopes'>
): Promise<void> {
	await reportBox(env).addLog({
		at: Date.now(),
		admin,
		action,
		key: name,
		...(action !== 'key-revoked' && { scopes })
	});
}

/** The account's keys, for its signed-in owner. Undefined for other paths. */
export async function handleKeys(
	request: Request,
	env: Env,
	url: URL,
	auth: Authenticated & { userId: string }
): Promise<Response | undefined> {
	const path = url.pathname;
	const method = request.method;
	const account = auth.userId;
	const user = userStub(env, account);
	const now = Date.now();
	if (path === '/api/account/keys' && method === 'GET') {
		return json({ keys: await user.listKeys(now) } satisfies KeysResponse);
	}
	if (path === '/api/account/keys' && method === 'POST') {
		const asked = readKeyRequest(await readBody(request, 10_000), now);
		if (!asked) return fail(400, BAD_KEY);
		const forAdmin = isAdminKey(asked.scopes);
		// To anyone else an admin permission is one that doesn't exist.
		if (forAdmin && !(await isAdmin(env, url, auth))) return fail(400, BAD_KEY);
		if (forAdmin && !adminKeyAllowed(asked, now)) return fail(400, BAD_ADMIN_KEY);
		const made = await user.createKey(asked, now);
		if (!made) return fail(409, 'You can’t have any more API keys. Revoke one first.');
		logSecurity('key-made', { account, key: made.info.id });
		if (forAdmin) {
			try {
				await logAdminKey(env, account, 'key-made', made.info);
			} catch (error) {
				// No admin key works that the log doesn't have.
				console.error('Admin key: not written down', String(error));
				await user.revokeKey(made.info.id);
				return fail(503, 'The key couldn’t be made. Try again.');
			}
			await emailAdmins(env, url, (to) => adminKeyEmail(to, made.info, auth.user.username, true));
		}
		return json(made satisfies CreateKeyResponse);
	}
	const one = /^\/api\/account\/keys\/([\w-]{1,32})(\/revoke)?$/.exec(path);
	if (!one || method !== (one[2] ? 'POST' : 'PUT')) return undefined;
	const before = await user.keyInfo(one[1], now);
	if (!before) return fail(404, 'No such key.');
	const wasAdmin = isAdminKey(before.scopes);
	if (one[2]) {
		await user.revokeKey(one[1]);
		logSecurity('key-revoked', { account, key: one[1] });
		if (wasAdmin) await logAdminKey(env, account, 'key-revoked', before);
		return json({ ok: true });
	}
	const asked = readKeyRequest(await readBody(request, 10_000), now);
	if (!asked) return fail(400, BAD_KEY);
	if (wasAdmin || isAdminKey(asked.scopes)) {
		if (!(await isAdmin(env, url, auth))) return fail(400, BAD_KEY);
		// A key already in use for something else never turns into an admin's.
		if (!wasAdmin || !adminKeyAllowed(asked, now)) return fail(400, BAD_ADMIN_KEY);
	}
	// Written down first: no admin key does more than the log says.
	if (wasAdmin) {
		try {
			await logAdminKey(env, account, 'key-changed', asked);
		} catch (error) {
			console.error('Admin key: not written down', String(error));
			return fail(503, 'The key couldn’t be changed. Try again.');
		}
	}
	const changed = await user.updateKey(one[1], asked, now);
	if (!changed) return fail(404, 'No such key.');
	logSecurity('key-changed', { account, key: one[1] });
	if (wasAdmin) {
		await emailAdmins(env, url, (to) => adminKeyEmail(to, changed, auth.user.username, false));
	}
	return json({ info: changed });
}
