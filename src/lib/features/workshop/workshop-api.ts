/**
 * The app's side of the Workshop (src/lib/core/workshop/workshop.ts): reading items, which
 * needs no account, and favourites, taking an item down and hiding it, which do.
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

/** Takes an item down for good: its author, or an admin. */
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
