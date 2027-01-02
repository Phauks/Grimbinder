/**
 * The open table in a room (core/open-table), kept apart from the room: each piece and each line
 * of the log is a stored value of its own, so a move writes and sends only the piece that moved.
 * A device is sent the side of a piece that is up, never what is under it, its own hand alone, and
 * nothing of a piece in a hidden area its person doesn't see into (core/open-table/hidden-areas.ts).
 */
import { runsRoom } from '../src/lib/core/sync/room-storytellers.ts';
import {
	changedTable,
	mayRead,
	readTableAct,
	shownLine,
	type OpenTable,
	type TableChange,
	type TableDeed,
	type TableDone
} from '../src/lib/core/open-table/acts.ts';
import {
	handOf,
	insideOf,
	onTable,
	onTheTable,
	shownPiece,
	TABLE_SIZE,
	type Piece,
	type Size
} from '../src/lib/core/open-table/pieces.ts';
import {
	hidesSomethingFor,
	keptFrom,
	type HiddenArea
} from '../src/lib/core/open-table/hidden-areas.ts';
import { HANDS_KNOWN, isKnown, type Known } from '../src/lib/core/open-table/known.ts';
import { toldAreas, toldHands } from '../src/lib/core/open-table/told.ts';
import { seated, type Seating } from '../src/lib/core/open-table/places.ts';
import {
	cardList,
	CARDS_AT_ONCE,
	type CardsState,
	type ListedCard
} from '../src/lib/core/open-table/card-list.ts';
import { picturesOf, readLoadedTable } from '../src/lib/core/open-table/loaded.ts';
import {
	MAX_BUTTON_WORDS,
	MAX_SAID,
	buttonChange,
	changedButtons,
	readButtonChange,
	readScriptWords,
	type ButtonChange,
	type ScriptButton
} from '../src/lib/core/open-table/script-buttons.ts';
import {
	readScriptChange,
	scriptChange,
	type ScriptFeed
} from '../src/lib/core/open-table/script-change.ts';
import { actAtTable } from '../src/lib/core/open-table/play.ts';
import type { ClientMessage, RoomState } from '../src/lib/core/sync/room.ts';
import { numberedNames } from '../src/lib/core/sync/room-names.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import {
	PICTURE_HELD_STATUS,
	type PictureAnswer,
	type PictureState
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import { readCappedBytes } from '../src/lib/core/sync/request-body.ts';
import { isRoomImageType, splitUpload } from '../src/lib/core/sync/room-images.ts';
import {
	MAX_TABLE_FILE_BYTES,
	MAX_TABLE_PICTURE_BYTES,
	MAX_TABLE_PICTURES,
	MAX_TABLE_PICTURES_BYTES,
	parseRoomTablePath,
	type TableHostMessage,
	type TableMessage,
	type TableScriptMessage,
	type TableServerMessage,
	type ToldAreas,
	type ToldHands
} from '../src/lib/core/sync/room-table.ts';
import { presentMembers, send, sendText, type Attachment } from './room-sockets.ts';

const PREFIX = 'table:';
const HEAD = `${PREFIX}head`;
const PIECE = `${PREFIX}piece:`;
const LINE = `${PREFIX}line:`;
/** Lines are read back in the order they were written. */
const lineKey = (seq: number) => `${LINE}${String(seq).padStart(12, '0')}`;
/** Cloudflare's limit on the keys of one write. */
const KEYS_AT_ONCE = 128;

/** What the table's scripts put out, while they run. */
const BUTTONS = `${PREFIX}buttons`;
/** The list of the game's cards, in parts. */
const CARDS = `${PREFIX}cards:`;
const PICTURE = `${PREFIX}picture:`;
/** Its pictures' names and sizes, kept apart so they are counted and deleted without being read. */
const PICTURES = `${PREFIX}pictures`;

interface Head {
	/** The table these pieces are on (`RoomLobby.table`). */
	id: string;
	seq: number;
	name?: string;
	size?: Size;
	seating?: Seating;
	hidden?: readonly HiddenArea[];
	handsKnown?: Known;
	/** The table's scripts run on the device that runs the room: the turn of `ScriptFeed`. */
	scripts?: number;
	/** That device, by its host key's hash: they end when another one takes the room over. */
	runner?: string;
	/** The list of its cards, in how many parts, and whether the host keeps it closed. */
	cards?: CardParts;
	cardsHidden?: true;
}

