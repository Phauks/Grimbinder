/**
 * Following a Workshop creator (M172, Trevor, 2026-12-23): what they publish for everyone shows
 * in Updates for a while. Only the account that follows sees that it does.
 */
import { DAY } from './workshop-charts.ts';
import { WORKSHOP_API, type WorkshopItem } from './workshop.ts';

/** `GET` answers `FollowedItems`; a creator's own path below it reads and changes one follow. */
export const WORKSHOP_FOLLOWS_API = `${WORKSHOP_API}/follows`;
/** How long an item counts as new. */
export const FOLLOWED_NEW_MS = 30 * DAY;
/** The most creators an account follows, and the most new items it is shown. */
export const MAX_FOLLOWS = 200;
export const MAX_FOLLOWED_ITEMS = 100;

/** New items by the creators the account follows, newest first. */
export interface FollowedItems {
	items: WorkshopItem[];
}

export interface Following {
	following: boolean;
}

export function followPath(username: string): string {
	return `${WORKSHOP_FOLLOWS_API}/${encodeURIComponent(username)}`;
}

/** The username a path names; undefined for any other path. */
export function parseFollowPath(path: string): string | undefined {
	const name = path.startsWith(`${WORKSHOP_FOLLOWS_API}/`)
		? path.slice(WORKSHOP_FOLLOWS_API.length + 1)
		: '';
	if (!name || name.includes('/')) return undefined;
	try {
		return decodeURIComponent(name);
	} catch {
		return undefined;
	}
}
