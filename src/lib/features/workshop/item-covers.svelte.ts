/**
 * What a Workshop item looks like on a card (Discover, plan M206): its logo, else a background's
 * own scene, a laurel's wreath, a game's characters, or what a collection of them holds first.
 * Only a background's or a laurel's file is fetched for this, uncounted and once while the app is
 * open: a game's can be half a megabyte, and a sound pack's more.
 */
import { readBackgroundFile, type BackgroundScene } from '#lib/core/backgrounds/background-file.ts';
import type { Layer } from '#lib/core/backgrounds/layers.ts';
import { frameById, readLaurelFile, type Frame } from '#lib/core/frames/index.ts';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { picturePath } from '#lib/core/workshop/workshop-pictures.ts';
import { laurelFrame } from '#lib/features/laurels/laurel-frame.ts';
import { workshopGameArt } from '#lib/features/shell/home/home-games.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { SvelteMap } from 'svelte/reactivity';
import { fetchItemFile } from './workshop-api.ts';
import { workshopList } from './workshop-list.svelte.ts';
import { kindIcon } from './workshop-text.ts';

export type Cover =
	| { kind: 'logo'; src: string }
	| { kind: 'scene'; scene: BackgroundScene }
	| { kind: 'laurel'; frame: Frame }
	| { kind: 'art'; pictures?: readonly string[]; icon?: IconSlot };

/** What a file drew, by item and version; undefined while it is on its way, null when it can't be drawn. */
const read = new SvelteMap<string, Cover | null | undefined>();
const keyOf = ({ id, version }: WorkshopItem) => `${id}/${version}`;

const drawnFromFile = ({ kind }: WorkshopItem) => kind === 'background' || kind === 'laurel';

/** The item whose picture stands for this one: a collection's first that has one. */
function standIn(item: WorkshopItem): WorkshopItem {
	if (item.kind !== 'bundle' || item.logo) return item;
	const held = item.needs.flatMap((id) => workshopList.items.find((i) => i.id === id) ?? []);
	return held.find((i) => i.logo || drawnFromFile(i)) ?? item;
}

function fromFile(item: WorkshopItem, file: unknown): Cover | null {
	if (item.kind === 'background') {
		const background = readBackgroundFile(file);
		return background.ok ? { kind: 'scene', scene: background.file.scene } : null;
	}
	const laurel = readLaurelFile(file);
	const frame = laurel.ok ? frameById(laurelFrame(laurel.laurel, undefined)) : undefined;
	return frame ? { kind: 'laurel', frame } : null;
}

/** Fetches what `item`'s cover is drawn from, unless it is here or on its way. */
export async function loadCover(item: WorkshopItem): Promise<void> {
	const shown = standIn(item);
	const key = keyOf(shown);
	if (shown.logo || !drawnFromFile(shown) || read.has(key)) return;
	read.set(key, undefined);
	try {
		read.set(key, fromFile(shown, (await fetchItemFile(shown.id)).file));
	} catch {
		// Its icon stands in; the next page asks again.
		read.set(key, null);
	}
}

/** What to draw now; the bare stage while its file is on its way. */
export function coverOf(item: WorkshopItem): Cover {
	const shown = standIn(item);
	if (shown.logo) return { kind: 'logo', src: picturePath(shown.id, shown.logo) };
	if (drawnFromFile(shown)) {
		const cover = read.get(keyOf(shown));
		return cover === undefined
			? { kind: 'art' }
			: (cover ?? { kind: 'art', icon: kindIcon(item.kind) });
	}
	return item.kind === 'game'
		? { kind: 'art', ...workshopGameArt(item.id) }
		: { kind: 'art', icon: kindIcon(item.kind) };
}

/** The layered backgrounds among the covers, for the page's one `LayerThumbs` to draw. */
export const coverLayers = (): (readonly Layer[])[] =>
	[...read.values()].flatMap((cover) =>
		cover?.kind === 'scene' && cover.scene.kind === 'layers' ? [cover.scene.layers] : []
	);