interface CardParts {
	list: string;
	parts: number;
}

interface StoredPicture {
	type: string;
	bytes: ArrayBuffer;
}

const NEW_TABLE: OpenTable = { size: TABLE_SIZE, seq: 0, pieces: new Map(), log: [] };

/** A line as it is stored, with the key it is under. */
type Kept = Map<string, string>;

export const isTableMessage = (
	message: ClientMessage
): message is TableMessage | TableScriptMessage | TableHostMessage =>
	message.type.startsWith('table-');

const isScriptMessage = (
	message: TableMessage | TableScriptMessage | TableHostMessage
): message is TableScriptMessage => message.type.startsWith('table-script-');

/** From the platform's own source of chance, as cards are dealt by it. */
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

function parsed(file: Uint8Array): unknown {
	try {
		return JSON.parse(new TextDecoder().decode(file));
	} catch {
		return undefined;
	}
}

/** What of the table this member may see: of a piece in a hand, nothing is sent as one on it. */
function seenBy(table: OpenTable, member: string): (piece: Piece) => boolean {
	const kept = keptFrom(table, member);
	return (piece) => onTheTable(piece) && !kept(piece);
}

/** The scripts' buttons this member may see: none on a piece that is kept from them. */
function buttonsFor(
	buttons: readonly ScriptButton[],
	table: OpenTable,
	member: string
): readonly ScriptButton[] {
	if (!table.hidden?.length) return buttons;
	const kept = keptFrom(table, member);
	return buttons.filter(({ on, x, y }) => {
		const piece = on === undefined ? { x, y } : table.pieces.get(on);
		return !piece || !kept(piece);
	});
}

const handsOf = ({ pieces, handsKnown }: OpenTable): ToldHands =>
	toldHands(pieces.values(), handsKnown);

const sameTold = (some: ToldAreas, others: ToldAreas) =>
	JSON.stringify(some) === JSON.stringify(others);

/** A line of the table's own, which nobody did and nobody can undo. */
function ownLine(did: TableDeed): TableChange {
	const line = { id: crypto.randomUUID(), by: '', at: Date.now(), did };
	return { set: [], gone: [], line: { ...line, before: [], added: [], final: true } };
}

export class RoomTable {
	readonly #ctx: DurableObjectState;
	#id: string | undefined;
	/** Whether what is stored has been looked at since the room woke. */
	#looked = false;
	#table = NEW_TABLE;
	/** Each line's stored key, by the line's id. */
	#lineKeys: Kept = new Map();
	#scripts: number | undefined;
	#runner: string | undefined;
	#buttons: ScriptButton[] = [];
	#cards: CardParts | undefined;
	#cardsHidden = false;

	constructor(ctx: DurableObjectState) {
		this.#ctx = ctx;
	}

