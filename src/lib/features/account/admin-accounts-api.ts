import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	ADMIN_ACCOUNTS_LIST,
	adminAccountPath,
	type AccountRecord,
	type AdminAccount,
	type AdminAccountList
} from '#lib/core/protocol/account/admin-accounts-protocol.ts';

/** Not an admin account (or signed out): the Worker answers 404. */
export class NotAdminError extends Error {}

/** Every route wants a JSON body from our own page (worker/admin-accounts.ts). */
function call(path: string, method: string, body: unknown = {}): Promise<Response> {
	return fetchWithTimeout(path, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
}

async function read<T>(response: Response): Promise<T> {
	if (response.status === 404) throw new NotAdminError();
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as T;
}

/** Every account, by email (plan S27). */
export async function listAccounts(): Promise<AdminAccount[]> {
	return (await read<AdminAccountList>(await call(ADMIN_ACCOUNTS_LIST, 'POST'))).accounts;
}

/** What it was reported for, and what admins did about it. */
export async function loadRecord(id: string): Promise<AccountRecord> {
	return read<AccountRecord>(await call(adminAccountPath(id, 'record'), 'POST'));
}

/** Signs it out on every device. */
export async function signAccountOut(id: string): Promise<void> {
	await read(await call(adminAccountPath(id, 'sign-out'), 'POST'));
}
