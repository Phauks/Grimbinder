/**
 * The room's open table on this device (core/open-table): what the room says is on it, and what
 * this person does there. A move shows here at once and goes to the room, whose answer is what
 * stands; when the room turned it down, it sends the whole table again.
 */
import {
	MAX_LOG,
	type SettledDie,
	type TableAct,
	type TableLine
} from '#lib/core/open-table/acts.ts';
import { busyArea, type Area } from '#lib/core/open-table/busy-area.ts';
import {
	TABLE_SIZE,
	type OwnPiece,
	type ShownPiece,
	type Size
} from '#lib/core/open-table/pieces.ts';
import type { TableBook } from '#lib/core/open-table/books.ts';
import type { Seating } from '#lib/core/open-table/places.ts';
import type { CardsState, ListedCard } from '#lib/core/open-table/card-list.ts';
import { changedButtons, type ScriptButton } from '#lib/core/open-table/script-buttons.ts';
import { changedScreens, type TableScreen } from '#lib/core/open-table/screens.ts';
import type { HandCounts, TableServerMessage } from '#lib/core/sync/room-table.ts';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';

/** How often the others are told where a piece is while it is dragged. */
const HOLD_EVERY_MS = 150;
/** How long someone's name stays marked after they did something. */
const ACTING_MS = 2_000;

/** A piece someone else is holding, and where. */
interface Held {
	by: string;
	x: number;
	y: number;
}

/** Something the table's scripts said. */
export interface TableSaid {
	id: number;
	words: string;
	at: number;
}

/** Never changed in place: each change makes the next one. */
const asMap = (pieces: Iterable<ShownPiece>): Map<string, ShownPiece> =>
	new Map([...pieces].map((piece) => [piece.id, piece]));

export class TableLink {
	/** Every piece by its id; none while the room hasn't said. */
	pieces = $state.raw<ReadonlyMap<string, ShownPiece>>();
	/** How big it is, and what it was opened from, when it was. */
	size = $state.raw<Size>(TABLE_SIZE);
	name = $state<string>();
	/** The part of it to open with in view, as its pieces lay when it came. */
	opens = $state.raw<Area>();
	/** Where people sit, on a table with places for them. */
	seating = $state.raw<Seating>();
	/** The oldest line first. */
	log = $state.raw<readonly TableLine[]>([]);
	held = $state.raw<Readonly<Record<string, Held>>>({});
	/** This person's own hand, and how many everyone has in theirs. */
	hand = $state.raw<readonly OwnPiece[]>([]);
	hands = $state.raw<HandCounts>({});
	/** What they saw on looking inside a pile or a bag, until they are done looking. */
	inside = $state.raw<{ id: string; rev: number; pieces: readonly OwnPiece[] }>();
	/** What the scripts of an imported table put out, and what they said, the oldest first. */
	buttons = $state.raw<readonly ScriptButton[]>([]);
	said = $state.raw<readonly TableSaid[]>([]);
	/** The game's own screens, as far as this person may see them. */
	screens = $state.raw<readonly TableScreen[]>([]);
	/** Whether this table has a list of its cards to read, and the list once it was asked for. */
	cardsState = $state<CardsState>('none');
	cards = $state.raw<readonly ListedCard[]>();
	/** The game's rulebooks. */
	books = $state.raw<readonly TableBook[]>([]);
	/** They run now, so the host's device is sent every hand. */
	scripts = $state(false);
	/** Hears what they say that nobody is to miss. */
	onSaid: ((words: string) => void) | undefined;
	/** Hears that what this person just did had no room on the table. */
	onFull: (() => void) | undefined;
	/** Who did something just now, by member id. */
	acting = $state<string>();
	/** The parts of that list that have come so far. */
	#parts: ListedCard[][] | undefined;
	#seq = 0;
	#saidCount = 0;
	#heldAt = 0;
	#quiet: ReturnType<typeof setTimeout> | undefined;
	/** The dice this person rolled, and which roll it was, until they have come to lie. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing is drawn from it
	readonly #rolled = new Map<string, number>();
	readonly #player: RoomPlayer;

	constructor(player: RoomPlayer) {
		this.#player = player;
		player.onTable = (message) => this.#receive(message);
	}

	/** Asks the room for the whole table: on coming to it, and each time the connection is back. */
	load(): void {
		this.#player.send({ type: 'table-get' });
	}