	/** What someone at the table does; nothing when the room has no table, or they no name in it. */
	async receive(
		ws: WebSocket,
		who: Attachment,
		message: TableMessage | TableScriptMessage | TableHostMessage,
		room: RoomState
	): Promise<void> {
		const id = room.lobby?.open ? room.lobby.table : undefined;
		if (!id) return;
		if (isScriptMessage(message)) {
			if (who.role !== 'host') return;
			await this.#read(id);
			return this.#fromScripts(ws, id, message, room);
		}
		if (message.type === 'table-cards-show') {
			if (who.role !== 'host' || typeof message.on !== 'boolean') return;
			await this.#read(id);
			return this.#showCards(id, message.on);
		}
		if (message.type === 'table-hands-known') {
			if (who.role !== 'host' || !isKnown(message.known)) return;
			await this.#read(id);
			return this.#handsAre(id, message.known);
		}
		if (who.role !== 'player') return;
		await this.#read(id);
		const by = who.memberId;
		if (message.type === 'table-cards') return this.#tellCards(ws);
		const own = room.members.find((m) => m.memberId === by)?.name;
		if (own) await this.#sit(id, [by]);
		if (message.type === 'table-get') return this.#tellAll(ws, by, id);
		if (!own) return;
		if (message.type === 'table-hold') return this.#hold(ws, by, message);
		if (message.type === 'table-press') return this.#press(by, message);
		const act = readTableAct(message.act, this.#table.size);
		const present = presentMembers(this.#ctx);
		const named = room.members.filter((m) => m.name && present.has(m.memberId));
		const before = this.#table;
		const change =
			act &&
			actAtTable(before, act, {
				member: by,
				name: numberedNames(room, present)[by] ?? own,
				people: named.map((m) => m.memberId),
				id: () => crypto.randomUUID(),
				now: Date.now(),
				random
			});
		// The device showed it done already, so it is told how the table really stands.
		if (!change) return this.#tellAll(ws, by, id);
		const next = changedTable(this.#table, change);
		await this.#store(id, next, change);
		if (change.hidden) this.#tellEveryone(id);
		else this.#tellChange(by, before, next, change);
		const { set, gone } = change;
		if (set.length || gone.length) this.#tellScripts({ type: 'change', by, set, gone });
		// Whoever looked, or took one of those they saw, sees what is in there now.
		if (act.do === 'look' || act.do === 'pick') this.#tellInside(ws, act.id);
	}

	/** Gives each of these people a place, when they have none and there is one. */
	async #sit(id: string, members: readonly string[]): Promise<void> {
		const before = this.#table;
		const present = presentMembers(this.#ctx);
		// Whoever takes a place sees into its hidden areas, so one with something in them is kept.
		const keeps = (who: string) =>
			present.has(who) || hidesSomethingFor(before, who, before.pieces.values());
		const seating = members.reduce(
			(now, member) => seated(now, member, keeps) ?? now,
			before.seating
		);
		if (!seating || seating === before.seating) return;
		this.#table = { ...before, seating };
		this.#tell({ type: 'table-seating', seating });
		if (before.hidden?.length) this.#tellEveryone(id, (who) => members.includes(who));
		await this.#ctx.storage.put(HEAD, this.#head(id, this.#table));
	}

	/* The list of the game's cards (core/open-table/card-list.ts). */

	#cardsState(): CardsState {
		if (!this.#cards) return 'none';
		return this.#cardsHidden ? 'hidden' : { list: this.#cards.list };
	}

	async #showCards(id: string, on: boolean): Promise<void> {
		// Only when it is a change.
		if (!this.#cards || on !== this.#cardsHidden) return;
		this.#cardsHidden = !on;
		await this.#ctx.storage.put(HEAD, this.#head(id, this.#table));
		this.#tell({ type: 'table-cards-are', cards: this.#cardsState() });
	}

	/** Everyone is told that the host chose this, as it may show what is in their hand. */
	async #handsAre(id: string, handsKnown: Known): Promise<void> {
		if (handsKnown === (this.#table.handsKnown ?? HANDS_KNOWN)) return;
		const change = { ...ownLine(`hands-${handsKnown}`), handsKnown };
		await this.#store(id, changedTable(this.#table, change), change);
		this.#tellEveryone(id);
	}

	async #tellCards(ws: WebSocket): Promise<void> {
		const from = this.#cards;
		const of = from?.parts ?? 0;
		for (let part = 0; part < of; part++) {
			const cards = await this.#ctx.storage.get<ListedCard[]>(CARDS + part);
			// Closed, or another table's, since.
			if (!cards || this.#cardsHidden || this.#cards !== from) return;
			send(ws, { type: 'table-cards', part, of, cards });
		}
	}

	/** Tells every device what changed, and those whose hand it changed how that is now. */
	#tellChange(by: string, before: OpenTable, next: OpenTable, change: TableChange): void {
		const were = [...change.gone, ...change.set.map(({ id }) => id)].flatMap(
			(id) => before.pieces.get(id) ?? []
		);
		const hands = new Set([...were, ...change.set].flatMap(({ holder }) => holder ?? []));
		const silent = next.handsKnown === 'nothing';
		const undone = before.log.find(({ id }) => id === change.undone);
		/** One that went into a hand, or out of someone's sight, is gone from the table they see. */
		const pieces = (saw: (piece: Piece) => boolean, sees: (piece: Piece) => boolean) => ({
			set: change.set.filter(sees).map(shownPiece),
			gone: were.filter(saw).flatMap(({ id }) => {
				const now = next.pieces.get(id);
				return now && sees(now) ? [] : [id];
			})
		});
		const message: Extract<TableServerMessage, { type: 'table-change' }> = {
			type: 'table-change',
			seq: next.seq,
			by,
			...pieces(onTheTable, onTheTable),
			...(change.line ? { line: shownLine(change.line) } : {}),
			...(change.undone ? { undone: change.undone } : {}),
			...(change.final ? { final: change.final } : {}),
			...(hands.size && !silent ? { hands: handsOf(next) } : {})
		};
		const text = JSON.stringify(message);
		for (const [socket, member] of this.#devices()) {
			const areas = toldAreas(next, member, next.pieces.values());
			const own = {
				...(hands.has(member) ? { hand: handOf(next.pieces.values(), member) } : {}),
				...(next.hidden?.length ? pieces(seenBy(before, member), seenBy(next, member)) : {}),
				...(sameTold(areas, toldAreas(before, member, before.pieces.values())) ? {} : { areas })
			};
			const line = change.line ?? undone;
			// It is counted, so that the next change isn't taken for one that was missed.
			if (line && !mayRead(line, member))
				send(socket, { type: 'table-change', seq: next.seq, by: '', set: [], gone: [], ...own });
			else if (Object.keys(own).length) send(socket, { ...message, ...own });
			else sendText(socket, text);
			if (next.hidden?.length) this.#tellButtons(socket, member, this.#buttons, before, next);
		}
	}

	/** Tells this device what changed of the scripts' buttons its person may see, when anything did. */
	#tellButtons(
		socket: WebSocket,
		member: string,
		were: readonly ScriptButton[],
		before: OpenTable,
		now: OpenTable
	): void {
		const change = buttonChange(
			buttonsFor(were, before, member),
			buttonsFor(this.#buttons, now, member)
		);
		if (change) send(socket, { type: 'table-buttons', ...change });
	}

	/* The table's own scripts, on the device that runs the room. */

	async #fromScripts(
		ws: WebSocket,
		id: string,
		message: TableScriptMessage,
		room: RoomState
	): Promise<void> {
		if (message.type === 'table-script-start') {
			// Everyone is told before the first hand is sent.
			if (this.#scripts === undefined) {
				const present = presentMembers(this.#ctx);
				const table = this.#table;
				const hands = new Set([...table.pieces.values()].flatMap(({ holder }) => holder ?? []));
				const hides = (who: string) =>
					hands.has(who) || hidesSomethingFor(table, who, table.pieces.values());
				const away = room.members.filter(
					({ memberId }) => !present.has(memberId) && hides(memberId)
				);
				const names = away.flatMap((m) => m.name ?? []);
				if (away.length)
					return send(ws, { type: 'table-script', feed: { type: 'waiting', names } });
				this.#runner = room.hostKeyHash;
				await this.#noteScripts(id, 'scripts-on');
			}
			const who = ws.deserializeAttachment() as Extract<Attachment, { role: 'host' }>;
			ws.serializeAttachment({ ...who, scripts: true } satisfies Attachment);
			return this.#startTurn(id);
		}
		if (this.#scripts === undefined) return;
		switch (message.type) {
			case 'table-script-stop':
				return this.#stopScripts(id);
			case 'table-script-change': {
				// Made to a table that has been sent anew since.
				if (message.turn !== this.#scripts) return;
				const before = this.#table;
				const read = readScriptChange(message.change, before.size);
				const people = new Set(room.members.map((m) => m.memberId));
				const change = read && scriptChange(before, read, people);
				if (!change) return this.#startTurn(id);
				const next = changedTable(before, change);
				await this.#store(id, next, change);
				this.#tellChange('', before, next, change);
				if (Number.isInteger(message.n))
					this.#tellScripts({ type: 'done', n: message.n as number });
				return;
			}
			case 'table-script-say': {
				const words = readScriptWords(message.words, MAX_SAID);
				if (!words) return;
				const loud = message.loud === true ? { loud: true as const } : {};
				return this.#tell(
					{ type: 'table-said', words, ...loud },
					(who) => message.to === undefined || who === message.to
				);
			}
			case 'table-script-buttons':
				return this.#changeButtons(readButtonChange(message));
		}
	}

	async #stopScripts(id: string): Promise<void> {
		this.#scripts = undefined;
		for (const socket of this.#ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role === 'host' && who.scripts)
				socket.serializeAttachment({ ...who, scripts: undefined } satisfies Attachment);
		}
		await this.#noteScripts(id, 'scripts-off');
		await this.#changeButtons({ set: [], gone: [], all: true });
	}

	/** Writes in everyone's log that the scripts began or stopped: they are sent every hand. */
	async #noteScripts(id: string, did: 'scripts-on' | 'scripts-off'): Promise<void> {
		const change = ownLine(did);
		const before = this.#table;
		const next = changedTable(before, change);
		await this.#store(id, next, change);
		this.#tellChange('', before, next, change);
	}

	/** Sends the scripts the table as it is, after which what they made of an older one is void. */
	async #startTurn(id: string): Promise<void> {
		const turn = (this.#scripts ?? 0) + 1;
		this.#scripts = turn;
		await this.#ctx.storage.put(HEAD, this.#head(id, this.#table));
		this.#tellScripts({ type: 'all', turn, pieces: [...this.#table.pieces.values()] });
	}

	async #changeButtons(change: ButtonChange): Promise<void> {
		if (!this.#buttons.length && !change.set.length) return;
		const before = this.#buttons;
		this.#buttons = changedButtons(before, change);
		if (!this.#table.hidden?.length) this.#tell({ type: 'table-buttons', ...change });
		else
			for (const [socket, member] of this.#devices())
				this.#tellButtons(socket, member, before, this.#table, this.#table);
		await this.#ctx.storage.put(BUTTONS, this.#buttons);
	}

	#press(by: string, { id, text }: Extract<TableMessage, { type: 'table-press' }>): void {
		const button = buttonsFor(this.#buttons, this.#table, by).find((b) => b.id === id);
		if (!button || button.kind === 'label') return;
		const typed = button.kind === 'input' ? readScriptWords(text, MAX_BUTTON_WORDS) : undefined;
		this.#tellScripts({
			type: 'press',
			by,
			id: button.id,
			...(typed === undefined ? {} : { text: typed })
		});
	}

	/** To the connection that started them alone: a host's device that runs none is sent nothing. */
	#tellScripts(feed: ScriptFeed): void {
		if (this.#scripts === undefined) return;
		for (const socket of this.#ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role === 'host' && who.scripts) send(socket, { type: 'table-script', feed });
		}
	}

	#tellInside(ws: WebSocket, id: string): void {
		const piece = this.#table.pieces.get(id);
		const pieces = piece ? insideOf(piece) : [];
		send(ws, { type: 'table-inside', id, rev: piece?.rev ?? 0, pieces });
	}

	/** The room is this now: the pieces of any other table go, and scripts of a host it had before. */
	async follow({ lobby, hostKeyHash }: RoomState): Promise<void> {
		const id = lobby?.table;
		await this.#read(id);
		if (id && this.#scripts !== undefined && this.#runner !== hostKeyHash)
			await this.#stopScripts(id);
	}

	async #clear(): Promise<void> {
		this.#table = NEW_TABLE;
		this.#lineKeys = new Map();
		this.#scripts = undefined;
		this.#buttons = [];
		this.#cards = undefined;
		this.#cardsHidden = false;
		await this.#clearPieces();
		await this.#dropPictures(() => true);
	}

	async #clearPieces(): Promise<void> {
		const [pieces, lines, cards] = await Promise.all(
			[PIECE, LINE, CARDS].map((prefix) => this.#ctx.storage.list({ prefix }))
		);
		await this.#delete([HEAD, BUTTONS, ...pieces.keys(), ...lines.keys(), ...cards.keys()]);
	}

	async #dropPictures(drop: (hash: string) => boolean): Promise<void> {
		const kept = (await this.#ctx.storage.get<Record<string, number>>(PICTURES)) ?? {};
		const gone = Object.keys(kept).filter(drop);
		if (!gone.length) return;
		for (const hash of gone) delete kept[hash];
		await this.#ctx.storage.put(PICTURES, kept);
		await this.#delete(gone.map((hash) => PICTURE + hash));
	}

	/**
	 * A table opened from a file, over HTTP (core/sync/room-table.ts): anyone in the room loads its
	 * pictures, and the device that runs the room puts them and then its pieces there.
	 */
	async request(
		request: Request,
		room: RoomState | undefined,
		touch: () => Promise<void>,
		checked: (bytes: ArrayBuffer, hash: string) => Promise<PictureState>
	): Promise<Response | undefined> {
		const path = parseRoomTablePath(new URL(request.url).pathname);
		if (!path) return undefined;
		const refuse = (status: number, why: string) => new Response(why, { status });
		const id = room?.lobby?.open ? room.lobby.table : undefined;
		if (!room || !id) return refuse(404, 'No such table');
		if (path.hash && request.method === 'GET') {
			const picture = await this.picture(path.hash);
			// Checked as it is sent too, as an admin may have said no to it since it came.
			const state = picture && (await checked(picture.bytes, path.hash));
			// One that is only held may be allowed yet; one removed is not to stay here either.
			if (state === 'removed') await this.#dropPictures((hash) => hash === path.hash);
			if (!picture || state !== 'fine') return refuse(404, 'No such picture');
			return new Response(picture.bytes, {
				headers: {
					'Content-Type': picture.type,
					// Its address names its bytes, so it never changes; an hour, so a removed one goes.
					'Cache-Control': 'private, max-age=3600',
					'X-Content-Type-Options': 'nosniff'
				}
			});
		}
		if (request.method !== 'PUT') return refuse(405, 'Method not allowed');
		const most = path.hash ? MAX_TABLE_PICTURE_BYTES : MAX_TABLE_FILE_BYTES;
		const body = await readCappedBytes(request, most + 130);
		if (!body) return refuse(413, 'Too large');
		const upload = splitUpload(body);
		if (!upload) return refuse(400, 'Bad request');
		if (!runsRoom(room, await sha256Hex(upload.key)))
			return refuse(403, 'Not the device that runs the room');
		if (upload.image.length > most) return refuse(413, 'Too large');
		await touch();
		if (path.hash)
			return this.#keepPicture(
				path.hash,
				upload.image,
				request.headers.get('Content-Type'),
				checked
			);
		const named = room.members.filter((m) => m.name).map((m) => m.memberId);
		return this.#open(id, upload.image, named);
	}

