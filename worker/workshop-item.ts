/** One item's row in the Workshop (worker/workshop.ts), and the item the app sees. */
import type { WorkshopItem } from '../src/lib/core/workshop/workshop.ts';
import type { WorkshopAccess } from '../src/lib/core/workshop/workshop-share.ts';

export interface ItemRow extends Record<string, SqlStorageValue> {
	id: string;
	kind: string;
	name: string;
	about: string;
	game: string | null;
	players: string | null;
	tags: string;
	author: string;
	author_name: string;
	version: number;
	published: number;
	updated: number;
	downloads: number;
	favourites: number;
	listed: number;
	/** 1 when only the people added to it may open it; `listed` is 0 then. */
	people_only: number;
	beta_code: string | null;
	code_uses: number;
	needs: string;
	/** `WorkshopFacets` as JSON, from the newest file. */
	facets: string;
	/** `AiStatement` as JSON; null when it was published before Publish asked. */
	ai: string | null;
	/** 1 when an admin hid it after a report. */
	hidden: number;
	/** What it costs in cents, null when free, and the provider it is or was last sold through. */
	price: number | null;
	price_by: string | null;
	/** 1 once it was taken down after somebody bought it: it is there for its buyers alone. */
	withdrawn: number;
}

/** Who an item shows to, as its row keeps it. */
export function accessOf(row: ItemRow): WorkshopAccess {
	return row.people_only === 1 ? 'people' : row.listed === 1 ? 'everyone' : 'link';
}

/** What `accessOf` reads back: the row's `listed` and `people_only`. */
export const accessColumns = (access: WorkshopAccess): [number, number] => [
	access === 'everyone' ? 1 : 0,
	access === 'people' ? 1 : 0
];

export function toItem(row: ItemRow): WorkshopItem {
	return {
		id: row.id,
		kind: row.kind as WorkshopItem['kind'],
		name: row.name,
		about: row.about,
		...(row.game === null ? {} : { game: row.game }),
		...(row.players === null ? {} : { players: JSON.parse(row.players) }),
		tags: JSON.parse(row.tags),
		...(row.ai === null ? {} : { ai: JSON.parse(row.ai) }),
		author: row.author_name,
		version: row.version,
		published: row.published,
		updated: row.updated,
		downloads: row.downloads,
		favourites: row.favourites,
		access: accessOf(row),
		needs: JSON.parse(row.needs),
		...(row.price === null ? {} : { price: row.price }),
		...JSON.parse(row.facets)
	};
}

/**
 * A new item id: ten lower-case letters and digits, from 32 of them (no l, o, 0 or 1, which
 * read alike): the low five bits of each random byte pick one evenly.
 */
export function newId(): string {
	const letters = 'abcdefghijkmnpqrstuvwxyz23456789';
	return [...crypto.getRandomValues(new Uint8Array(10))].map((byte) => letters[byte & 31]).join('');
}
