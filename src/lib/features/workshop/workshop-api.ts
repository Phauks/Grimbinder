/**
 * The app's side of the Workshop (src/lib/core/workshop/workshop.ts): reading items, which
 * needs no account, and favourites, reviews, issues, sharing and taking an item down, which do.
 */
import type { SiteScriptRef } from '#lib/core/connectors/connector-open.ts';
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
	WORKSHOP_GAME_NAMES_API,
	type WorkshopGameNames,
	type WorkshopGameNamesList
} from '#lib/core/workshop/workshop-game-names.ts';
import type { CloseUp, WorkshopCloseUp } from '#lib/core/workshop/close-up-kinds.ts';
import { WORKSHOP_OUTSIDE_API, type WorkshopOutside } from '#lib/core/workshop/workshop-outside.ts';
import { type BlockedWork, WORKSHOP_BLOCKED_API } from '#lib/core/workshop/workshop-blocked.ts';
import type { AiPart } from '#lib/core/workshop/workshop-ai.ts';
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
import {
	BETA_CODE_HEADER,
	type BetaCode,
	type ShareChange,
	type ShareResult,
	type WorkshopAccess
} from '#lib/core/workshop/workshop-share.ts';
import {
	type FollowedItems,
	type Following,
	followPath,
	WORKSHOP_FOLLOWS_API
} from '#lib/core/workshop/workshop-follows.ts';
import type { ConnectorList } from '#lib/core/connectors/connector-file.ts';
import {
	connectorScriptParams,
	type ConnectorScriptAnswer
} from '#lib/core/connectors/script-ask.ts';
import { scriptQueryParams, type ScriptQuery } from '#lib/core/connectors/script-query.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { CreditAnswer } from '#lib/core/workshop/credited-accounts.ts';
import { readItemCredits, withCredits } from '#lib/core/workshop/item-credits.ts';
import { WORKSHOP_NUMBERS_API, type WorkshopNumbers } from '#lib/core/workshop/workshop-numbers.ts';
import { betaCodes, downloads } from './workshop-downloads.svelte.ts';
import { forgetItem, rememberItems } from './known-items.ts';

/** A call about item `id`, with the beta code entered for it here, which may be what opens it. */
function callItem<T>(id: string, path: string, method?: string, body?: unknown): Promise<T> {
	const code = betaCodes.get(id);
	return call<T>(path, method, body, code ? { [BETA_CODE_HEADER]: code } : {});
}

/** Every item listed in Search, most downloaded first. */
export async function fetchItems(): Promise<WorkshopItem[]> {
	return rememberItems((await call<WorkshopList>(WORKSHOP_LIST_API)).items);
}

/** Every listed game's character names, for a scanned sheet none of the device's games fits. */
export async function fetchGameNames(): Promise<WorkshopGameNames[]> {
	return (await call<WorkshopGameNamesList>(WORKSHOP_GAME_NAMES_API)).games;
}

/** What converters and connectors say of other makers' games and script sites. */
export const fetchOutside = (): Promise<WorkshopOutside> => call(WORKSHOP_OUTSIDE_API);

/** An item's page; undefined when it was taken down. */
export async function fetchItemPage(id: string): Promise<WorkshopPage | undefined> {
	try {
		const page = await callItem<WorkshopPage>(id, itemPath(id));
		rememberItems([...page.needs, page.item]);
		return page;
	} catch (e) {
		if (!(e instanceof AccountApiError && e.status === 404)) throw e;
		forgetItem(id);
		return undefined;
	}
}

/**
 * `download` once its file, tests and languages match the checksum taken when it was published (Trevor,
 * 2026-12-18: "all downloads should have a checksum"); nothing that fails reaches the app. Its
 * credits then go on the characters and sounds they are for.
 */
async function checked(download: WorkshopDownload): Promise<WorkshopDownload> {
	const { file, tests, languages } = download;
	if ((await workshopChecksum(file, tests, languages)) !== download.checksum) {
		throw new Error(t('workshop.checksumFailed'));
	}
	const credits = readItemCredits(download.credits);
	return credits ? { ...download, file: withCredits(file, credits) } : download;
}

/** The newest version's file, or a kept older one's, not counted: a script's details in Search. */
export async function fetchItemFile(id: string, version?: number): Promise<WorkshopDownload> {
	return checked(await callItem<WorkshopDownload>(id, itemPath(id, 'file', version)));
}

