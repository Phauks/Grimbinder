/** `/api/account/keys`: making, changing and revoking the account's API keys. */
import {
	readItems,
	readKeyName,
	readKeyTimes,
	readScopes,
	type CreateKeyResponse,
	type KeyRequest,
	type KeysResponse
} from '../../src/lib/features/account/account-keys.ts';
import { readAddresses } from '../../src/lib/features/account/key-addresses.ts';
import { fail, json } from '../friends/routes.ts';
import { logSecurity } from '../security-log.ts';
import type { AccountUser } from './objects.ts';
import { readBody } from './routes.ts';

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

const BAD_KEY =
	'An API key needs a name, at least one permission, an end date after its start date, and any addresses written as ranges.';

/** `/api/account/keys`: a signed-in session only, never a key. */
export async function handleKeys(
	request: Request,
	user: DurableObjectStub<AccountUser>,
	path: string,
	account: string
): Promise<Response | undefined> {
	const method = request.method;
	const now = Date.now();
	if (path === '/api/account/keys' && method === 'GET') {
		return json({ keys: await user.listKeys(now) } satisfies KeysResponse);
	}
	if (path === '/api/account/keys' && method === 'POST') {
		const asked = readKeyRequest(await readBody(request, 10_000), now);
		if (!asked) return fail(400, BAD_KEY);
		const made = await user.createKey(asked, now);
		if (!made) return fail(409, 'You can’t have any more API keys. Revoke one first.');
		logSecurity('key-made', { account, key: made.info.id });
		return json(made satisfies CreateKeyResponse);
	}
	const one = /^\/api\/account\/keys\/([\w-]{1,32})(\/revoke)?$/.exec(path);
	if (one && one[2] && method === 'POST') {
		if (!(await user.revokeKey(one[1]))) return fail(404, 'No such key.');
		logSecurity('key-revoked', { account, key: one[1] });
		return json({ ok: true });
	}
	if (one && !one[2] && method === 'PUT') {
		const asked = readKeyRequest(await readBody(request, 10_000), now);
		if (!asked) return fail(400, BAD_KEY);
		const changed = await user.updateKey(one[1], asked, now);
		if (!changed) return fail(404, 'No such key.');
		logSecurity('key-changed', { account, key: one[1] });
		return json({ info: changed });
	}
	return undefined;
}
