import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	ADMIN_CLEAR_SIGN_API,
	ADMIN_PERSON_USAGE_API,
	ADMIN_SIGNS_API,
	ADMIN_USAGE_API,
	type ClearSign,
	type PersonUsage,
	type SignList,
	type SignRow,
	type UsageList
} from '#lib/core/protocol/admin/usage-protocol.ts';

async function send(path: string, body: unknown): Promise<Response> {
	const response = await fetchWithTimeout(path, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response;
}

const ask = async <T>(path: string, body: unknown): Promise<T> =>
	(await (await send(path, body)).json()) as T;

/** What every account used in a month, this one if none is named. */
export const loadUsage = (month?: string) => ask<UsageList>(ADMIN_USAGE_API, { month });

/** One account's last six months. The admin log says it was opened. */
export const loadPersonUsage = (account: string) =>
	ask<PersonUsage>(ADMIN_PERSON_USAGE_API, { account });

/** What is worth a look now, for everyone. */
export const loadSigns = async (): Promise<SignRow[]> =>
	(await ask<SignList>(ADMIN_SIGNS_API, {})).signs;

/** It looks fine: it stays away until it grows a lot. The admin log says who said so. */
export async function clearSign(sign: ClearSign): Promise<void> {
	await send(ADMIN_CLEAR_SIGN_API, sign);
}
