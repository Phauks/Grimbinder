/**
 * The app's side of the Workshop (src/lib/core/workshop/workshop.ts): reading items, which
 * needs no account, and favourites and taking an item down, which do.
 */
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import {
	itemPath,
	WORKSHOP_LIST_API,
	type WorkshopDownload,
	type WorkshopItem,
	type WorkshopList,
	type WorkshopPage
} from '#lib/core/workshop/workshop.ts';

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

/** The newest version's file, not counted: a script's details in Search. */
export function fetchItemFile(id: string): Promise<WorkshopDownload> {
	return call<WorkshopDownload>(itemPath(id, 'file'));
}

/** The newest version's file; counted as one download. */
export function downloadItem(id: string): Promise<WorkshopDownload> {
	return call<WorkshopDownload>(itemPath(id, 'download'), 'POST');
}

/** Adds the item to the account's favourites, or takes it off; its new count. */
export function setFavourite(
	id: string,
	on: boolean
): Promise<{ favourite: boolean; favourites: number }> {
	return call(itemPath(id, 'favourite'), 'POST', { on });
}
