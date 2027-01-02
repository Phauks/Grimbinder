/**
 * The open table in a room (core/open-table), kept apart from the room: each piece and each line
 * of the log is a stored value of its own, so a move writes and sends only the piece that moved.
 * A device is sent the side of a piece that is up, never what is under it, and its own hand alone.
 */
import { runsRoom } from '../src/lib/core/sync/room-storytellers.ts';
import {
	changedTable,
	readTableAct,
	shownLine,
	type OpenTable,
	type TableChange,
	type TableDone
} from '../src/lib/core/open-table/acts.ts';
import {
	handOf,
	insideOf,
	onTable,
	shownPiece,
	TABLE_SIZE,
	type Piece,
	type Size
} from '../src/lib/core/open-table/pieces.ts';
import {
	cardList,
	CARDS_AT_ONCE,
	type CardsState,
	type ListedCard
} from '../src/lib/core/open-table/card-list.ts';
import {
	readPicturesCame,
	withoutPicture,
	withPicturesCame
} from '../src/lib/core/open-table/late-pictures.ts';
import { picturesOf, readLoadedTable } from '../src/lib/core/open-table/loaded.ts';
import {
	MAX_BUTTON_WORDS,
	MAX_SAID,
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
import { keyedChange } from '../src/lib/core/open-table/keyed-change.ts';
import {
	changedScreens,
	pressedPart,
	pressValue,
	readScreenChange,
	screensFor,
	type ScreenChange,
	type TableScreen
} from '../src/lib/core/open-table/screens.ts';
import { actAtTable } from '../src/lib/core/open-table/play.ts';
import type { ClientMessage, RoomState } from '../src/lib/core/sync/room.ts';
import { numberedNames } from '../src/lib/core/sync/room-names.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import {
	PICTURE_HELD_STATUS,
	type PictureAnswer,
	type PictureState
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import { atMost } from '../src/lib/core/sync/at-most.ts';
import { readCappedBytes } from '../src/lib/core/sync/request-body.ts';
import { isRoomImageType, splitUpload } from '../src/lib/core/sync/room-images.ts';
import {
	MAX_TABLE_FILE_BYTES,
	MAX_TABLE_PICTURE_BYTES,
	MAX_TABLE_PICTURES,
	MAX_TABLE_PICTURES_BYTES,
	parseRoomTablePath,
	type HandCounts,
	type TableHostMessage,
	type TableMessage,
	type TableScriptMessage,
	type TableServerMessage
} from '../src/lib/core/sync/room-table.ts';
import { SeenFine } from './pictures/seen-fine.ts';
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
/** And each of its screens, with who may see what of it. */
const SCREEN = `${PREFIX}screen:`;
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

type PictureCheck = (bytes: ArrayBuffer, hash: string) => Promise<PictureState>;

interface StoredPicture {
	type: string;
	bytes: ArrayBuffer;
}

const NEW_TABLE: OpenTable = { size: TABLE_SIZE, seq: 0, pieces: new Map(), log: [] };

/** What something of the table is now, with a picture more or less; none when it stays as it is. */
type Painted = <T extends object>(from: T) => T | undefined;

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

const onTheTable = (piece: Piece) => piece.holder === undefined;

function handCounts(table: OpenTable): HandCounts {
	const counts: HandCounts = {};
	for (const { holder } of table.pieces.values())
		if (holder !== undefined) counts[holder] = (counts[holder] ?? 0) + 1;
	return counts;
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
	#screens: TableScreen[] = [];
	readonly #seen = new SeenFine();
	/** The checker looks at one after another and has little memory, so only a few wait there. */
	readonly #checks = atMost(3);
	/** Pictures of this table the check said no to. */
	readonly #refused = new Set<string>();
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
		if (who.role !== 'player') return;
		await this.#read(id);
		const by = who.memberId;
		if (message.type === 'table-get') return this.#tellAll(ws, by, id);
		if (message.type === 'table-cards') return this.#tellCards(ws);
		const own = room.members.find((m) => m.memberId === by)?.name;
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
		this.#tellChange(by, before, next, change);
		const { set, gone } = change;
		if (set.length || gone.length) this.#tellScripts({ type: 'change', by, set, gone });
		// Whoever looked, or took one of those they saw, sees what is in there now.
		if (act.do === 'look' || act.do === 'pick') this.#tellInside(ws, act.id);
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
		// One that went into a hand is gone from the table, and nobody hears of one in a hand.
		const gone = were.filter(onTheTable).filter(({ id }) => {
			const now = next.pieces.get(id);
			return !now || !onTheTable(now);
		});
		const message: TableServerMessage = {
			type: 'table-change',
			seq: next.seq,
			by,
			set: change.set.filter(onTheTable).map(shownPiece),
			gone: gone.map(({ id }) => id),
			...(change.line ? { line: shownLine(change.line) } : {}),
			...(change.undone ? { undone: change.undone } : {}),
			...(change.final ? { final: change.final } : {}),
			...(hands.size ? { hands: handCounts(next) } : {})
		};
		const text = JSON.stringify(message);
		for (const socket of this.#ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role !== 'player') continue;
			if (hands.has(who.memberId))
				send(socket, { ...message, hand: handOf(next.pieces.values(), who.memberId) });
			else sendText(socket, text);
		}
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
				const hands = handCounts(this.#table);
				const away = room.members.filter((m) => hands[m.memberId] && !present.has(m.memberId));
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
			case 'table-script-screens':
				return this.#changeScreens(readScreenChange(message));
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
		await this.#changeScreens({ set: [], gone: [], all: true });
	}

	/** Writes in everyone's log that the scripts began or stopped: they are sent every hand. */
	async #noteScripts(id: string, did: 'scripts-on' | 'scripts-off'): Promise<void> {
		const own = { id: crypto.randomUUID(), by: '', at: Date.now() };
		const line = { ...own, did, before: [], added: [], final: true as const };
		const change: TableChange = { set: [], gone: [], line };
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
		this.#buttons = changedButtons(this.#buttons, change);
		this.#tell({ type: 'table-buttons', ...change });
		await this.#ctx.storage.put(BUTTONS, this.#buttons);
	}

	/** Each person is sent what changed of what they may see, and never that there is more. */
	async #changeScreens(change: ScreenChange): Promise<void> {
		const before = this.#screens;
		if (!before.length && !change.set.length) return;
		const now = changedScreens(before, change);
		this.#screens = now;
		for (const socket of this.#ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role !== 'player') continue;
			const own = keyedChange(screensFor(before, who.memberId), screensFor(now, who.memberId));
			if (own) send(socket, { type: 'table-screens', ...own });
		}
		const { set = [], gone = [] } = keyedChange(before, now) ?? {};
		await Promise.all([
			this.#put(set.map((screen) => [SCREEN + screen.id, screen])),
			this.#delete(gone.map((id) => SCREEN + id))
		]);
	}

	#press(by: string, { id, text }: Extract<TableMessage, { type: 'table-press' }>): void {
		const part = pressedPart(screensFor(this.#screens, by), id);
		const value = part && pressValue(part, text);
		if (value !== undefined)
			return this.#tellScripts({ type: 'press', by, id: String(id), text: value });
		const button = this.#buttons.find((b) => b.id === id);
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
		this.#screens = [];
		this.#cards = undefined;
		this.#cardsHidden = false;
		await this.#clearPieces();
		this.#seen.clear();
		this.#refused.clear();
		await this.#dropPictures(() => true);
	}

	async #clearPieces(): Promise<void> {
		const kept = await Promise.all(
			[PIECE, LINE, SCREEN, CARDS].map((prefix) => this.#ctx.storage.list({ prefix }))
		);
		await this.#delete([HEAD, BUTTONS, ...kept.flatMap((some) => [...some.keys()])]);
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
		checked: PictureCheck
	): Promise<Response | undefined> {
		const path = parseRoomTablePath(new URL(request.url).pathname);
		if (!path) return undefined;
		const refuse = (status: number, why: string) => new Response(why, { status });
		const id = room?.lobby?.open ? room.lobby.table : undefined;
		if (!room || !id) return refuse(404, 'No such table');
		if (path.hash && request.method === 'GET') {
			const picture = await this.#picture(path.hash);
			// Checked as it is sent too, as an admin may have said no to it since it came.
			const state = picture && (await this.#state(path.hash, checked));
			// One that is only held may be allowed yet; one removed is not to stay here either.
			if (state === 'removed') await this.#refuse(path.hash);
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
		return path.came ? this.#picturesCame(id, upload.image) : this.#open(id, upload.image);
	}

	/** One of the table's pictures, whatever is thought of it, for an admin about to hide it. */
	pictureToHide(hash: string): Promise<StoredPicture | undefined> {
		this.#seen.askAlways(hash);
		return this.#picture(hash);
	}

	#picture(hash: string): Promise<StoredPicture | undefined> {
		return this.#ctx.storage.get<StoredPicture>(PICTURE + hash);
	}

	/** Read from the store at its turn, so the pictures that wait don't fill the room's memory. */
	#state(hash: string, checked: PictureCheck): Promise<PictureState> {
		const ask = async () => {
			const picture = await this.#picture(hash);
			return picture ? checked(picture.bytes, hash) : 'held';
		};
		return this.#seen.state(hash, () => this.#checks(ask));
	}

	/**
	 * Takes it at once and has it checked after, so the table doesn't wait for a hundred checks.
	 * Nobody is sent it before then, as `request` waits for its check too.
	 */
	async #keepPicture(
		hash: string,
		image: Uint8Array,
		type: string | null,
		checked: PictureCheck
	): Promise<Response> {
		if (!isRoomImageType(type)) return new Response('Not a picture', { status: 415 });
		if ((await sha256Hex(image)) !== hash) return new Response('Wrong hash', { status: 400 });
		if (this.#refused.has(hash))
			return Response.json({ state: 'held' } satisfies PictureAnswer, {
				status: PICTURE_HELD_STATUS
			});
		const kept = (await this.#ctx.storage.get<Record<string, number>>(PICTURES)) ?? {};
		const others = Object.entries(kept).filter(([other]) => other !== hash);
		const used = others.reduce((sum, [, size]) => sum + size, 0);
		if (others.length >= MAX_TABLE_PICTURES || used + image.length > MAX_TABLE_PICTURES_BYTES)
			return new Response('The table is full', { status: 507 });
		const picture: StoredPicture = { type, bytes: image.slice().buffer };
		await this.#ctx.storage.put({
			[PICTURE + hash]: picture,
			[PICTURES]: { ...kept, [hash]: image.length }
		});
		this.#ctx.waitUntil(this.#checkKept(hash, checked));
		return new Response(null, { status: 204 });
	}

	async #checkKept(hash: string, checked: PictureCheck): Promise<void> {
		const state = await this.#state(hash, checked);
		// It may have gone with its table while it waited.
		if (state !== 'fine' && (await this.#picture(hash))) await this.#refuse(hash);
	}

	/** Takes a picture off the table: its pieces show their words instead. */
	async #refuse(hash: string): Promise<void> {
		this.#refused.add(hash);
		await this.#dropPictures((other) => other === hash);
		const without: Painted = (from) => withoutPicture(from, hash);
		await this.#paintCards(without);
		await this.#paint(without);
	}

	/** Puts the pictures that came on the pieces that wait for them. */
	async #picturesCame(id: string, file: Uint8Array): Promise<Response> {
		const came = readPicturesCame(parsed(file));
		if (!came) return new Response('No pictures', { status: 422 });
		await this.#read(id);
		const pictures = new Map(
			[...came.pictures].map(([name, picture]) => [
				name,
				picture && !this.#refused.has(picture.file) ? picture : undefined
			])
		);
		const withThem: Painted = (from) => withPicturesCame(from, pictures);
		await this.#paint(withThem);
		// The list of cards is long, and read by few while the table loads, so it is done once.
		if (came.last && this.#cards) {
			await this.#paintCards(withThem);
			this.#cards = { ...this.#cards, list: crypto.randomUUID() };
			await this.#ctx.storage.put(HEAD, this.#head(id, this.#table));
			this.#tell({ type: 'table-cards-are', cards: this.#cardsState() });
		}
		return new Response(null, { status: 204 });
	}

	async #paintCards(painted: Painted): Promise<void> {
		const cards = await this.#ctx.storage.list<ListedCard[]>({ prefix: CARDS });
		await this.#put([...cards].map(([key, part]) => [key, part.map((c) => painted(c) ?? c)]));
	}

	/** The pieces as they are now, and those an undo would bring back. */
	async #paint(painted: Painted): Promise<void> {
		const before = this.#table;
		const set = [...before.pieces.values()].flatMap((piece) => painted(piece) ?? []);
		const lines = new Map(
			before.log.flatMap((line) => painted(line) ?? []).map((line) => [line.id, line])
		);
		if (this.#id === undefined || !(set.length || lines.size)) return;
		const change: TableChange = { set, gone: [] };
		const next = changedTable(
			{ ...before, log: before.log.map((line) => lines.get(line.id) ?? line) },
			change
		);
		await this.#store(this.#id, next, change, lines);
		// Nobody hears that the hidden side of a piece changed, only which one they see did.
		const look = (piece: Piece) => JSON.stringify(shownPiece(piece));
		const seen = set.filter(
			(piece) => !onTheTable(piece) || look(piece) !== look(before.pieces.get(piece.id)!)
		);
		this.#tellChange('', before, next, { set: seen, gone: [] });
		this.#tellScripts({ type: 'change', by: '', set, gone: [] });
	}

	/** Puts a file's table in place of what was on this one, for everyone at once. */
	async #open(id: string, file: Uint8Array): Promise<Response> {
		const loaded = readLoadedTable(parsed(file), () => crypto.randomUUID());
		if (!loaded) return new Response('Not a table', { status: 422 });
		await this.#read(id);
		const { name, size } = loaded;
		const pieces = loaded.pieces.map((piece) =>
			[...this.#refused].reduce((rest, hash) => withoutPicture(rest, hash) ?? rest, piece)
		);
		this.#table = {
			...(name ? { name } : {}),
			size,
			seq: this.#table.seq + 1,
			pieces: new Map(pieces.map((piece) => [piece.id, piece])),
			log: []
		};
		this.#lineKeys = new Map();
		// Another table's scripts have no place at this one.
		this.#scripts = undefined;
		this.#buttons = [];
		this.#screens = [];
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
		for (const socket of this.#ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role === 'player') this.#tellAll(socket, who.memberId, id);
		}
		return new Response(null, { status: 204 });
	}

	#head(id: string, { seq, name, size }: OpenTable): Head {
		return {
			id,
			seq,
			...(name ? { name } : {}),
			...(size === TABLE_SIZE ? {} : { size }),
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
		const screens = await this.#ctx.storage.list<TableScreen>({ prefix: SCREEN });
		this.#screens = [...screens.values()];
		const pieces = await this.#ctx.storage.list<Piece>({ prefix: PIECE });
		const lines = await this.#ctx.storage.list<TableDone>({ prefix: LINE });
		this.#lineKeys = new Map([...lines].map(([key, line]) => [line.id, key]));
		this.#table = {
			...(head.name ? { name: head.name } : {}),
			size: head.size ?? TABLE_SIZE,
			seq: head.seq,
			pieces: new Map([...pieces.values()].map((piece) => [piece.id, piece])),
			log: [...lines.values()]
		};
	}

	/** `rewritten` are lines that were there before and are no longer the same. */
	async #store(
		id: string,
		next: OpenTable,
		{ set, gone, final }: TableChange,
		rewritten: ReadonlyMap<string, TableDone> = new Map()
	): Promise<void> {
		const entries: Record<string, unknown> = { [HEAD]: this.#head(id, next) };
		for (const piece of set) entries[PIECE + piece.id] = piece;
		const lines: Kept = new Map();
		for (const line of next.log) {
			const known = this.#lineKeys.get(line.id);
			const key = known ?? lineKey(next.seq);
			lines.set(line.id, key);
			if (!known || final?.includes(line.id) || rewritten.has(line.id)) entries[key] = line;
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

	#tellAll(ws: WebSocket, member: string, table: string): void {
		const { seq, name, size, pieces, log } = this.#table;
		const screens = screensFor(this.#screens, member);
		send(ws, {
			type: 'table-all',
			table,
			seq,
			...(name ? { name } : {}),
			size,
			pieces: [...pieces.values()].filter(onTheTable).map(shownPiece),
			log: log.map(shownLine),
			hands: handCounts(this.#table),
			hand: handOf(pieces.values(), member),
			...(this.#buttons.length ? { buttons: this.#buttons } : {}),
			...(screens.length ? { screens } : {}),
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
		this.#tell(
			{
				type: 'table-hold',
				by,
				id: piece.id,
				...onTable(x as number, y as number, this.#table.size)
			},
			(_member, socket) => socket !== ws
		);
	}

	#tell(
		message: TableServerMessage,
		hears: (member: string, socket: WebSocket) => boolean = () => true
	): void {
		const text = JSON.stringify(message);
		for (const socket of this.#ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role === 'player' && hears(who.memberId, socket)) sendText(socket, text);
		}
	}
}