/** What an item's picture shows of it in use; null when there is nothing to see. */
export async function fetchCloseUp(id: string, version?: number): Promise<CloseUp | null> {
	return (await callItem<WorkshopCloseUp>(id, itemPath(id, 'close-up', version))).closeUp;
}

/**
 * The newest version's file, or a kept older one's (`WorkshopVersion.kept`), for version
 * locking and a room's own version; counted as one download, and as an update when this device
 * already had the item.
 */
export async function downloadItem(id: string, version?: number): Promise<WorkshopDownload> {
	const held = downloads.get(id) !== undefined;
	const path = itemPath(id, 'download', version);
	return checked(await callItem<WorkshopDownload>(id, path, 'POST', { held }));
}

/** A creator's numbers: of one item they work on, else of all of them. */
export function fetchNumbers(id?: string): Promise<WorkshopNumbers> {
	return id === undefined
		? call<WorkshopNumbers>(WORKSHOP_NUMBERS_API)
		: callItem<WorkshopNumbers>(id, itemPath(id, 'numbers'));
}

/** Adds the item to the account's favourites, or takes it off; its new count. */
export function setFavourite(
	id: string,
	on: boolean
): Promise<{ favourite: boolean; favourites: number }> {
	return callItem(id, itemPath(id, 'favourite'), 'POST', { on });
}

/** New items by the creators the account follows, newest first. */
export async function fetchFollowed(): Promise<WorkshopItem[]> {
	return rememberItems((await call<FollowedItems>(WORKSHOP_FOLLOWS_API)).items);
}

/** What the people the account blocks published and reviewed. */
export function fetchBlocked(): Promise<BlockedWork> {
	return call<BlockedWork>(WORKSHOP_BLOCKED_API);
}

/** Whether the account follows this creator. */
export async function fetchFollowing(username: string): Promise<boolean> {
	return (await call<Following>(followPath(username))).following;
}

/** Follows a creator, or stops; whether the account does now. */
export async function setFollowing(username: string, on: boolean): Promise<boolean> {
	return (await call<Following>(followPath(username), 'POST', { on })).following;
}

/** Posts the account's review of an item, or changes the one it has; the item's reviews after it. */
export function postReview(id: string, review: WorkshopReviewRequest): Promise<WorkshopReviews> {
	return callItem(id, itemPath(id, 'review'), 'POST', { ...review });
}

/** Deletes a review: its writer's own, or any for an admin. */
export function removeReview(id: string, review: string): Promise<WorkshopReviews> {
	return callItem(id, itemPath(id, 'remove-review'), 'POST', { review });
}

/** One issue opened, with its replies. */
export function fetchIssue(id: string, n: number): Promise<WorkshopIssueThread> {
	return callItem(id, issuePath(id, n));
}

export function openIssue(id: string, issue: WorkshopIssueRequest): Promise<WorkshopIssueThread> {
	return callItem(id, issuePath(id), 'POST', { ...issue });
}

export function replyToIssue(id: string, n: number, text: string): Promise<WorkshopIssueThread> {
	return callItem(id, issuePath(id, n, 'reply'), 'POST', { text });
}

/** Closes an issue or opens it again: who works on the item, whoever opened it, or an admin. */
export function setIssueOpen(id: string, n: number, open: boolean): Promise<WorkshopIssueThread> {
	return callItem(id, issuePath(id, n, 'state'), 'POST', { open });
}

/** Deletes an issue, or one of its replies: its writer's own, or any for an admin. */
export async function removeFromIssue(id: string, n: number, reply?: string): Promise<void> {
	await callItem(id, issuePath(id, n, 'remove'), 'POST', reply === undefined ? {} : { reply });
}

/** Who is there after a change; throws why it was refused. */
function peopleAfter(result: PeopleResult): WorkshopPerson[] {
	if (!result.ok) throw new Error(t(`workshop.people.refused.${result.reason}`));
	return result.people;
}

/** Invites or removes a collaborator, or hands the item over to one; its collaborators after it. */
export async function changePeople(id: string, change: PeopleChange): Promise<WorkshopPerson[]> {
	return peopleAfter(
		await callItem<PeopleResult>(id, itemPath(id, 'people'), 'POST', { ...change })
	);
}

