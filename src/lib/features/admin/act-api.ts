import { MAINTENANCE_HEADER, readMaintenance } from '#lib/core/maintenance/maintenance.ts';
import { adminCode, refusalOf } from '#lib/features/account/admin-code.svelte.ts';
import { maintenance } from '#lib/features/maintenance/maintenance.svelte.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	MODERATOR_ACT_API,
	type ModeratorAct
} from '#lib/core/protocol/admin/moderator-protocol.ts';
import {
	ADMIN_GROUPS_API,
	type AdminGroup,
	type AdminGroups
} from '#lib/core/protocol/admin/admin-groups-protocol.ts';
import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	type ActDone,
	type ActRequest,
	type SiteActRequest,
	type AdminLog
} from '#lib/core/protocol/admin/act-protocol.ts';

export const post = (path: string, body: unknown) =>
	fetchWithTimeout(path, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});

/** Does it, with the code a deletion wants; throws with the server's words when it can't be done. */
export async function act(request: ActRequest, code?: string): Promise<ActDone> {
	const response = await post(ADMIN_ACT_API, { ...request, code });
	if (!response.ok) throw await refusalOf(response);
	if (code) adminCode.taken();
	return (await response.json()) as ActDone;
}

/** What a moderator does about a report; throws as `act` does. */
export async function moderate(request: ModeratorAct): Promise<ActDone> {
	const response = await post(MODERATOR_ACT_API, request);
	if (!response.ok) throw new Error(await response.text());
	return (await response.json()) as ActDone;
}

/** Closes the site for maintenance, changes that or opens it again; throws as `act` does. */
export async function actOnSite(request: SiteActRequest): Promise<void> {
	const response = await post(ADMIN_ACT_API, request);
	if (!response.ok) throw new Error(await response.text());
	maintenance.changed(readMaintenance(response.headers.get(MAINTENANCE_HEADER)));
}

export async function loadLog(): Promise<AdminLog> {
	const response = await post(ADMIN_LOG_API, {});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as AdminLog;
}

/** The player groups with Pro licenses, or with `code` the one group that has it, if any. */
export async function loadGroups(code?: string): Promise<AdminGroup[]> {
	const response = await post(ADMIN_GROUPS_API, { code });
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return ((await response.json()) as AdminGroups).groups;
}
