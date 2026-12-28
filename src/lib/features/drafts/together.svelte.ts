/**
 * A Workshop item's draft that several people edit at once (plan M214;
 * src/lib/core/drafts/draft-protocol.ts), while this device has one open: the file as everyone's
 * changes make it, who else is there, and which field each of them is in. A change shows here at
 * once and goes up in a moment. One made while offline is kept on the device and goes up later.
 */
import {
	DRAFT_CLOSED,
	type DraftFile,
	type DraftFromServer,
	draftPath,
	type DraftPerson,
	type DraftRefusal,
	type DraftToServer,
	TYPING_MS
} from '#lib/core/drafts/draft-protocol.ts';
import { DraftCopy, type SavedCopy } from '#lib/core/drafts/order.ts';
import { pathOf, type Place, placeOf } from '#lib/core/drafts/steps.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { PONG_WITHIN_MS, ROOM_PING, ROOM_PONG } from '#lib/core/sync/room-ping.ts';
import { asCaller } from '#lib/features/account/account-api.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:shared-draft:v1';

/** Typing goes up this often, not letter by letter. */
const SEND_MS = 150;
const FIRST_WAIT_MS = 1_000;
const LONGEST_WAIT_MS = 30_000;
const ASK_EVERY_MS = 15_000;

/** Why it closed for good. */
export type DraftEnd = 'out' | 'gone' | 'full';
const ENDS = new Map<number, DraftEnd>([
	[DRAFT_CLOSED.out, 'out'],
	[DRAFT_CLOSED.gone, 'gone'],
	[DRAFT_CLOSED.full, 'full']
]);

interface Kept {
	item: string;
	device: string;
	copy: SavedCopy;
}

function readKept(raw: unknown): Kept | undefined {
	if (!isObject(raw) || !isObject(raw.copy) || !Array.isArray(raw.copy.waiting)) return undefined;
	return raw as unknown as Kept;
}

/** Where someone else is, as a field of the file as it is now. */
export interface DraftPlace {
	person: DraftPerson;
	path: (string | number)[];
}

export class Together {
	/** The item whose draft is open. */
	item = $state<string>();
	draft = $state.raw<DraftFile>();
	online = $state(false);
	/** Everyone who has it open, this device among them (`you`). */
	people = $state.raw<readonly DraftPerson[]>([]);
	you = $state('');
	/** Only read: this account is suspended. */
	reads = $state(false);
	/** The version it was started from or last published as, and the item's newest. */
	from = $state(0);
	newest = $state(0);

	/** Everyone else, once each: someone with two devices is here once. */
	readonly others = $derived(this.people.filter((person) => person.id !== this.you));
	/** The fields that others are in. */
	readonly places = $derived<DraftPlace[]>(
		this.others.flatMap((person) => {
			const path = person.at && this.draft && pathOf(this.draft, person.at);
			return path ? [{ person, path }] : [];
		})
	);

