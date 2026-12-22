/**
 * A list of items kept on this device and in the signed-in account, one document per item
 * (account sync, agreed with the Accounts thread 2026-10-18; every kind of data, Trevor
 * 2026-12-18: "account sync should sync everything"). Character collections were the first;
 * every list that syncs this way uses this one implementation.
 *
 * - The first time an account signs in here, the first sign-in sheet offers this device's items:
 *   yes adds them to the account, no keeps them aside (`setAsideKey`) and shows the account's.
 * - After that the device shows the account's list, in this device's order, and sends its own
 *   changes (`changed`). An item from a newer build stops the whole list following until this
 *   build can read it, so nothing it can't read is overwritten.
 */
import { untrack } from 'svelte';
import { linkedTo, markLinked } from '#lib/features/library/library-sync.ts';
import { writeStored } from '#lib/ui/stored.ts';
import { account } from '../account.svelte.ts';
import type { DocKind, ProfileDoc } from '../account-protocol.ts';
import { firstSignIn } from '../first-sign-in.svelte.ts';
import type { ConflictRules } from './outbox.ts';
import { accountSync } from './sync.svelte.ts';

export interface SyncedListOptions<T> {
	kind: DocKind;
	/** Accounts this device's list has joined. */
	linkedKey: string;
	/** Where the first sign-in sheet's "no" keeps this device's list. */
	setAsideKey: string;
	/** The item's document id: letters, digits, `_` and `-`, at most 64 (`docIdFor`, doc-id.ts). */
	docId(item: T): string;
	/** The document body for one item. */
	toBody(item: T): unknown;
	/**
	 * The item in a document body; undefined when only a newer build can read it, null when it is
	 * in an old format no build reads any more, which is left alone and never shown.
	 */
	fromBody(body: unknown): T | undefined | null;
	/** How both devices changing one item is settled (outbox.ts). */
	conflict?: ConflictRules;
	/** The list on this device now. */
	current(): readonly T[];
	/** Shows and stores the account's list here; never sent back. */
	show(next: T[]): void;
	/** What the "no" keeps aside, when the stored form isn't the bare list. */
	aside?(items: readonly T[]): unknown;
	/** False while this device's stored list is from a newer build: it is left alone. */
	writable?(): boolean;
}

export interface SyncedList<T> {
	/** Sends this device's change to the account; call it after every change made here. */
	changed(before: readonly T[], next: readonly T[]): void;
	/** This device's items the account doesn't have (the first sign-in sheet's count). */
	offerCount(): number;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function syncedList<T>(o: SyncedListOptions<T>): SyncedList<T> {
	const writable = () => o.writable?.() ?? true;
	/** Changes made here that the account's copy on this device doesn't show yet. */
	let pending = $state(0);

	accountSync.register(o.kind, o.conflict);

	const fromDoc = (doc: ProfileDoc): T | undefined | null => {
		const item = o.fromBody(doc.body);
		if (item === undefined || item === null) return item;
		return o.docId(item) === doc.id ? item : undefined;
	};

	/** The account's items, or undefined while one is from a newer build. */
	function theirs(): T[] | undefined {
		const items = accountSync.docs(o.kind).map(fromDoc);
		if (items.includes(undefined)) return undefined;
		return items.filter((item) => item !== null && item !== undefined);
	}

	function mine(account: readonly T[]): T[] {
		const ids = account.map(o.docId);
		return o.current().filter((item) => !ids.includes(o.docId(item)));
	}

	function push(id: string, item: T | undefined): void {
		pending++;
		const sent =
			item === undefined
				? accountSync.remove(o.kind, id)
				: accountSync.save(o.kind, id, o.toBody(item));
		void sent.finally(() => pending--);
	}

	function join(userId: string): void {
		const account = theirs();
		if (!account) return;
		const extra = mine(account);
		for (const item of extra) push(o.docId(item), item);
		o.show([...extra, ...account]);
		markLinked(o.linkedKey, userId);
	}

	function setAside(userId: string): void {
		const account = theirs();
		if (!account) return;
		if (writable() && !writeStored(o.setAsideKey, o.aside ? o.aside(o.current()) : o.current()))
			return;
		o.show(account);
		markLinked(o.linkedKey, userId);
	}

	function offerCount(): number {
		const account = theirs();
		return account ? mine(account).length : 0;
	}

	function follow(userId: string, pulled: boolean): void {
		const account = theirs();
		if (!account) return;
		if (!linkedTo(o.linkedKey, userId)) {
			if (!pulled) return;
			// Something to add waits for the first sign-in sheet's answer (Accounts, 2026-10-19).
			if (offerCount() > 0 && !firstSignIn.answered(userId)) return;
			join(userId);
			return;
		}
		const here = o.current();
		// Items this device has keep their order; new ones go after them.
		const order = here.map(o.docId);
		const place = (item: T) => {
			const at = order.indexOf(o.docId(item));
			return at < 0 ? Infinity : at;
		};
		const next = [...account].sort((a, b) => place(a) - place(b));
		if (!same(next, here)) o.show(next);
	}

	if (typeof window !== 'undefined') {
		$effect.root(() => {
			$effect(() => {
				const user = account.user;
				if (!user || !accountSync.ready || !accountSync.enabled(o.kind)) return;
				accountSync.docs(o.kind);
				const pulled = accountSync.pulled;
				// Runs again once changes made here are queued.
				if (pending > 0) return;
				untrack(() => follow(user.id, pulled));
			});
		});
	}

	firstSignIn.register(o.kind, {
		async count() {
			return offerCount();
		},
		async upload() {
			if (account.user) join(account.user.id);
		},
		async skip() {
			if (account.user) setAside(account.user.id);
		}
	});

	return {
		offerCount,
		changed(before, next) {
			const user = account.user;
			// Before this device has joined the account, its changes stay here.
			if (!user || !linkedTo(o.linkedKey, user.id) || !writable() || !accountSync.enabled(o.kind)) {
				return;
			}
			const was = (id: string) => before.find((item) => o.docId(item) === id);
			for (const item of next) {
				const id = o.docId(item);
				if (!same(was(id), item)) push(id, item);
			}
			const kept = next.map(o.docId);
			for (const item of before) {
				const id = o.docId(item);
				if (!kept.includes(id)) push(id, undefined);
			}
		}
	};
}
