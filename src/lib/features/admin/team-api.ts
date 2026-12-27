import { refusalOf } from '#lib/features/account/admin-code.svelte.ts';
import {
	TEAM_API,
	TEAM_CHANGE_API,
	type Team,
	type TeamChange
} from '#lib/core/protocol/admin/team-protocol.ts';
import { post } from './act-api.ts';

export async function loadTeam(): Promise<Team> {
	const response = await post(TEAM_API, {});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as Team;
}

/** Does it with a code of its own, and gives the team as it is then; throws as `act` does. */
export async function changeTeam(change: TeamChange, code?: string): Promise<Team> {
	const response = await post(TEAM_CHANGE_API, { ...change, code });
	if (!response.ok) throw await refusalOf(response);
	return (await response.json()) as Team;
}
