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
	/** `ListedLanguages` as JSON; null when its author never said. */
	languages: string | null;
	/** `ItemPictures` as JSON; null when no publish said anything of pictures. */
	pictures: string | null;
	/** `PartCredits` as JSON, one for each part; null when no publish said anything of credits. */
	credits: string | null;
	/** The names taken off its credits, folded, as JSON. */
	taken_off: string;
	/** 1 when an admin hid it after a report. */
	hidden: number;
	/** When an admin picked it for the top of Discover; 0 while it isn't picked. */
	picked: number;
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
		...(row.languages === null ? {} : { languages: JSON.parse(row.languages) }),
		author: row.author_name,
		version: row.version,
		published: row.published,
		updated: row.updated,
		downloads: row.downloads,
		favourites: row.favourites,
		access: accessOf(row),
		needs: JSON.parse(row.needs),
		...(row.picked === 0 ? {} : { picked: row.picked }),
		...(row.pictures === null ? {} : JSON.parse(row.pictures)),
		...(row.credits === null ? {} : { credits: JSON.parse(row.credits) }),
		...JSON.parse(row.facets)
	};
}

/** The item as Search's list has it: its pictures, credits and other languages' text are left to its page. */
export function toListed(row: ItemRow): WorkshopItem {
	const item = toItem(row);
	delete item.pictures;
	delete item.credits;
	if (!item.languages) return item;
	const { original, others } = item.languages;
	const names = Object.entries(others).map(([language, { name }]) => [
		language,
		name === undefined ? {} : { name }
	]);
	return { ...item, languages: { original, others: Object.fromEntries(names) } };
}

/**
 * A new item id: ten lower-case letters and digits, from 32 of them (no l, o, 0 or 1, which
 * read alike): the low five bits of each random byte pick one evenly.
 */
export function newId(): string {
	const letters = 'abcdefghijkmnpqrstuvwxyz23456789';
	return [...crypto.getRandomValues(new Uint8Array(10))].map((byte) => letters[byte & 31]).join('');
}
