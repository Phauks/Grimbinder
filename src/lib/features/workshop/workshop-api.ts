/**
 * The app's side of the Workshop (src/lib/core/workshop/workshop.ts): reading items, which
 * needs no account, and favourites, reviews, issues, taking an item down and hiding it, which do.
 */
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import {
	itemPath,
	WORKSHOP_LIST_API,
	type WorkshopDownload,
	type WorkshopItem,
	type WorkshopList,
	type WorkshopPage,
	workshopChecksum
} from '#lib/core/workshop/workshop.ts';
import {
	issuePath,
	type WorkshopIssueRequest,
	type WorkshopIssueThread
} from '#lib/core/workshop/workshop-issues.ts';
import type {
	WorkshopReviewRequest,
	WorkshopReviews
} from '#lib/core/workshop/workshop-reviews.ts';
import {
	type InvitationAnswer,
	type PeopleChange,
	type PeopleResult,
	WORKSHOP_ANSWER_API,
	WORKSHOP_TEAM_API,
	type WorkshopPerson
} from '#lib/core/workshop/workshop-people.ts';
import type { ConnectorList } from '#lib/core/connectors/connector-file.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** Every item listed in Search, most downloaded first. */
export async function fetchItems(): Promise<WorkshopItem[]> {
	return (await call<WorkshopList>(WORKSHOP_LIST_API)).items;
}

/** An item's page; undefined when it was taken down. */
export async function fetchItemPage(id: string): Promise<WorkshopPage | undefined> {
	try {
		return await call<WorkshopPage>(itemPath(id));
	} catch (e) {
		if (e instanceof AccountApiError && e.status === 404) return undefined;
		throw e;
	}
}

/**
 * `download` once its file and tests match the checksum taken when it was published (Trevor,
 * 2026-12-18: "all downloads should have a checksum"); nothing that fails reaches the app.
 */
async function checked(download: WorkshopDownload): Promise<WorkshopDownload> {
	if ((await workshopChecksum(download.file, download.tests)) !== download.checksum) {
		throw new Error(t('workshop.checksumFailed'));
	}
	return download;
}

/** The newest version's file, or a kept older one's, not counted: a script's details in Search. */
export async function fetchItemFile(id: string, version?: number): Promise<WorkshopDownload> {
	return checked(await call<WorkshopDownload>(itemPath(id, 'file', version)));
}

/**
 * The newest version's file, or a kept older one's (`WorkshopVersion.kept`), for version
 * locking and a room's own version; counted as one download.
 */
export async function downloadItem(id: string, version?: number): Promise<WorkshopDownload> {
	return checked(await call<WorkshopDownload>(itemPath(id, 'download', version), 'POST'));
}

/** Adds the item to the account's favourites, or takes it off; its new count. */
export function setFavourite(
	id: string,
	on: boolean
): Promise<{ favourite: boolean; favourites: number }> {
	return call(itemPath(id, 'favourite'), 'POST', { on });
}

/** Posts the account's review of an item, or changes the one it has; the item's reviews after it. */
export function postReview(id: string, review: WorkshopReviewRequest): Promise<WorkshopReviews> {
	return call(itemPath(id, 'review'), 'POST', { ...review });
}

/** Deletes a review: its writer's own, or any for an admin. */
export function removeReview(id: string, review: string): Promise<WorkshopReviews> {
	return call(itemPath(id, 'remove-review'), 'POST', { review });
}

/** One issue opened, with its replies. */
export function fetchIssue(id: string, n: number): Promise<WorkshopIssueThread> {
	return call(issuePath(id, n));
}

export function openIssue(id: string, issue: WorkshopIssueRequest): Promise<WorkshopIssueThread> {
	return call(issuePath(id), 'POST', { ...issue });
}

export function replyToIssue(id: string, n: number, text: string): Promise<WorkshopIssueThread> {
	return call(issuePath(id, n, 'reply'), 'POST', { text });
}

/** Closes an issue or opens it again: who works on the item, whoever opened it, or an admin. */
export function setIssueOpen(id: string, n: number, open: boolean): Promise<WorkshopIssueThread> {
	return call(issuePath(id, n, 'state'), 'POST', { open });
}

/** Deletes an issue, or one of its replies: its writer's own, or any for an admin. */
export async function removeFromIssue(id: string, n: number, reply?: string): Promise<void> {
	await call(issuePath(id, n, 'remove'), 'POST', reply === undefined ? {} : { reply });
}

/** Who is there after a change; throws why it was refused. */
function peopleAfter(result: PeopleResult): WorkshopPerson[] {
	if (!result.ok) throw new Error(t(`workshop.people.refused.${result.reason}`));
	return result.people;
}

/** Invites or removes a collaborator, or hands the item over to one; its collaborators after it. */
export async function changePeople(id: string, change: PeopleChange): Promise<WorkshopPerson[]> {
	return peopleAfter(await call<PeopleResult>(itemPath(id, 'people'), 'POST', { ...change }));
}

/** The people on the signed-in account's team, invited ones too. */
export function fetchTeam(): Promise<WorkshopPerson[]> {
	return call(WORKSHOP_TEAM_API);
}

/** Invites someone to the account's team or takes them off it; who is on it after. */
export async function changeTeam(change: PeopleChange): Promise<WorkshopPerson[]> {
	return peopleAfter(await call<PeopleResult>(WORKSHOP_TEAM_API, 'POST', { ...change }));
}

/** Accepts or declines an invitation; declining one accepted before is leaving. */
export async function answerInvitation(answer: InvitationAnswer): Promise<void> {
	await call(WORKSHOP_ANSWER_API, 'POST', { ...answer });
}

/** Takes an item down for good: whoever manages it, or an admin. */
export async function takeDown(id: string): Promise<void> {
	await call(itemPath(id, 'remove'), 'POST', {});
}

/** An admin hides an item after a report, or shows it again. */
export async function setHidden(id: string, hidden: boolean): Promise<void> {
	await call(itemPath(id, 'hide'), 'POST', { hidden });
}

/**
 * The scripts a connector's list holds, read by our server from the link the published version
 * holds (`worker/workshop-connector.ts`); each is checked like any script before it is listed.
 */
export function fetchConnectorScripts(id: string, version?: number): Promise<ConnectorList> {
	return call<ConnectorList>(itemPath(id, 'connector', version));
}
