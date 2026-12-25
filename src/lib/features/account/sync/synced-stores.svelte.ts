/**
 * Several of this device's stores synced as one kind, each item one document (Trevor,
 * 2026-12-18: "account sync should sync everything"). A store keeps its items under a
 * localStorage key as before and needs only a way to show the account's (`show`): every write
 * to the key is compared with what the store last held, and what changed is sent.
 */
import { onStored } from '#lib/ui/stored.ts';
import type { DocKind } from '#lib/core/protocol/account/account-protocol.ts';
import { docIdFor } from './doc-id.ts';
import { followList, type SyncedList } from './synced-list.svelte.ts';

export interface SyncedStore<T> {
	/** The localStorage key it writes. */
	key: string;
	/** An item's own id; left out for a store that holds one value. */
	id?(item: T): string;
	/** The items on this device; none while the store holds its default. */
	read(): readonly T[];
	/** The item as the account keeps it, when not as it is. */
	toBody?(item: T): unknown;
	/** An item from the account, checked as stored data is; undefined when it can't be read. */
	fromBody(body: unknown): T | undefined;
	/** Shows and stores the account's items. */
	show(items: T[]): void;
	/** Whether the first sign-in sheet counts its items: the ones people know they made. */
	asked?: boolean;
}

/** An item and the name of the store it is in, which its document's body and id carry. */
export interface StoreItem {
	store: string;
	item: unknown;
}

export interface SyncedStoresOptions {
	kind: DocKind;
	linkedKey: string;
	setAsideKey: string;
	stores: Readonly<Record<string, SyncedStore<unknown>>>;
}

/** Each store with its own item type, held together with the others. */
export const store = <T>(options: SyncedStore<T>): SyncedStore<unknown> =>
	options as unknown as SyncedStore<unknown>;

export function docIdOf(stores: SyncedStoresOptions['stores'], { store, item }: StoreItem): string {
	const id = stores[store].id;
	return id ? docIdFor(`${store}-`, id(item)) : store;
}

export function bodyOf(stores: SyncedStoresOptions['stores'], { store, item }: StoreItem) {
	return { store, item: stores[store].toBody?.(item) ?? item };
}

/** The item in a document body; null when this build has no such store or can't read it. */
export function itemOf(stores: SyncedStoresOptions['stores'], body: unknown): StoreItem | null {
	if (typeof body !== 'object' || body === null) return null;
	const { store, item: raw } = body as { store?: unknown; item?: unknown };
	if (typeof store !== 'string' || !Object.hasOwn(stores, store)) return null;
	const item = stores[store].fromBody(raw);
	return item === undefined ? null : { store, item };
}

export function syncedStores(o: SyncedStoresOptions): SyncedList<StoreItem> {
	const { stores } = o;
	const names = Object.keys(stores);
	const items = (): StoreItem[] =>
		names.flatMap((store) => stores[store].read().map((item) => ({ store, item })));

	/** The items as last heard of, to tell what a write changed. */
	let last = items();

	const list = followList<StoreItem>({
		kind: o.kind,
		linkedKey: o.linkedKey,
		setAsideKey: o.setAsideKey,
		docId: (item) => docIdOf(stores, item),
		toBody: (item) => bodyOf(stores, item),
		fromBody: (body) => itemOf(stores, body),
		asked: ({ store }) => stores[store].asked === true,
		current: items,
		show(next) {
			for (const name of names) {
				const mine = next.flatMap((entry) => (entry.store === name ? [entry.item] : []));
				if (JSON.stringify(mine) !== JSON.stringify(stores[name].read())) stores[name].show(mine);
			}
			last = items();
		}
	});

	for (const name of names) {
		onStored(stores[name].key, () => {
			const before = last;
			last = items();
			list.changed(before, last);
		});
	}
	return list;
}