	/** One of the table's pictures, whatever is thought of it. */
	picture(hash: string): Promise<StoredPicture | undefined> {
		return this.#ctx.storage.get<StoredPicture>(PICTURE + hash);
	}

	async #keepPicture(
		hash: string,
		image: Uint8Array,
		type: string | null,
		checked: (bytes: ArrayBuffer, hash: string) => Promise<PictureState>
	): Promise<Response> {
		if (!isRoomImageType(type)) return new Response('Not a picture', { status: 415 });
		if ((await sha256Hex(image)) !== hash) return new Response('Wrong hash', { status: 400 });
		const bytes = image.slice().buffer;
		const state = await checked(bytes, hash);
		if (state !== 'fine')
			return Response.json({ state } satisfies PictureAnswer, { status: PICTURE_HELD_STATUS });
		const kept = (await this.#ctx.storage.get<Record<string, number>>(PICTURES)) ?? {};
		const others = Object.entries(kept).filter(([other]) => other !== hash);
		const used = others.reduce((sum, [, size]) => sum + size, 0);
		if (others.length >= MAX_TABLE_PICTURES || used + image.length > MAX_TABLE_PICTURES_BYTES)
			return new Response('The table is full', { status: 507 });
		await this.#ctx.storage.put({
			[PICTURE + hash]: { type, bytes } satisfies StoredPicture,
			[PICTURES]: { ...kept, [hash]: image.length }
		});
		return new Response(null, { status: 204 });
	}

	/** Puts a file's table in place of what was on this one, for everyone at once. */
	async #open(id: string, file: Uint8Array, named: readonly string[]): Promise<Response> {
		const loaded = readLoadedTable(parsed(file), () => crypto.randomUUID());
		if (!loaded) return new Response('Not a table', { status: 422 });
		await this.#read(id);
		const { name, size, pieces, seating, hidden, handsKnown } = loaded;
		this.#table = {
			...(name ? { name } : {}),
			size,
			...(seating ? { seating } : {}),
			...(hidden ? { hidden } : {}),
			...(handsKnown ? { handsKnown } : {}),
			seq: this.#table.seq + 1,
			pieces: new Map(pieces.map((piece) => [piece.id, piece])),
			log: []
		};
		this.#lineKeys = new Map();
		// Another table's scripts have no place at this one.
		this.#scripts = undefined;
		this.#buttons = [];
		const cards = cardList(pieces);
		const parts = Array.from(
			{ length: Math.ceil(cards.length / CARDS_AT_ONCE) },
			(_, part): [string, unknown] => [
				CARDS + part,
				cards.slice(part * CARDS_AT_ONCE, (part + 1) * CARDS_AT_ONCE)
			]
		);
		this.#cards = parts.length ? { list: crypto.randomUUID(), parts: parts.length } : undefined;
		this.#cardsHidden = false;
		await this.#clearPieces();
		await this.#put([
			...parts,
			...pieces.map((piece): [string, unknown] => [PIECE + piece.id, piece]),
			[HEAD, this.#head(id, this.#table)]
		]);
		const shown = picturesOf(pieces);
		await this.#dropPictures((hash) => !shown.has(hash));
		// Only people who are here: someone who left has no claim on a place at a new table.
		const present = presentMembers(this.#ctx);
		await this.#sit(
			id,
			named.filter((member) => present.has(member))
		);
		this.#tellEveryone(id);
		return new Response(null, { status: 204 });
	}

	#head(id: string, { seq, name, size, seating, hidden, handsKnown }: OpenTable): Head {
		return {
			id,
			seq,
			...(name ? { name } : {}),
			...(size === TABLE_SIZE ? {} : { size }),
			...(seating ? { seating } : {}),
			...(hidden?.length ? { hidden } : {}),
			...(handsKnown ? { handsKnown } : {}),
			...(this.#scripts === undefined ? {} : { scripts: this.#scripts, runner: this.#runner }),
			...(this.#cards ? { cards: this.#cards } : {}),
			...(this.#cardsHidden ? { cardsHidden: true as const } : {})
		};
	}

	/** Reads the table once after the room wakes; the pieces of an earlier table go. */
	async #read(id: string | undefined): Promise<void> {
		if (this.#looked && this.#id === id) return;
		const head = await this.#ctx.storage.get<Head>(HEAD);
		this.#looked = true;
		this.#id = id;
		if (!head) return;
		if (head.id !== id) return this.#clear();
		this.#scripts = head.scripts;
		this.#runner = head.runner;
		this.#cards = head.cards;
		this.#cardsHidden = !!head.cardsHidden;
		this.#buttons = (await this.#ctx.storage.get<ScriptButton[]>(BUTTONS)) ?? [];
		const pieces = await this.#ctx.storage.list<Piece>({ prefix: PIECE });
		const lines = await this.#ctx.storage.list<TableDone>({ prefix: LINE });
		this.#lineKeys = new Map([...lines].map(([key, line]) => [line.id, key]));
		this.#table = {
			...(head.name ? { name: head.name } : {}),
			size: head.size ?? TABLE_SIZE,
			...(head.seating ? { seating: head.seating } : {}),
			...(head.hidden ? { hidden: head.hidden } : {}),
			...(head.handsKnown ? { handsKnown: head.handsKnown } : {}),
			seq: head.seq,
			pieces: new Map([...pieces.values()].map((piece) => [piece.id, piece])),
			log: [...lines.values()]
		};
	}

	async #store(id: string, next: OpenTable, { set, gone, final }: TableChange): Promise<void> {
		const entries: Record<string, unknown> = { [HEAD]: this.#head(id, next) };
		for (const piece of set) entries[PIECE + piece.id] = piece;
		const lines: Kept = new Map();
		for (const line of next.log) {
			const known = this.#lineKeys.get(line.id);
			const key = known ?? lineKey(next.seq);
			lines.set(line.id, key);
			if (!known || final?.includes(line.id)) entries[key] = line;
		}
		const old = [...this.#lineKeys].filter(([line]) => !lines.has(line)).map(([, key]) => key);
		// Kept in memory first: another message may be read while this one is being stored.
		this.#table = next;
		this.#lineKeys = lines;
		await Promise.all([
			this.#put(Object.entries(entries)),
			this.#delete([...gone.map((piece) => PIECE + piece), ...old])
		]);
	}

	async #put(entries: [string, unknown][]): Promise<void> {
		for (let i = 0; i < entries.length; i += KEYS_AT_ONCE)
			await this.#ctx.storage.put(Object.fromEntries(entries.slice(i, i + KEYS_AT_ONCE)));
	}

	async #delete(keys: string[]): Promise<void> {
		for (let i = 0; i < keys.length; i += KEYS_AT_ONCE)
			await this.#ctx.storage.delete(keys.slice(i, i + KEYS_AT_ONCE));
	}

	/** Every device of a player at the table, with whose it is. */
	#devices(): [WebSocket, string][] {
		return this.#ctx.getWebSockets().flatMap((socket): [WebSocket, string][] => {
			const who = socket.deserializeAttachment() as Attachment | null;
			return who?.role === 'player' ? [[socket, who.memberId]] : [];
		});
	}

	/** Sends these people, or everyone, the whole table as they may see it. */
	#tellEveryone(table: string, hears: (member: string) => boolean = () => true): void {
		for (const [socket, member] of this.#devices())
			if (hears(member)) this.#tellAll(socket, member, table);
	}

	#tellAll(ws: WebSocket, member: string, table: string): void {
		const { seq, name, size, seating, hidden, handsKnown, pieces, log } = this.#table;
		const areas = toldAreas(this.#table, member, pieces.values());
		const buttons = buttonsFor(this.#buttons, this.#table, member);
		send(ws, {
			type: 'table-all',
			table,
			seq,
			...(name ? { name } : {}),
			size,
			...(seating ? { seating } : {}),
			...(hidden?.length ? { hidden } : {}),
			pieces: [...pieces.values()].filter(seenBy(this.#table, member)).map(shownPiece),
			log: log.filter((line) => mayRead(line, member)).map(shownLine),
			handsKnown: handsKnown ?? HANDS_KNOWN,
			hands: handsOf(this.#table),
			...(Object.keys(areas).length ? { areas } : {}),
			hand: handOf(pieces.values(), member),
			...(buttons.length ? { buttons: [...buttons] } : {}),
			...(this.#scripts === undefined ? {} : { scripts: true as const }),
			cards: this.#cardsState()
		});
	}

	/** Passes on where a piece is while it is held, to everyone but who holds it. */
	#hold(ws: WebSocket, by: string, message: Extract<TableMessage, { type: 'table-hold' }>): void {
		const { id, x, y } = message;
		const piece = typeof id === 'string' ? this.#table.pieces.get(id) : undefined;
		if (!piece || !onTheTable(piece) || piece.locked || !Number.isFinite(x) || !Number.isFinite(y))
			return;
		const at = onTable(x as number, y as number, this.#table.size);
		if (keptFrom(this.#table, by)(piece)) return;
		// Nobody hears where it is over a hidden area they don't see into, or as it comes out of one.
		const sees = (member: string) => {
			const kept = keptFrom(this.#table, member);
			return !kept(piece) && !kept(at);
		};
		this.#tell(
			{ type: 'table-hold', by, id: piece.id, ...at },
			(member, socket) => socket !== ws && sees(member)
		);
	}

	#tell(
		message: TableServerMessage,
		hears: (member: string, socket: WebSocket) => boolean = () => true
	): void {
		const text = JSON.stringify(message);
		for (const [socket, member] of this.#devices())
			if (hears(member, socket)) sendText(socket, text);
	}
}
