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
	type ScheduleAnswer,
	type ScheduleChange,
	type ScheduleDraft,
	type ScheduleList,
	type ScheduleReminder,
	type ScheduleSummary,
	type ScheduleView
} from '#lib/core/schedule/schedule.ts';
import { call } from '#lib/features/account/account-api.ts';
import { invitePush, schedulePush } from '#lib/features/friends/invite-push.svelte.ts';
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
	/** The poster's cover picture as a `data:` address, or null to take it out (an admin may). */
	cover: (id: string, picture: string | null) =>
		call<ScheduleChange>(scheduleActionPath(id, 'cover'), 'POST', { picture }),
	/** With every seat taken, `wait` joins the waiting list (plan M171) instead of being refused. */
	going: (id: string, going: boolean, wait = false) =>
		askingAge(() => call<ScheduleChange>(scheduleActionPath(id, 'going'), 'POST', { going, wait })),
	/** Maybe or Can't go (plan M240), giving up a seat if they had one. */
	answer: (id: string, answer: ScheduleAnswer) =>
		askingAge(() => call<ScheduleChange>(scheduleActionPath(id, 'answer'), 'POST', { answer })),
	/** The poster makes `person` a co-host or stops that; a co-host may stop their own. */
	cohost: (id: string, person: string, on: boolean) =>
		call<ScheduleChange>(scheduleActionPath(id, 'cohost'), 'POST', { id: person, on }),
	remind: (id: string, minutes: ScheduleReminder) =>
		call<ScheduleChange>(scheduleActionPath(id, 'remind'), 'POST', { minutes }),
	host: (id: string, host: boolean) =>
		askingAge(() => call<ScheduleChange>(scheduleActionPath(id, 'host'), 'POST', { host })),
	/** The poster shows someone going the place, or stops. */
	place: (id: string, account: string, on: boolean) =>
		call<ScheduleChange>(scheduleActionPath(id, 'place'), 'POST', { account, on }),
	open: (id: string, room: string) =>
		call<ScheduleChange>(scheduleActionPath(id, 'open'), 'POST', { room }),
	here: (id: string) => call<ScheduleChange>(scheduleActionPath(id, 'here'), 'POST')
};

/**
 * Someone now going, or waiting, hears of the game (a seat, a cancelling) on this device too when
 * it already gets game invites, which they allowed before; nobody is asked anything here.
 */
export async function hearOfGames(): Promise<void> {
	await invitePush.refresh();
	if (invitePush.on && !schedulePush.on) await schedulePush.turnOn();
}

/**
 * Sets the account's reminder for a game, turning this device's notifications on for it: call it
 * from a tap, as the browser asks. False when the browser refused, with nothing changed.
 */
export async function setReminder(
	id: string,
	minutes: ScheduleReminder
): Promise<ScheduleChange | false> {
	if (minutes && !schedulePush.on && !(await schedulePush.turnOn())) return false;
	const answer = await scheduleApi.remind(id, minutes);
	if (!minutes && answer.ok) await letGoOfGames();
	return answer;
}

/** Lets this device go once nothing here wants its games' news: no game invites, no reminder. */
export async function letGoOfGames(): Promise<void> {
	if (!schedulePush.on || invitePush.on) return;
	if (!(await myScheduled()).some((game) => game.remind)) await schedulePush.turnOff();
}
