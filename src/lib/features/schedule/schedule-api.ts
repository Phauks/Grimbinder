/**
 * Calls to `/api/scheduled` (worker/schedule-routes.ts, plan M117). A game's page and the
 * public list are open to anyone; everything else needs an account, so goes through the
 * account API's `call`.
 */
import {
	SCHEDULE_API,
	SCHEDULE_GROUP_API,
	SCHEDULE_PUBLIC_API,
	scheduleActionPath,
	schedulePath,
	type ScheduleChange,
	type ScheduleDraft,
	type ScheduleList,
	type ScheduleSummary,
	type ScheduleView
} from '#lib/core/schedule/schedule.ts';
import { call } from '#lib/features/account/account-api.ts';
import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';

/** One game's page; undefined once it is no longer scheduled. */
export async function loadScheduled(id: string): Promise<ScheduleView | undefined> {
	const response = await fetchWithTimeout(schedulePath(id), { credentials: 'same-origin' });
	if (response.status === 404) return undefined;
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as ScheduleView;
}

/** The games anyone may see, soonest first. */
export async function publicScheduled(): Promise<ScheduleSummary[]> {
	const response = await fetchWithTimeout(SCHEDULE_PUBLIC_API, { credentials: 'same-origin' });
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return ((await response.json()) as ScheduleList).games;
}

/** The games the account posted, hosts or goes to. */
export const myScheduled = async () => (await call<ScheduleList>(SCHEDULE_API)).games;

/** A group's games, for its members (the code in the body, never the URL). */
export const groupScheduled = async (code: string) =>
	(await call<ScheduleList>(SCHEDULE_GROUP_API, 'POST', { code })).games;

/** A change that a public game turned down for age goes again once the person says they are 18. */
async function askingAge(change: () => Promise<ScheduleChange>): Promise<ScheduleChange> {
	const answer = await change();
	if (answer.ok || answer.reason !== 'age' || !(await ensureAdult('public-games'))) return answer;
	return change();
}

export const scheduleGame = (draft: ScheduleDraft) =>
	askingAge(() => call<ScheduleChange>(SCHEDULE_API, 'POST', { draft }));

export const scheduleApi = {
	edit: (id: string, draft: ScheduleDraft) =>
		askingAge(() => call<ScheduleChange>(scheduleActionPath(id, 'edit'), 'POST', { draft })),
	cancel: (id: string) => call<ScheduleChange>(scheduleActionPath(id, 'cancel'), 'POST'),
	going: (id: string, going: boolean) =>
		askingAge(() => call<ScheduleChange>(scheduleActionPath(id, 'going'), 'POST', { going })),
	host: (id: string, host: boolean) =>
		askingAge(() => call<ScheduleChange>(scheduleActionPath(id, 'host'), 'POST', { host })),
	open: (id: string, room: string) =>
		call<ScheduleChange>(scheduleActionPath(id, 'open'), 'POST', { room }),
	here: (id: string) => call<ScheduleChange>(scheduleActionPath(id, 'here'), 'POST')
};