	#copy?: DraftCopy;
	#device = '';
	#socket?: WebSocket;
	#send?: ReturnType<typeof setTimeout>;
	#again?: ReturnType<typeof setTimeout>;
	#asks?: ReturnType<typeof setInterval>;
	#answer?: ReturnType<typeof setTimeout>;
	#wait = FIRST_WAIT_MS;
	/** Where this person is, said again after a break. */
	#here: DraftToServer & { type: 'here' } = { type: 'here' };
	#idle?: ReturnType<typeof setTimeout>;
	/** When each of the others stops counting as typing, if their device said no more. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- timers, which nothing draws
	readonly #quiet = new Map<string, ReturnType<typeof setTimeout>>();

	constructor(
		private readonly tell: {
			refused(reason: DraftRefusal): void;
			ended(why: DraftEnd): void;
			published(version: number, by: string): void;
			/** Who is in the call of the people on `item` may have changed. */
			called(item: string): void;
		}
	) {}

	open(item: string): void {
		if (this.item === item) return;
		this.leave();
		this.item = item;
		const kept = readParsed(KEY, readKept);
		const same = kept?.item === item ? kept : undefined;
		this.#device = same?.device ?? crypto.randomUUID();
		// Only changes that never went up are worth more than the server's own copy.
		if (same?.copy.waiting.length) {
			this.#copy = DraftCopy.from(same.copy);
			this.draft = this.#copy.file as DraftFile;
		}
		this.#connect();
		this.#asks = setInterval(() => this.#ask(), ASK_EVERY_MS);
	}

	/** Leaves it: what hasn't gone up stays on the device until it is opened again. */
	leave(): void {
		if (!this.item) return;
		this.#flush();
		this.#keep();
		this.#close();
	}

	#close(): void {
		for (const timer of [this.#send, this.#again, this.#answer, this.#idle]) clearTimeout(timer);
		clearInterval(this.#asks);
		for (const timer of this.#quiet.values()) clearTimeout(timer);
		this.#quiet.clear();
		const socket = this.#socket;
		this.#socket = this.#copy = this.#send = undefined;
		this.#here = { type: 'here' };
		this.#wait = FIRST_WAIT_MS;
		this.item = this.draft = undefined;
		this.online = this.reads = false;
		this.people = [];
		socket?.close();
	}

	#connect(): void {
		const address = location.origin.replace(/^http/, 'ws') + draftPath(this.item!, this.#device);
		const socket = new WebSocket(asCaller(address));
		this.#socket = socket;
		socket.onmessage = ({ data }) => {
			if (this.#socket !== socket) return;
			clearTimeout(this.#answer);
			if (data === ROOM_PONG) return;
			this.#hear(JSON.parse(data as string) as DraftFromServer);
		};
		socket.onclose = ({ code }) => {
			if (this.#socket !== socket) return;
			const end = ENDS.get(code);
			if (end) {
				// Their copy goes with their place on the item.
				writeStored(KEY, undefined);
				this.#close();
				return this.tell.ended(end);
			}
			this.#lost();
		};
	}

	#lost(): void {
		this.#socket = undefined;
		this.online = false;
		this.people = [];
		clearTimeout(this.#answer);
		clearTimeout(this.#again);
		this.#again = setTimeout(() => this.#connect(), this.#wait);
		this.#wait = Math.min(this.#wait * 2, LONGEST_WAIT_MS);
	}

	/** Whether the connection still works: a device that slept finds out only by asking. */
	#ask(): void {
		const socket = this.#socket;
		if (!socket || socket.readyState !== WebSocket.OPEN) return;
		socket.send(ROOM_PING);
		clearTimeout(this.#answer);
		this.#answer = setTimeout(() => {
			if (this.#socket !== socket) return;
			this.#lost();
			socket.close();
		}, PONG_WITHIN_MS);
	}

	#hear(message: DraftFromServer): void {
		switch (message.type) {
			case 'draft': {
				if (this.#copy) this.#restart(message);
				else this.#copy = new DraftCopy(message.draft, message.seq);
				this.you = message.you;
				this.from = message.from;
				this.newest = message.newest;
				this.reads = message.reads === true;
				this.online = true;
				this.#wait = FIRST_WAIT_MS;
				this.tell.called(this.item!);
				this.#show();
				this.#say(this.#here);
				for (const change of this.#copy!.waiting) this.#say({ type: 'edit', ...change });
				return;
			}
			case 'edit':
				this.#flush();
				if (message.by !== this.you) this.#stillTypes(message.by);
				if (!this.#copy?.hear(message, message.by === this.you)) this.#socket?.close();
				else this.#show();
				return;
			case 'people':
				this.people = message.people;
				for (const { id, typing } of message.people) if (typing) this.#stillTypes(id);
				return;
			case 'refused':
				this.#copy?.drop(message.n);
				this.#show();
				return this.tell.refused(message.reason);
			case 'published':
				this.from = message.version;
				this.newest = Math.max(this.newest, message.version);
				return this.tell.published(message.version, message.by);
			case 'call':
				return this.tell.called(this.item!);
		}
	}

	#restart({ draft, seq, heard }: DraftFromServer & { type: 'draft' }): void {
		this.#flush();
		this.#copy!.restart(draft, seq, heard);
	}

	/** Someone whose device went quiet doesn't keep a field from the others. */
	#stillTypes(id: string): void {
		clearTimeout(this.#quiet.get(id));
		this.#quiet.set(
			id,
			setTimeout(() => {
				this.people = this.people.map(({ typing, ...person }) =>
					typing && person.id !== id ? { ...person, typing } : person
				);
			}, TYPING_MS * 2)
		);
	}

	#say(message: DraftToServer): void {
		if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify(message));
	}

	#show(): void {
		this.draft = this.#copy!.file as DraftFile;
	}

	/** Changes the file or its tests; it shows at once and goes up in a moment. */
	change(change: Partial<Pick<DraftFile, 'file' | 'tests'>>): void {
		if (!this.draft || this.reads) return;
		const next: DraftFile = { ...this.draft, ...change };
		if (next.tests === undefined) delete next.tests;
		this.draft = next;
		this.#send ??= setTimeout(() => this.#flush(), SEND_MS);
		// They have the field while they type, and give it up when they stop.
		clearTimeout(this.#idle);
		this.#idle = setTimeout(() => this.#say(this.#here), TYPING_MS);
	}

	#flush(): void {
		clearTimeout(this.#send);
		this.#send = undefined;
		const made = this.draft && this.#copy?.edit(this.draft);
		if (!made) return;
		// What is made before the server's draft came goes up after it.
		if (this.online) this.#say({ type: 'edit', ...made });
		else this.#keep();
	}

	#keep(): void {
		if (!this.#copy || !this.item) return;
		const copy = this.#copy.saved;
		writeStored(
			KEY,
			copy.waiting.length ? { item: this.item, device: this.#device, copy } : undefined
		);
	}

	/** Says where this person is: a part of the editor, and the field of the file they are in. */
	here(section: string, path: readonly (string | number)[] | undefined, colour?: string): void {
		// What they typed in the last field goes up before they leave it.
		this.#flush();
		const at: Place | undefined = path && this.draft && placeOf(this.draft, path);
		const next = { type: 'here' as const, section, ...(at && { at }), ...(colour && { colour }) };
		if (JSON.stringify(next) === JSON.stringify(this.#here)) return;
		this.#here = next;
		this.#say(next);
	}

	/** What is published: the draft as the server has it, by `seq`. */
	get seq(): number {
		this.#flush();
		return this.#copy?.seq ?? 0;
	}

	publishedAs(version: number, seq: number): void {
		this.#say({ type: 'published', version, seq });
	}
}
