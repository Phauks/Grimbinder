/**
 * What a Workshop item looks like on a card: its own logo, else a close-up of it in use (core
 * `close-up.ts`; Trevor, 2026-12-31), else its kind's icon. The server picks the close-up out of
 * the item's file, so a card never fetches a whole sound pack; each is asked for once while the
 * app is open.
 */
import { readBackgroundFile } from '#lib/core/backgrounds/background-file.ts';
import type { Layer } from '#lib/core/backgrounds/layers.ts';
import { hasCloseUp, type CloseUp } from '#lib/core/workshop/close-up-kinds.ts';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { picturePath } from '#lib/core/workshop/workshop-pictures.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { SvelteMap } from 'svelte/reactivity';
import { fetchCloseUp } from './workshop-api.ts';
import { workshopList } from './workshop-list.svelte.ts';
import { kindIcon } from './workshop-text.ts';

export type Cover =
	| { kind: 'logo'; src: string }
	| { kind: 'close-up'; shown: CloseUp; id: string }
	/** Its kind's icon; the bare stage while its close-up is on its way. */
	| { kind: 'icon'; icon?: IconSlot };

/** What a cover needs of an item; without its version it is the newest's. */
export type CoverItem = Pick<WorkshopItem, 'id' | 'kind' | 'logo' | 'needs'> &
	Partial<Pick<WorkshopItem, 'version'>>;

/** Each close-up, by item and version; undefined while it is on its way, null for none. */
const read = new SvelteMap<string, CloseUp | null | undefined>();
const keyOf = ({ id, version }: CoverItem) => `${id}/${version ?? 'newest'}`;

/** The item whose picture stands for this one: a collection's first that has one. */
function standIn(item: CoverItem): CoverItem {
	if (item.kind !== 'bundle' || item.logo) return item;
	const held = item.needs.flatMap((id) => workshopList.items.find((i) => i.id === id) ?? []);
	return held.find((i) => i.logo || hasCloseUp(i.kind)) ?? item;
}

/** Whether its page opens on a close-up: its maker's own pictures take that place. */
export function opensOnCloseUp(item: CoverItem & Pick<WorkshopItem, 'pictures'>): boolean {
	if (item.pictures?.length) return false;
	const shown = standIn(item);
	return !!shown.logo || hasCloseUp(shown.kind);
}

/** Fetches `item`'s close-up, unless it is here or on its way. */
export async function loadCover(item: CoverItem): Promise<void> {
	const shown = standIn(item);
	const key = keyOf(shown);
	if (shown.logo || !hasCloseUp(shown.kind) || read.has(key)) return;
	read.set(key, undefined);
	try {
		read.set(key, await fetchCloseUp(shown.id, shown.version));
	} catch {
		// Its icon stands in until the app is opened again.
		read.set(key, null);
	}
}

/** What to draw now; `icon` where there is nothing else. */
export function coverOf(item: CoverItem, icon = kindIcon(item.kind)): Cover {
	const shown = standIn(item);
	if (shown.logo) return { kind: 'logo', src: picturePath(shown.id, shown.logo) };
	if (!hasCloseUp(shown.kind)) return { kind: 'icon', icon };
	const found = read.get(keyOf(shown));
	if (found === undefined) return { kind: 'icon' };
	return found ? { kind: 'close-up', shown: found, id: shown.id } : { kind: 'icon', icon };
}

/** The layered backgrounds among the covers, for the page's one `LayerThumbs` to draw. */
export const coverLayers = (): (readonly Layer[])[] =>
	[...read.values()].flatMap((shown) => {
		if (shown?.show !== 'background') return [];
		const background = readBackgroundFile(shown.file);
		return background.ok ? [background.file.scene.layers] : [];
	});
