/**
 * A list of items kept on this device and in the signed-in account, one document per item
 * (account sync, agreed with the Accounts thread 2026-10-18; every kind of data, Trevor
 * 2026-12-18: "account sync should sync everything"). Character collections were the first;
 * every list that syncs this way uses this one implementation.
 *
 * - The first time an account signs in here, the first sign-in sheet offers this device's items:
 *   yes adds them to the account, no keeps them aside (`setAsideKey`) and shows the account's.
 * - After that the device shows the account's list, in this device's order, and sends its own
 *   changes: as they are made (`changed`), or, for those made offline or before the account was
 *   checked, once it can (`list-book.ts`). An item from a newer build stops the whole list
 *   following until this build can read it, so nothing it can't read is overwritten.
 *
 * `syncedList` is for a list every page loads anyway; one whose code is only wanted once
 * someone is signed in registers its kind with `lazyList` and follows with `followList`.
 */
import { untrack } from 'svelte';
import { linkedTo, markLinked } from '#lib/features/library/library-sync.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { account } from '../account.svelte.ts';
import type { DocKind, ProfileDoc } from '#lib/core/protocol/account/account-protocol.ts';
import { firstSignIn } from '../first-sign-in.svelte.ts';
import { bookOf, changesSince, parseBook, signature, type ListBook } from './list-book.ts';
import type { ConflictRules } from './outbox.ts';
import { accountSync } from './sync.svelte.ts';

export interface FollowOptions<T> {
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
	 * in a format this build doesn't read, which is left alone and never shown. `id` is the
	 * document's, which a copy kept from a conflict has of its own.
	 */
	fromBody(body: unknown, id: string): T | undefined | null;
	/** The list on this device now. */
	current(): readonly T[];
	/** Shows and stores the account's list here; never sent back. */
	show(next: T[]): void;
	/** What the "no" keeps aside, when the stored form isn't the bare list. */
	aside?(items: readonly T[]): unknown;
	/** False while this device's stored list is from a newer build: it is left alone. */
	writable?(): boolean;
	/** Whether the first sign-in sheet counts and asks about the item; every one, by default. */
	asked?(item: T): boolean;
	/**
	 * Whether an item both this device and the account have when they join is put together by the
	 * kind's `merge`; without it the account's is shown.
	 */
	mergeOnJoin?: boolean;
	/**
	 * What must reach the account before an item does, such as the file it names; false when it
	 * couldn't, and the item then stays as it is here until the connection is back.
	 */
	prepare?(item: T): Promise<boolean>;
}

export interface SyncedListOptions<T> extends FollowOptions<T> {
	/** How both devices changing one item is settled (outbox.ts). */
	conflict?: ConflictRules;
}

export interface SyncedList<T> {
	/** Sends this device's change to the account; call it after every change made here. */
	changed(before: readonly T[], next: readonly T[]): void;
	/** This device's items the account doesn't have (the first sign-in sheet's count). */
	offerCount(): number;
	/** The sheet's yes: this device's items join the account. */
	upload(): void;
	/** The sheet's no: this device's items are kept aside and the account's shown. */
	skip(): void;
}

const bookKey = (kind: DocKind) => `grim-games:list-sync:v1:${kind}`;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Registers the list's kind and follows the account. */
export function syncedList<T>(o: SyncedListOptions<T>): SyncedList<T> {
	accountSync.register(o.kind, o.conflict);
	const list = followList(o);
	firstSignIn.register(o.kind, {
		count: async () => list.offerCount(),
		upload: async () => list.upload(),
		skip: async () => list.skip()
	});
	return list;
}