/** Changes who an item shows to, or its beta code; its sharing after it. */
export async function shareItem(
	id: string,
	change: ShareChange
): Promise<{ access: WorkshopAccess; betaCode: BetaCode }> {
	const result = await callItem<ShareResult>(id, itemPath(id, 'share'), 'POST', { ...change });
	if (!result.ok) throw new Error(t('workshop.share.needsPrivate'));
	return result;
}

/** Says whether AI was used to make an item: who works on it, or an admin correcting it. */
export async function stateAi(id: string, parts: readonly AiPart[]): Promise<void> {
	await callItem(id, itemPath(id, 'ai'), 'POST', { parts });
}

/** Releases a beta version to everyone who can see the item. */
export async function releaseVersion(id: string, version: number): Promise<void> {
	await callItem(id, itemPath(id, 'release'), 'POST', { version });
}

/** Enters an item's beta code, kept on this device once it works; false when it doesn't. */
export async function enterBetaCode(id: string, code: string): Promise<boolean> {
	try {
		await call(itemPath(id, 'code'), 'POST', { code });
	} catch (e) {
		if (e instanceof AccountApiError && e.status === 404) return false;
		throw e;
	}
	betaCodes.set(id, code);
	return true;
}

/** The people on the signed-in account's team, invited ones too. */
export function fetchTeam(): Promise<WorkshopPerson[]> {
	return call(WORKSHOP_TEAM_API);
}

/** Invites someone to the account's team or takes them off it; who is on it after. */
export async function changeTeam(change: PeopleChange): Promise<WorkshopPerson[]> {
	return peopleAfter(await call<PeopleResult>(WORKSHOP_TEAM_API, 'POST', { ...change }));
}

/** Accepts or declines an invitation or a credit; declining one accepted before is leaving. */
export async function answerInvitation(answer: InvitationAnswer | CreditAnswer): Promise<void> {
	await call(WORKSHOP_ANSWER_API, 'POST', { ...answer });
}

/** Takes an item down for good: whoever manages it, or an admin. */
export async function takeDown(id: string): Promise<void> {
	await callItem(id, itemPath(id, 'remove'), 'POST', {});
}

/** An admin hides an item after a report, or shows it again. */
export async function setHidden(id: string, hidden: boolean): Promise<void> {
	await callItem(id, itemPath(id, 'hide'), 'POST', { hidden });
}

/** An admin takes everyone called `name` off an item's credits, for good. */
export async function takeOffCredits(id: string, name: string): Promise<void> {
	await callItem(id, itemPath(id, 'uncredit'), 'POST', { name });
}

/** An admin puts an item at the top of Discover, or takes it off. */
export async function setPicked(id: string, picked: boolean): Promise<void> {
	await callItem(id, itemPath(id, 'pick'), 'POST', { picked });
}

/**
 * The scripts a connector's list holds, read by our server from the link the published version
 * holds (`worker/workshop-connector.ts`); each is checked like any script before it is listed.
 */
export function fetchConnectorScripts(id: string, version?: number): Promise<ConnectorList> {
	return callItem<ConnectorList>(id, itemPath(id, 'connector', version));
}

/** The script a published collection links to in Google Drive, by its place in the list. */
export function fetchDriveScript(id: string, version: number, place: number): Promise<unknown[]> {
	return callItem<unknown[]>(id, `${itemPath(id, 'linked', version)}?script=${place}`);
}

/** One page of what a connector's site finds, for a connector that searches. */
export function searchConnector(
	id: string,
	version: number,
	query: ScriptQuery,
	page: number
): Promise<ConnectorList> {
	const asked = scriptQueryParams(query, page);
	return callItem<ConnectorList>(id, `${itemPath(id, 'connector', version)}?${asked}`);
}

/**
 * One script on a connector's site: by its id, or by its number, which gives its versions and one
 * of them (or `latest`) when asked for.
 */
export function fetchSiteScript(
	id: string,
	version: number | undefined,
	ref: SiteScriptRef
): Promise<ConnectorScriptAnswer> {
	const asked = connectorScriptParams(ref);
	return callItem<ConnectorScriptAnswer>(id, `${itemPath(id, 'connector', version)}?${asked}`);
}
