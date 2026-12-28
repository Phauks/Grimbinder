/**
 * Several people editing one Workshop item's draft at once (plan M214, Trevor, 2026-12-27: "B, but
 * no need to limit to admin"). Each device holds a WebSocket to the item's draft on the server
 * (worker/drafts/item-draft.ts), which lets in only who works on the item:
 *
 *   GET /api/drafts/<item id>/<device>   upgrade; `device` is random, made by the app as it opens
 *
 * The server sends the whole draft first, then every change in one order (order.ts), its sender's
 * own too, which tells it that the change arrived. Only one person types in a field at a time.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { parseNameColour } from '#lib/core/profile/name-colour.ts';
import { isItemId, type WorkshopKind } from '#lib/core/workshop/workshop.ts';
import type { ItemLanguages } from '#lib/core/workshop/languages/item-languages.ts';
import type { Change, Ordered } from './order.ts';
import { type Place, readPlace, readSteps } from './steps.ts';

export const DRAFTS_API = '/api/drafts';

export const draftPath = (item: string, device: string): string =>
	`${DRAFTS_API}/${item}/${device}`;

/** `/api/drafts/<item id>/<device>`, else undefined. */
export function parseDraftPath(path: string): { item: string; device: string } | undefined {
	const [, item, device] = /^\/api\/drafts\/([^/]+)\/([0-9a-f-]{36})$/.exec(path) ?? [];
	return item && isItemId(item) ? { item, device } : undefined;
}

/** The kinds the Game designer makes, which several people can edit at once. */
export const TOGETHER_KINDS = ['game', 'game-mode', 'special-rule'] as const;
export const editsTogether = (kind: WorkshopKind): boolean =>
	(TOGETHER_KINDS as readonly WorkshopKind[]).includes(kind);

/** What is edited: a version's file and its tests, as the Workshop keeps them. */
export interface DraftFile {
	file: Record<string, unknown>;
	tests?: unknown;
	/** Its words in other languages, for whoever publishes it; nobody edits them here. */
	languages?: ItemLanguages;
}

/** Someone who has the draft open now, on one device. Kept only while they do. */
export interface DraftPerson {
	/** Their connection's own id: nothing says which account it is. */
	id: string;
	name: string;
	/** Their profile icon. */
	icon?: string;
	colour?: string;
	/** The part of the editor they are in, as the Game designer calls it. */
	section?: string;
	/** The field they are in. */
	at?: Place;
	/** They type in it, so nobody else can until they leave it. */
	typing?: true;
}

/** Someone keeps a field this long after they last typed in it. */
export const TYPING_MS = 5_000;

export type DraftToServer =
	| ({ type: 'edit' } & Change)
	/** Where this person is, whenever that changes. */
	| { type: 'here'; section?: string; at?: Place; colour?: string }
	/** This device published the draft as it was at `seq`, as `version`. */
	| { type: 'published'; version: number; seq: number };

export type DraftRefusal =
	/** Someone else types in that field. */
	| 'taken'
	/** Their account is suspended, so they can only read. */
	| 'suspended'
	/** The draft would be larger than a version may be. */
	| 'full'
	/** A picture that didn't pass the check. */
	| 'picture'
	| 'bad';

export type DraftFromServer =
	| {
			type: 'draft';
			draft: DraftFile;
			seq: number;
			/** The last of this device's changes in it; left out when this draft never heard any. */
			heard?: number;
			/** The version it was started from or last published as, and the item's newest. */
			from: number;
			newest: number;
			/** This connection's id among `people`. */
			you: string;
			/** Only read, while their account is suspended. */
			reads?: true;
	  }
	/** `by` is the connection it came from. */
	| ({ type: 'edit' } & Ordered)
	| { type: 'people'; people: DraftPerson[] }
	| { type: 'refused'; n: number; reason: DraftRefusal }
	| { type: 'published'; version: number; by: string }
	/** Someone came to the call of the item's people or left it: ask who is in it (VOICE_NOW_API). */
	| { type: 'call' };

/** Why the server closed the connection for good; for any other code the app connects again. */
export const DRAFT_CLOSED = {
	/** They don't work on the item any more, or never did. */
	out: 4003,
	/** The item was taken down. */
	gone: 4004,
	/** Too many devices have it open. */
	full: 4005
} as const;

/** The longest name of a part of the editor. */
const MAX_SECTION = 60;

/** What a device sent; undefined when it isn't anything the app sends. */
export function readToServer(raw: unknown): DraftToServer | undefined {
	if (!isObject(raw)) return undefined;
	const count = (value: unknown): value is number =>
		Number.isSafeInteger(value) && Number(value) >= 0;
	switch (raw.type) {
		case 'edit': {
			const steps = readSteps(raw.steps);
			return steps && count(raw.n) ? { type: 'edit', n: raw.n, steps } : undefined;
		}
		case 'here': {
			const { section } = raw;
			const at = raw.at === undefined ? undefined : readPlace(raw.at);
			const colour = parseNameColour(raw.colour);
			return {
				type: 'here',
				...(typeof section === 'string' && section.length <= MAX_SECTION ? { section } : {}),
				...(at ? { at } : {}),
				...(colour ? { colour } : {})
			};
		}
		case 'published':
			return count(raw.version) && count(raw.seq)
				? { type: 'published', version: raw.version, seq: raw.seq }
				: undefined;
		default:
			return undefined;
	}
}