	/** Asks for the list of the game's cards, once for each table. */
	readCards(): void {
		if (typeof this.cardsState === 'string' || this.#parts) return;
		if (this.#player.send({ type: 'table-cards' })) this.#parts = [];
	}

	#cardsAre(now: CardsState): void {
		const before = this.cardsState;
		const same = typeof now === 'object' && typeof before === 'object' && now.list === before.list;
		this.cardsState = now;
		if (same && this.cards) return;
		// Another file's cards, closed now, or an answer that was lost with the connection.
		this.#parts = this.cards = undefined;
	}

	stop(): void {
		clearTimeout(this.#quiet);
		this.#player.onTable = undefined;
	}

	/** False when this device is cut off from the room, so nothing was done. */
	act(act: TableAct): boolean {
		if (!this.#player.send({ type: 'table-act', act })) return false;
		const piece = act.do === 'move' ? this.pieces?.get(act.id) : undefined;
		if (act.do === 'move' && piece) {
			const top = Math.max(...[...this.pieces!.values()].map((p) => p.z));
			const moved = { ...piece, x: act.x, y: act.y, z: top + 1 };
			this.pieces = asMap(this.pieces!.values()).set(act.id, moved);
		}
		return true;
	}

	/**
	 * Tells the room where the dice this person rolled came to lie. Every device works out the same
	 * throw, so only one has to.
	 */
	settle(landed: ReadonlyMap<string, { x: number; y: number }>): void {
		const dice = [...landed].flatMap(([id, at]): SettledDie[] => {
			const rolls = this.#rolled.get(id);
			this.#rolled.delete(id);
			return rolls === undefined ? [] : [{ id, rolls, ...at }];
		});
		if (dice.length) this.act({ do: 'settle', dice });
	}

	/** Shows the others where a piece this person drags is now. */
	hold(id: string, x: number, y: number): void {
		const now = Date.now();
		if (now - this.#heldAt < HOLD_EVERY_MS) return;
		this.#heldAt = now;
		this.#player.send({ type: 'table-hold', id, x, y });
	}

	/** Presses a button of the table's scripts or a part of a screen, with what it is set to. */
	press(id: string, text?: string): void {
		this.#player.send({ type: 'table-press', id, ...(text === undefined ? {} : { text }) });
	}

	#receive(message: TableServerMessage): void {
		if (message.type === 'table-all') {
			this.#seq = message.seq;
			const { name, size } = message;
			const same = name === this.name && size.width === this.size.width;
			if (!this.pieces || !same || size.height !== this.size.height)
				this.opens = busyArea(message.pieces, size);
			this.pieces = asMap(message.pieces);
			this.size = size;
			this.name = name;
			this.seating = message.seating;
			this.log = message.log;
			this.hand = message.hand;
			this.hands = message.hands;
			this.held = {};
			this.buttons = message.buttons ?? [];
			this.screens = message.screens ?? [];
			this.scripts = !!message.scripts;
			this.#cardsAre(message.cards);
			this.books = message.books;
			// What was seen inside may be out of date now.
			this.inside = undefined;
			if (message.full) this.onFull?.();
			return;
		}
		if (message.type === 'table-inside') {
			const { id, rev, pieces } = message;
			this.inside = pieces.length ? { id, rev, pieces } : undefined;
			return;
		}
		if (message.type === 'table-seating') {
			this.seating = message.seating;
			return;
		}
		if (message.type === 'table-cards-are') {
			this.#cardsAre(message.cards);
			return;
		}
		if (message.type === 'table-books') {
			this.books = message.books;
			return;
		}
		if (message.type === 'table-cards') {
			if (!this.#parts || message.part !== this.#parts.length) return;
			this.#parts.push(message.cards);
			if (this.#parts.length === message.of) this.cards = this.#parts.flat();
			return;
		}
		if (message.type === 'table-buttons') {
			this.buttons = changedButtons(this.buttons, message);
			return;
		}
		if (message.type === 'table-screens') {
			this.screens = changedScreens(this.screens, message);
			return;
		}
		if (message.type === 'table-said') {
			const { words, loud } = message;
			const said = { id: ++this.#saidCount, words, at: Date.now() };
			this.said = [...this.said, said].slice(-MAX_LOG);
			if (loud) this.onSaid?.(words);
			return;
		}
		if (message.type === 'table-hold') {
			const { id, by, x, y } = message;
			this.held = { ...this.held, [id]: { by, x, y } };
			this.#mark(by);
			return;
		}
		// One sent before the whole table was, or one after a change this device never got.
		if (!this.pieces || message.seq <= this.#seq) return;
		if (message.seq !== this.#seq + 1) return this.load();
		this.#seq = message.seq;
		const pieces = asMap(this.pieces.values());
		const held = { ...this.held };
		for (const id of message.gone) {
			pieces.delete(id);
			delete held[id];
		}
		const mine = message.by === this.#player.view?.me.memberId;
		for (const piece of message.set) {
			const rolls = piece.die?.rolls ?? 0;
			if (mine && !piece.die?.big && rolls > (pieces.get(piece.id)?.die?.rolls ?? 0))
				this.#rolled.set(piece.id, rolls);
			pieces.set(piece.id, piece);
			delete held[piece.id];
		}
		this.pieces = pieces;
		this.held = held;
		if (message.hands) this.hands = message.hands;
		if (message.hand) this.hand = message.hand;
		const kept = this.log
			.filter((line) => line.id !== message.undone)
			.map((line) => (message.final?.includes(line.id) ? { ...line, final: true as const } : line));
		this.log = message.line ? [...kept, message.line].slice(-MAX_LOG) : kept;
		const did = message.line?.did;
		if (did === 'scripts-on' || did === 'scripts-off') this.scripts = did === 'scripts-on';
		this.#mark(message.by);
	}

	#mark(by: string): void {
		this.acting = by;
		clearTimeout(this.#quiet);
		this.#quiet = setTimeout(() => (this.acting = undefined), ACTING_MS);
	}
}