/** Follows the account for a kind already registered. */
export function followList<T>(o: FollowOptions<T>): SyncedList<T> {
	const writable = () => o.writable?.() ?? true;
	/** Changes made here that the account's copy on this device doesn't show yet. */
	let pending = $state(0);

	const state = (item: T) => ({ id: o.docId(item), sig: signature(o.toBody(item)) });

	/** Items `prepare` couldn't get ready, which stay as they are here. */
	const held: Record<string, true> = {};
	/** Counts the times held items are tried again. */
	let retries = $state(0);

	const refused = (item: T) => {
		const id = o.docId(item);
		return id in held || accountSync.refused(o.kind, id);
	};

	const readBook = () => parseBook(readStored(bookKey(o.kind)));
	function writeBook(book: ListBook): void {
		// Storage blocked: the account's list is shown as it is, as before the book was kept.
		if (!same(readBook(), book)) writeStored(bookKey(o.kind), book);
	}

	const fromDoc = (doc: ProfileDoc): T | undefined | null => {
		const item = o.fromBody(doc.body, doc.id);
		if (item === undefined || item === null) return item;
		return o.docId(item) === doc.id ? item : null;
	};

	/** The account's items and their revisions, or undefined while one is from a newer build. */
	function theirDocs(): { item: T; rev: number }[] | undefined {
		const docs: { item: T; rev: number }[] = [];
		for (const doc of accountSync.docs(o.kind)) {
			const item = fromDoc(doc);
			if (item === undefined) return undefined;
			if (item !== null) docs.push({ item, rev: doc.rev });
		}
		return docs;
	}
	const theirs = (): T[] | undefined => theirDocs()?.map((doc) => doc.item);

	function mine(account: readonly T[]): T[] {
		const ids = account.map(o.docId);
		return o.current().filter((item) => !ids.includes(o.docId(item)));
	}

	/** Items both have and that differ, for a kind that merges them on joining. */
	function clashes(account: readonly T[]): T[] {
		if (!o.mergeOnJoin) return [];
		const theirs = Object.fromEntries(account.map((item) => [o.docId(item), state(item).sig]));
		return o.current().filter((item) => {
			const { id, sig } = state(item);
			return id in theirs && theirs[id] !== sig;
		});
	}

	/** Each item as last sent this visit, so one the account reads otherwise isn't sent forever. */
	const sent: Record<string, string> = {};

	function push(id: string, item: T | undefined, baseRev?: number): void {
		pending++;
		void queue(id, item, baseRev).finally(() => pending--);
	}

	async function queue(id: string, item: T | undefined, baseRev?: number): Promise<void> {
		if (item === undefined) return accountSync.remove(o.kind, id);
		const { sig } = state(item);
		sent[id] = sig;
		if (o.prepare && !(await o.prepare(item))) {
			// Changed again meanwhile: that change is the one that counts.
			if (sent[id] === sig) held[id] = true;
			return;
		}
		delete held[id];
		return accountSync.save(o.kind, id, o.toBody(item), baseRev);
	}

	function retry(): void {
		const ids = Object.keys(held);
		for (const id of ids) {
			delete held[id];
			delete sent[id];
		}
		if (ids.length > 0) retries++;
	}

	/** Notes that this device now shows the account's list. */
	function agree(userId: string): void {
		const docs = theirDocs() ?? [];
		writeBook(
			bookOf(
				userId,
				o.current().map(state),
				docs.map(({ item, rev }) => ({ id: o.docId(item), rev })),
				o.current().filter(refused).map(o.docId),
				readBook()
			)
		);
	}

	function join(userId: string): void {
		const account = theirs();
		if (!account) return;
		const extra = mine(account);
		const both = clashes(account);
		// Made on no revision of the account's, so the account answers with its own to merge.
		for (const item of [...extra, ...both]) push(o.docId(item), item, 0);
		const ours = both.map(o.docId);
		// Until they are merged, this device's stay.
		o.show([...extra, ...both, ...account.filter((item) => !ours.includes(o.docId(item)))]);
		markLinked(o.linkedKey, userId);
		agree(userId);
	}

	function setAside(userId: string): void {
		const account = theirs();
		if (!account) return;
		if (writable() && !writeStored(o.setAsideKey, o.aside ? o.aside(o.current()) : o.current()))
			return;
		o.show(account);
		markLinked(o.linkedKey, userId);
		agree(userId);
	}

	function offerCount(): number {
		const account = theirs();
		if (!account) return 0;
		return [...mine(account), ...clashes(account)].filter((item) => o.asked?.(item) ?? true).length;
	}

	/** Sends what was changed here while the account couldn't be told; whether there was any. */
	function catchUp(userId: string, docs: readonly { item: T; rev: number }[]): boolean {
		const book = readBook();
		if (book?.user !== userId || !writable()) return false;
		// One the account refused waits for its next change here, or the next visit.
		const here = o.current().filter((item) => !refused(item));
		const { save, remove } = changesSince(
			book,
			here.map(state),
			docs.map(({ item, rev }) => ({ ...state(item), rev }))
		);
		if (book.gone) writeBook({ user: book.user, items: book.items });
		const fresh = here.flatMap((item) => {
			const { id, sig } = state(item);
			const change = sent[id] === sig ? undefined : save.find((s) => s.id === id);
			return change ? [{ ...change, item }] : [];
		});
		for (const { id, item, baseRev } of fresh) push(id, item, baseRev);
		for (const id of remove) push(id, undefined);
		return fresh.length + remove.length > 0;
	}

	function follow(userId: string, pulled: boolean): void {
		const docs = theirDocs();
		if (!docs) return;
		if (!linkedTo(o.linkedKey, userId)) {
			if (!pulled) return;
			// Something to add waits for the first sign-in sheet's answer (Accounts, 2026-10-19).
			if (offerCount() > 0 && !firstSignIn.answered(userId)) return;
			join(userId);
			return;
		}
		// Runs again once those are queued, with them in the account's list.
		if (catchUp(userId, docs)) return;
		const here = o.current();
		// Items this device has keep their order; new ones go after them.
		const order = here.map(o.docId);
		const place = (item: T) => {
			const at = order.indexOf(o.docId(item));
			return at < 0 ? Infinity : at;
		};
		// One the account refused, such as a character with too large a picture, stays as it is here.
		const kept = here.filter(refused);
		const next = [...docs.map((doc) => doc.item).filter((item) => !refused(item)), ...kept].sort(
			(a, b) => place(a) - place(b)
		);
		if (!same(next, here)) o.show(next);
		agree(userId);
	}

	if (typeof window !== 'undefined') {
		window.addEventListener('online', retry);
		$effect.root(() => {
			$effect(() => {
				const user = account.user;
				if (!user || !accountSync.ready || !accountSync.enabled(o.kind)) return;
				accountSync.docs(o.kind);
				const pulled = accountSync.pulled;
				void retries;
				// Runs again once changes made here are queued.
				if (pending > 0) return;
				untrack(() => follow(user.id, pulled));
			});
		});
	}

	/** Remembers deletes made while nobody is signed in, for the account this list follows. */
	function noteGone(gone: readonly string[]): void {
		const book = readBook();
		const known = gone.filter((id) => book?.items[id]);
		if (book && known.length > 0) writeBook({ ...book, gone: [...(book.gone ?? []), ...known] });
	}

	return {
		offerCount,
		upload() {
			if (account.user) join(account.user.id);
		},
		skip() {
			if (account.user) setAside(account.user.id);
		},
		changed(before, next) {
			const user = account.user;
			const kept = next.map(o.docId);
			const gone = before.map(o.docId).filter((id) => !kept.includes(id));
			if (!user) return noteGone(gone);
			// Before this device has joined the account, its changes stay here.
			if (!linkedTo(o.linkedKey, user.id) || !writable() || !accountSync.enabled(o.kind)) return;
			const was = (id: string) => before.find((item) => o.docId(item) === id);
			for (const item of next) {
				const id = o.docId(item);
				if (!same(was(id), item)) push(id, item, readBook()?.items[id]?.rev);
			}
			for (const id of gone) push(id, undefined);
		}
	};
}
