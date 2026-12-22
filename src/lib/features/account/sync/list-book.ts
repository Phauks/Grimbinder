/**
 * What a synced list looked like when this device and the account last agreed, kept on the
 * device (`synced-list.svelte.ts`). Comparing the list with it finds what was changed here while
 * nobody could hear it: offline, before sign-in was checked, or with the kind switched off.
 * Without it the account's list would replace those changes.
 */
export interface ListBook {
	/** The account it was agreed with; another account's book says nothing about this one. */
	user: string;
	/** Each item by document id: the account's revision, and how the item read here. */
	items: Record<string, { rev: number; sig: string }>;
	/** Items deleted here that the account hasn't been told about. */
	gone?: string[];
}

export interface ListItemState {
	id: string;
	/** The item as text (`signature`), so two copies can be compared. */
	sig: string;
}

export interface ListChanges {
	/** Items added or changed here, each with the account's revision the change was made on. */
	save: { id: string; baseRev: number }[];
	remove: string[];
}

/** An object with its keys in order: a store and its reader may write them differently. */
const ordered = (_key: string, value: unknown): unknown =>
	typeof value === 'object' && value !== null && !Array.isArray(value)
		? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
		: value;

/** A short, stable hash of an item's body, whichever order its fields are in. */
export function signature(body: unknown): string {
	const text = JSON.stringify(body, ordered) ?? '';
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		h1 = Math.imul(h1 ^ c, 2654435761);
		h2 = Math.imul(h2 ^ c, 1597334677);
	}
	return `${(h1 >>> 0).toString(36)}.${(h2 >>> 0).toString(36)}.${text.length.toString(36)}`;
}

/**
 * What was changed here since the book was written. An item merely missing here is not a
 * delete, since clearing this device's data also looks like that: only `gone` items are, and
 * only while the account's copy is the one that was deleted.
 */
export function changesSince(
	book: ListBook,
	here: readonly ListItemState[],
	account: readonly (ListItemState & { rev: number })[]
): ListChanges {
	const theirs = new Map(account.map((item) => [item.id, item]));
	const save = here.flatMap(({ id, sig }) => {
		const known = book.items[id];
		if (known?.sig === sig || theirs.get(id)?.sig === sig) return [];
		return [{ id, baseRev: known?.rev ?? 0 }];
	});
	const kept = new Set(here.map((item) => item.id));
	const remove = (book.gone ?? []).filter(
		(id) => !kept.has(id) && theirs.has(id) && theirs.get(id)?.rev === book.items[id]?.rev
	);
	return { save, remove };
}

/**
 * The book once this device shows the account's list. An item the account hasn't answered for
 * yet (revision 0) is left out, so it still counts as this device's own. One it refused keeps
 * what `before` said, so it is still a change to send next time.
 */
export function bookOf(
	user: string,
	here: readonly ListItemState[],
	account: readonly { id: string; rev: number }[],
	refused: readonly string[] = [],
	before?: ListBook
): ListBook {
	const revs = new Map(account.map((item) => [item.id, item.rev]));
	const items = here.flatMap(({ id, sig }) => {
		if (refused.includes(id)) {
			const known = before?.user === user ? before.items[id] : undefined;
			return known ? [[id, known] as const] : [];
		}
		const rev = revs.get(id);
		return !rev ? [] : [[id, { rev, sig }] as const];
	});
	return { user, items: Object.fromEntries(items) };
}

/** A stored book, or undefined when there is none or it isn't one. */
export function parseBook(raw: unknown): ListBook | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { user, items, gone } = raw as Partial<Record<keyof ListBook, unknown>>;
	if (typeof user !== 'string' || typeof items !== 'object' || items === null) return undefined;
	return {
		user,
		items: items as ListBook['items'],
		...(Array.isArray(gone) ? { gone: gone.filter((id) => typeof id === 'string') } : {})
	};
}
