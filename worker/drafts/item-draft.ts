/**
 * The draft of one Workshop item that several people edit at once (plan M214;
 * src/lib/core/drafts/draft-protocol.ts), by the item's id. It is made from the item's newest
 * version when someone first opens it, and is gone again once everyone has left and nothing in it
 * is unpublished.
 *
 * It keeps the draft and nothing of who wrote what. Who has it open is on their connections only,
 * and goes with them. The nightly copies don't reach this Worker's objects, so no copy has a draft.
 */
import { DurableObject } from 'cloudflare:workers';
import { isObject } from '../../src/lib/core/data/validate.ts';
import {
	DRAFT_CLOSED,
	type DraftFile,
	type DraftFromServer,
	type DraftPerson,
	type DraftRefusal,
	type DraftToServer,
	readToServer,
	TYPING_MS
} from '../../src/lib/core/drafts/draft-protocol.ts';
import { type Change, DraftOrder } from '../../src/lib/core/drafts/order.ts';
import type { Place, Step } from '../../src/lib/core/drafts/steps.ts';
import { ROOM_PING, ROOM_PONG } from '../../src/lib/core/sync/room-ping.ts';
import {
	fileBytes,
	MAX_TESTS,
	maxFile,
	type WorkshopKind
} from '../../src/lib/core/workshop/workshop.ts';
import { type AccountEnv, isSuspended } from '../account/objects.ts';
import { closeSocket, sendText } from '../room-sockets.ts';
import { workshop, type WorksOn } from '../workshop-api.ts';
import { picturesPass } from './pictures.ts';
import { startsTogether, worksOn } from './works.ts';

export interface ItemDraftEnv extends AccountEnv {
	ITEM_DRAFTS: DurableObjectNamespace<ItemDraft>;
}

/** Who opens it, as the route looked them up; never trusted from the browser. */
export interface DraftOpener {
	item: string;
	device: string;
	account: string;
	name: string;
	icon?: string;
}
export const OPENER_HEADER = 'X-Grim-Draft-Opener';

/** Devices that have one draft open at once, and one account's. */
const MAX_OPEN = 40;
const MAX_OPEN_EACH = 6;
/** Changes are saved this often: a server that stops loses less, and devices send that again. */
const SAVE_MS = 2_000;
/** While someone edits, everyone is asked about again this often, in case they were taken off. */
const CHECK_MS = 60_000;
/** A device away this long has nothing more to send. */
const DEVICE_MS = 7 * 24 * 60 * 60 * 1000;
/** A stored value holds up to 2 MB, and a character takes up to three bytes. */
const PART_CHARS = 600_000;
/** The longest message: a whole file at once, as when someone opens another in its place. */
const MAX_MESSAGE = 2_000_000;

interface About {
	item: string;
	kind: WorkshopKind;
	/** The version it was made from or last published as, and `seq` then: nothing since is out. */
	from: number;
	published: number;
	seq: number;
	parts: number;
}

/** The last change of each device that is in the draft, and when. */
type Heard = Record<string, { n: number; at: number }>;

/** On a connection, and gone with it. */
interface Attachment {
	/** What the others are told of them. */
	person: DraftPerson;
	account: string;
	device: string;
	/** When they last typed. */
	typed?: number;
	reads?: true;
}

const attached = (socket: WebSocket) => socket.deserializeAttachment() as Attachment;
const send = (socket: WebSocket, message: DraftFromServer) =>
	sendText(socket, JSON.stringify(message));
/** Whether `to` is the field at `place`, or something in it. */
const within = (place: Place, to: Place) =>
	JSON.stringify(to.slice(0, place.length)) === JSON.stringify(place);

export class ItemDraft extends DurableObject<ItemDraftEnv> {
	#about?: About;
	#order?: DraftOrder;
	#heard: Heard = {};
	/** About how large the draft is: measured, then what each change adds. */
	#bytes = 0;
	#saving: number | null = null;
	#checked = 0;
	/** What each connection sent that is still looked at, so its changes stay in order. */
	readonly #turns = new WeakMap<WebSocket, Promise<void>>();

