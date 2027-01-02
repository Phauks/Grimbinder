/**
 * What a game looks like in New game (plan M272): on the list and its cards, its Workshop item's
 * cover; on its own page, the first picture its maker put on its Workshop page, else the cover.
 * A game that isn't on the Workshop has its kind's icon.
 */
import { SvelteMap } from 'svelte/reactivity';
import { picturePath } from '#lib/core/workshop/workshop-pictures.ts';
import { itemOfGame } from '#lib/features/workshop/game-item.ts';
import type { CoverItem } from '#lib/features/workshop/item-covers.svelte.ts';
import { fetchItemPage } from '#lib/features/workshop/workshop-api.ts';
import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
import { ownGameIdOf } from './game-choice.ts';

/** A game's Workshop item, by New game's value for it; none for one not there. */
const itemId = (game: string): string | undefined => {
	const id = ownGameIdOf(game);
	return id === undefined ? undefined : itemOfGame(id);
};

/** Its Workshop item as the Workshop lists it, once that is here. */
export function listedItem(game: string) {
	const id = itemId(game);
	return id === undefined ? undefined : workshopList.items.find((item) => item.id === id);
}

/**
 * The item to draw the cover of: `coming` while the Workshop's list, which says whether it has a
 * logo, is on its way. One the list leaves out, or with no connection, is drawn by its id alone.
 */
export function coverItem(game: string): CoverItem | 'coming' | undefined {
	const id = itemId(game);
	if (id === undefined) return undefined;
	const listed = listedItem(game);
	if (listed) return listed;
	if (workshopList.status === 'idle' || workshopList.status === 'loading') return 'coming';
	return { id, kind: 'game', needs: [] };
}

/** Each item's first picture; undefined while it is on its way, null for none. */
const first = new SvelteMap<string, string | null | undefined>();

/** Asks for the game's own picture, unless it is here or on its way. */
export async function loadPicture(game: string): Promise<void> {
	const id = itemId(game);
	if (id === undefined || first.has(id)) return;
	first.set(id, undefined);
	try {
		const hash = (await fetchItemPage(id))?.item.pictures?.[0];
		first.set(id, hash ? picturePath(id, hash) : null);
	} catch {
		// No connection: its cover stands in until the app is opened again.
		first.set(id, null);
	}
}

/** The game's own picture: undefined while it is on its way, null for none. */
export function pictureOf(game: string): string | null | undefined {
	const id = itemId(game);
	return id === undefined ? null : first.get(id);
}
