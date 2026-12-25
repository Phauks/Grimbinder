/**
 * Collections of Workshop items on this device (Trevor, 2026-12-18): the user's own, private
 * until they publish one, and the ones they subscribed to, kept by their Workshop item and
 * replaced by each update. One in another format reads as none.
 */
import {
	MAX_BUNDLE_ITEMS,
	MAX_ITEM_NOTE,
	readBundleFile,
	type BundleFile,
	type BundleItem
} from '#lib/core/workshop/bundle-file.ts';
import { plainText } from '#lib/core/workshop/plain-text.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export interface Bundle extends BundleFile {
	/** The Workshop item it is subscribed to; the user's own has none. */
	item?: string;
	/**
	 * The notes only the user reads (Trevor, 2026-12-25: "Allow public or private notes"), by what
	 * each is on: an item's id or a script's link. They are kept beside the file and never in it,
	 * so nothing that publishes or downloads the file can carry one.
	 */
	privateNotes?: Record<string, string>;
}

/** A note on an item, and whether only the user reads it. */
export interface ItemNote {
	text: string;
	onlyYou: boolean;
}

/** The private notes that read and are on something the collection still holds. */
function heldNotes(
	{ items, scripts = [] }: BundleFile,
	raw: unknown
): Pick<Bundle, 'privateNotes'> {
	const notes = (raw ?? {}) as Record<string, unknown>;
	const held = [...items.map((item) => item.id), ...scripts.map((script) => script.link)];
	const kept = held.flatMap((key) => {
		const note = Object.hasOwn(notes, key) && plainText(notes[key], MAX_ITEM_NOTE);
		return note ? [[key, note] as const] : [];
	});
	return kept.length ? { privateNotes: Object.fromEntries(kept) } : {};
}

export const BUNDLES_KEY = 'grim-games:bundles:v1';

/** One as this device or the account keeps it, or undefined when it doesn't read. */
export function parseBundle(raw: unknown): Bundle | undefined {
	const got = readBundleFile(raw);
	if (!got.ok) return undefined;
	const { item, privateNotes } = raw as { item?: unknown; privateNotes?: unknown };
	return {
		...got.file,
		...(typeof item === 'string' ? { item } : {}),
		...heldNotes(got.file, privateNotes)
	};
}

function read(): Bundle[] {
	const stored = readStored(BUNDLES_KEY);
	return Array.isArray(stored) ? stored.flatMap((raw: unknown) => parseBundle(raw) ?? []) : [];
}

const byName = (a: Bundle, b: Bundle) => a.name.localeCompare(b.name);

class Bundles {
	list = $state.raw<Bundle[]>(read().sort(byName));

	/** The ones made here, which an item can be added to. */
	get own(): Bundle[] {
		return this.list.filter((bundle) => bundle.item === undefined);
	}

	get(id: string): Bundle | undefined {
		return this.list.find((bundle) => bundle.id === id);
	}

	/** Starts one named `name`, holding `item`; its id. */
	create(name: string, item?: BundleItem): string {
		const id = crypto.randomUUID();
		this.#put({ id, name, items: item ? [item] : [] });
		return id;
	}

	/** Adds one from a file as the user's own, or replaces the one with its id, whose private notes stay. */
	add(file: BundleFile): void {
		this.#put({ ...file, ...heldNotes(file, this.get(file.id)?.privateNotes) });
	}

	rename(id: string, name: string): void {
		this.#change(id, (bundle) => ({ ...bundle, name }));
	}

	/** Adds an item to one of the user's own, or takes it out; a full one takes no more. */
	toggle(id: string, item: BundleItem): void {
		this.#change(id, (bundle) => {
			const rest = bundle.items.filter((other) => other.id !== item.id);
			if (rest.length < bundle.items.length) return { ...bundle, items: rest };
			return rest.length < MAX_BUNDLE_ITEMS ? { ...bundle, items: [...rest, item] } : bundle;
		});
	}

	/** The note on an item or script (its id or link) of a collection, if it has one. */
	note(id: string, key: string): ItemNote | undefined {
		const bundle = this.get(id);
		const mine = bundle?.privateNotes?.[key];
		if (mine) return { text: mine, onlyYou: true };
		const text =
			bundle?.items.find((item) => item.id === key)?.note ??
			bundle?.scripts?.find((script) => script.link === key)?.note;
		return text ? { text, onlyYou: false } : undefined;
	}

	/** Writes the note on an item or script of one of the user's own; blank text removes it. */
	setNote(id: string, key: string, { text, onlyYou }: ItemNote): void {
		const note = plainText(text, MAX_ITEM_NOTE);
		const noted = <T extends { note?: string }>(entry: T): T => {
			const next = { ...entry };
			delete next.note;
			return note && !onlyYou ? { ...next, note } : next;
		};
		this.#change(id, (bundle) => {
			const others = { ...bundle.privateNotes };
			delete others[key];
			return {
				...bundle,
				items: bundle.items.map((item) => (item.id === key ? noted(item) : item)),
				...(bundle.scripts
					? { scripts: bundle.scripts.map((s) => (s.link === key ? noted(s) : s)) }
					: {}),
				privateNotes: note && onlyYou ? { ...others, [key]: note } : others
			};
		});
	}

	/** Takes a script on another site out of one of the user's own. */
	removeScript(id: string, link: string): void {
		this.#change(id, ({ scripts, ...bundle }) => {
			const rest = scripts?.filter((script) => script.link !== link) ?? [];
			return { ...bundle, ...(rest.length ? { scripts: rest } : {}) };
		});
	}

	/** Keeps a downloaded one by its Workshop item, in place of an older version; its id. */
	subscribe(item: string, file: BundleFile): string {
		const id = `workshop-${item}`;
		this.#put({ ...file, id, item });
		return id;
	}

	remove(id: string): void {
		this.#write(this.list.filter((bundle) => bundle.id !== id));
	}

	/** Shows the account's collections (library-items-sync.svelte.ts). */
	show(list: Bundle[]): void {
		this.#write([...list].sort(byName));
	}

	#change(id: string, change: (bundle: Bundle) => Bundle): void {
		const bundle = this.get(id);
		if (!bundle || bundle.item !== undefined) return;
		const { privateNotes, ...next } = change(bundle);
		this.#put({ ...next, ...heldNotes(next, privateNotes) });
	}

	#put(bundle: Bundle): void {
		this.#write([...this.list.filter((b) => b.id !== bundle.id), bundle].sort(byName));
	}

	#write(next: Bundle[]): void {
		this.list = next;
		// Storage blocked: they stay for this visit only.
		writeStored(BUNDLES_KEY, next.length ? next : undefined);
	}
}

export const bundles = new Bundles();