	constructor(ctx: DurableObjectState, env: ItemDraftEnv) {
		super(ctx, env);
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(ROOM_PING, ROOM_PONG));
		const { kv } = ctx.storage;
		const about = kv.get<About>('about');
		if (!about) return;
		let text = '';
		for (let part = 0; part < about.parts; part++) text += kv.get<string>(`part:${part}`) ?? '';
		this.#about = about;
		this.#heard = kv.get<Heard>('heard') ?? {};
		this.#put(new DraftOrder(JSON.parse(text), about.seq));
	}

	#put(order: DraftOrder): void {
		this.#order = order;
		this.#bytes = fileBytes(order.file);
	}

	/** The route has checked who is asking; whether they work on the item is asked here. */
	override async fetch(request: Request): Promise<Response> {
		const opener = JSON.parse(
			decodeURIComponent(request.headers.get(OPENER_HEADER) ?? '')
		) as DraftOpener;
		const [client, server] = Object.values(new WebSocketPair());
		const refuse = (code: number) => {
			server.accept();
			server.close(code);
			return new Response(null, { status: 101, webSocket: client });
		};
		const [works, reads] = await Promise.all([
			this.#works(opener.account, opener.item),
			isSuspended(this.env, opener.account)
		]);
		if (!works) return refuse(DRAFT_CLOSED.out);
		if (!(await this.#start(opener, works))) return refuse(DRAFT_CLOSED.gone);
		if (!this.#makeRoom(opener.account)) return refuse(DRAFT_CLOSED.full);

		const { account, device, name, icon } = opener;
		const person = { id: crypto.randomUUID().slice(0, 8), name, ...(icon && { icon }) };
		this.ctx.acceptWebSocket(server, [account]);
		server.serializeAttachment({
			...{ person, account, device },
			...(reads && { reads })
		} satisfies Attachment);
		this.#welcome(server, works.newest);
		this.#tellPeople();
		return new Response(null, { status: 101, webSocket: client });
	}

	#works = (account: string, item: string) => worksOn(this.env, account, item);

	/** Has a draft to show: the one here, or a new one from the newest version. */
	async #start({ item, account }: DraftOpener, works: WorksOn): Promise<boolean> {
		if (this.#about) return true;
		if (!startsTogether(works)) return false;
		const version = await workshop(this.env)?.file(item, works.newest, { account });
		if (!version || !isObject(version.file)) return false;
		// Someone else's opening may have made it meanwhile.
		if (this.#about) return true;
		const { file, tests, languages } = version;
		this.#about = {
			item,
			kind: works.kind,
			from: version.version,
			published: 0,
			seq: 0,
			parts: 0
		};
		this.#put(
			new DraftOrder({
				file,
				...(tests === undefined ? {} : { tests }),
				...(languages && { languages })
			} satisfies DraftFile)
		);
		this.#save();
		return true;
	}

	#makeRoom(account: string): boolean {
		const own = this.#open(account);
		if (own.length >= MAX_OPEN_EACH) closeSocket(own[0], 4000, 'Opened on another device');
		return this.#open().length < MAX_OPEN;
	}

	#open = (account?: string): WebSocket[] =>
		this.ctx.getWebSockets(account).filter((socket) => socket.readyState === WebSocket.OPEN);

	#welcome(socket: WebSocket, newest: number): void {
		const { person, device, reads } = attached(socket);
		const heard = this.#heard[device];
		// Known from now on, so what it sends again after a server stopped is told from what is new.
		this.#heard[device] = { n: heard?.n ?? 0, at: Date.now() };
		this.#saveSoon();
		send(socket, {
			type: 'draft',
			draft: this.#order!.file as DraftFile,
			seq: this.#order!.seq,
			...(heard ? { heard: heard.n } : {}),
			from: this.#about!.from,
			newest,
			you: person.id,
			...(reads && { reads })
		});
	}

	override webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
		const before = this.#turns.get(socket) ?? Promise.resolve();
		const turn = before
			.then(() => this.#hear(socket, data))
			// Never the message: it is someone's words.
			.catch((error: unknown) => console.error('Draft: a message failed', (error as Error).name));
		this.#turns.set(socket, turn);
		return turn;
	}

	async #hear(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
		if (typeof data !== 'string' || data.length > MAX_MESSAGE) {
			return closeSocket(socket, 1009, 'Too large');
		}
		let raw: unknown;
		try {
			raw = JSON.parse(data);
		} catch {
			raw = undefined;
		}
		const message = readToServer(raw);
		if (!message || !this.#order) {
			const n = isObject(raw) && raw.type === 'edit' && Number(raw.n);
			if (n) send(socket, { type: 'refused', n, reason: 'bad' });
			return;
		}
		if (message.type === 'edit') return this.#edit(socket, message);
		if (message.type === 'here') return this.#here(socket, message);
		return this.#published(socket, message);
	}

	async #edit(socket: WebSocket, { n, steps }: Change): Promise<void> {
		const who = attached(socket);
		// It came before, over a connection that was lost.
		if (n <= (this.#heard[who.device]?.n ?? 0)) return;
		const reason = who.reads ? 'suspended' : await this.#refusal(socket, steps);
		// It was taken down, or they were taken off it, while their picture was looked at.
		if (!this.#order || !this.#about || socket.readyState !== WebSocket.OPEN) return;
		this.#heard[who.device] = { n, at: Date.now() };
		if (reason) return send(socket, { type: 'refused', n, reason });
		const aimed = this.#order.aim(steps);
		if (!this.#fits(aimed.file, steps)) return send(socket, { type: 'refused', n, reason: 'full' });
		const change = this.#order.take(who.person.id, n, aimed);
		for (const other of this.#open()) send(other, { type: 'edit', ...change });
		this.#saveSoon();
		this.#typed(socket, steps);
		if (Date.now() - this.#checked > CHECK_MS) this.ctx.waitUntil(this.check());
	}

	/** Why a change can't be made, before it is put in order. */
	async #refusal(socket: WebSocket, steps: readonly Step[]): Promise<DraftRefusal | undefined> {
		// The draft is a file and its tests, whatever else a changed app sends.
		const inside = steps.every(
			({ to }) => to[0] === 'tests' || (to[0] === 'file' && to.length > 1)
		);
		if (!inside) return 'bad';
		const taken = this.#open().some((other) => {
			const { person, typed = 0 } = attached(other);
			const { at, typing } = person;
			if (other === socket || !typing || !at || Date.now() - typed > TYPING_MS) return false;
			const field = this.#order!.follow(at);
			return steps.some(({ to }) => within(field, this.#order!.follow(to)));
		});
		if (taken) return 'taken';
		return (await picturesPass(this.env, steps)) ? undefined : 'picture';
	}

	#fits(file: unknown, steps: readonly Step[]): boolean {
		const most = maxFile(this.#about!.kind) + MAX_TESTS;
		this.#bytes += JSON.stringify(steps).length * 3;
		if (this.#bytes <= most) return true;
		this.#bytes = fileBytes(file);
		if (this.#bytes <= most) return true;
		this.#bytes = fileBytes(this.#order!.file);
		return false;
	}

	/** Whoever changes the field they are in has it, until they leave it or stop typing. */
	#typed(socket: WebSocket, steps: readonly Step[]): void {
		const who = attached(socket);
		const { at, typing } = who.person;
		if (!at || !steps.some(({ to }) => within(at, to))) return;
		const person: DraftPerson = { ...who.person, typing: true };
		socket.serializeAttachment({ ...who, person, typed: Date.now() } satisfies Attachment);
		if (!typing) this.#tellPeople();
	}

	#here(socket: WebSocket, { section, at, colour }: DraftToServer & { type: 'here' }): void {
		const { person, account, device, reads } = attached(socket);
		const { id, name, icon } = person;
		const next: Attachment = {
			person: {
				...{ id, name },
				...(icon && { icon }),
				...(section && { section }),
				...(at && { at }),
				...(colour && { colour })
			},
			...{ account, device },
			...(reads && { reads })
		};
		socket.serializeAttachment(next);
		this.#tellPeople();
	}

	#tellPeople(): void {
		const open = this.#open();
		const people = open.map((socket): DraftPerson => {
			const { person } = attached(socket);
			return person.at && this.#order ? { ...person, at: this.#order.follow(person.at) } : person;
		});
		for (const socket of open) send(socket, { type: 'people', people });
	}

	/** Someone published it as it was at `seq`, so what came before that is out. */
	async #published(
		socket: WebSocket,
		{ version, seq }: DraftToServer & { type: 'published' }
	): Promise<void> {
		const { person, account, reads } = attached(socket);
		const about = this.#about;
		if (!about || reads || version <= about.from || seq > this.#order!.seq) return;
		const works = await this.#works(account, about.item);
		if (!works || version > works.newest || !this.#about) return;
		this.#about = { ...this.#about, from: version, published: seq };
		this.#save();
		for (const other of this.#open()) send(other, { type: 'published', version, by: person.name });
	}

	#saveSoon(): void {
		this.#saving ??= setTimeout(() => this.#save(), SAVE_MS) as unknown as number;
	}

	#save(): void {
		clearTimeout(this.#saving);
		this.#saving = null;
		if (!this.#about || !this.#order) return;
		const { storage } = this.ctx;
		const text = JSON.stringify(this.#order.file);
		const parts = Math.max(1, Math.ceil(text.length / PART_CHARS));
		const about = { ...this.#about, seq: this.#order.seq, parts };
		const since = Date.now() - DEVICE_MS;
		this.#heard = Object.fromEntries(Object.entries(this.#heard).filter(([, d]) => d.at > since));
		storage.transactionSync(() => {
			for (let part = 0; part < parts; part++) {
				storage.kv.put(`part:${part}`, text.slice(part * PART_CHARS, (part + 1) * PART_CHARS));
			}
			for (let part = parts; part < this.#about!.parts; part++) storage.kv.delete(`part:${part}`);
			storage.kv.put('about', about);
			storage.kv.put('heard', this.#heard);
		});
		this.#about = about;
	}

	override async webSocketClose(socket: WebSocket, code: number): Promise<void> {
		closeSocket(socket, code === 1005 || code === 1006 ? 1000 : code, 'Bye');
		await this.#left();
	}

	override async webSocketError(): Promise<void> {
		await this.#left();
	}

	async #left(): Promise<void> {
		this.#tellPeople();
		if (this.#open().length || !this.#about || !this.#order) return;
		if (this.#order.seq === this.#about.published) await this.#empty();
		else this.#save();
	}

	async #empty(): Promise<void> {
		clearTimeout(this.#saving);
		this.#saving = null;
		this.#about = this.#order = undefined;
		this.#heard = {};
		await this.ctx.storage.deleteAll();
	}

	/**
	 * Asks again who still works on the item: at once after someone was taken off it or left it,
	 * and now and then while they edit. Whoever doesn't is out, and their device drops its copy.
	 */
	async check(): Promise<void> {
		const about = this.#about;
		if (!about) return;
		this.#checked = Date.now();
		const accounts = new Set(this.#open().map((socket) => attached(socket).account));
		await Promise.all(
			[...accounts].map(async (account) => {
				const [works, suspended] = await Promise.all([
					this.#works(account, about.item),
					isSuspended(this.env, account)
				]);
				for (const socket of this.#open(account)) {
					if (!works) closeSocket(socket, DRAFT_CLOSED.out, 'Not on this item');
					else {
						const who = attached(socket);
						socket.serializeAttachment({ ...who, reads: suspended ? true : undefined });
					}
				}
			})
		);
		await this.#left();
	}

	/** Someone came to the call of the item's people or left it (voice-channel/): they ask who is in it. */
	tellOfCall(): void {
		for (const socket of this.#open()) send(socket, { type: 'call' });
	}

	/** The item was taken down, or its author's account deleted: nothing of the draft stays. */
	async end(): Promise<void> {
		for (const socket of this.#open()) closeSocket(socket, DRAFT_CLOSED.gone, 'Taken down');
		await this.#empty();
	}

	/** What a report of it keeps, for one of the people who work on it. */
	async reported(account: string): Promise<{ name: string; copy: string } | undefined> {
		if (!this.#about || !(await this.#works(account, this.#about.item))) return undefined;
		const draft = await this.contents();
		return draft && { name: String(draft.file.name ?? ''), copy: JSON.stringify(draft) };
	}

	/** The draft as it is now, for its author's own copy of their data. */
	async contents(): Promise<(DraftFile & { from: number }) | undefined> {
		if (!this.#about || !this.#order) return undefined;
		return { ...(this.#order.file as DraftFile), from: this.#about.from };
	}
}
