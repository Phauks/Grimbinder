/**
 * What part of the open table is in view, and how big: dragged and pinched on a touchscreen,
 * dragged and scrolled with a mouse.
 */
import { MediaQuery } from 'svelte/reactivity';
import type { Area } from '#lib/core/open-table/busy-area.ts';
import { PIECE_SIZE, TABLE_SIZE, type Size } from '#lib/core/open-table/pieces.ts';

const touch = new MediaQuery('(pointer: coarse)', false);

/**
 * CSS pixels a unit at which the table is laid out, whatever its zoom: that is a transform of the
 * whole, so a pinch or a drag measures and places none of its pieces anew.
 */
export const DRAWN = 6;
/** How long after the last move or zoom it has come to rest. */
const REST_MS = 150;

/** How far past the whole table's own size it can be zoomed. */
const CLOSEST = 8;

export class SurfaceView {
	/** Where the table is drawn, for a piece dragged onto it from outside. */
	element = $state.raw<HTMLElement>();
	/** How big the table is, in its own units. */
	table = $state.raw<Size>(TABLE_SIZE);
	/** The part of it that it opens with in view; all of it when none is given. */
	#opens = $state.raw<Area>();
	/** The room there is, in CSS pixels. */
	width = $state(0);
	height = $state(0);
	/**
	 * The table's place in the middle of the room, and its zoom; none until someone moves it.
	 * Without a zoom of its own all of it shows, also once its room is another size.
	 */
	#own = $state.raw<{ x: number; y: number; scale?: number }>();

	/** CSS pixels a unit at which the whole table shows. */
	readonly #whole = $derived(
		Math.min(this.width / this.table.width, this.height / this.table.height) || 0.01
	);
	/** Where it starts: all of it or the part most pieces are on, or on a touchscreen near enough to press a token. */
	readonly #start = $derived.by(() => {
		const { width, height } = this.#opens ?? this.table;
		const fits = Math.min(this.width / width, this.height / height) || this.#whole;
		if (!touch.current) return fits;
		const cover = Math.max(this.width / width, this.height / height);
		return Math.max(fits, Math.min(cover, this.#tap / PIECE_SIZE.token.width));
	});
	/** A tap target, in CSS pixels. */
	readonly #tap = 48;

	/** Near enough to read a card, however big the table is. */
	readonly #closest = $derived(
		CLOSEST * Math.min(this.width / TABLE_SIZE.width, this.height / TABLE_SIZE.height)
	);
	/** CSS pixels a unit. */
	readonly scale = $derived(this.#own ? Math.max(this.#own.scale ?? 0, this.#whole) : this.#start);
	readonly #middle = $derived(
		this.#own ?? this.#opens ?? { x: this.table.width / 2, y: this.table.height / 2 }
	);
	/** It is being moved or zoomed now. */
	moving = $state(false);
	#stopped: ReturnType<typeof setTimeout> | undefined;
	#rested = $state(1);
	/** The zoom it last came to rest at, for what keeps its size on the screen whatever that is. */
	readonly restScale = $derived(this.moving ? this.#rested : this.scale);
	/** Where the table's top left corner is in the room. */
	readonly left = $derived(this.width / 2 - this.#middle.x * this.scale);
	readonly top = $derived(this.height / 2 - this.#middle.y * this.scale);

	/** Another table, or this one grown: it opens anew when it isn't the size it was. */
	show(table: Size, opens: Area | undefined): void {
		if (table.width !== this.table.width || table.height !== this.table.height)
			this.#own = undefined;
		this.table = table;
		this.#opens = opens;
	}

	/** The place on the table under a point in the room. */
	at(x: number, y: number): { x: number; y: number } {
		return { x: (x - this.left) / this.scale, y: (y - this.top) / this.scale };
	}

	/** The place under a point of the screen, or none past the edge of the table's room. */
	under(clientX: number, clientY: number): { x: number; y: number } | undefined {
		const box = this.element?.getBoundingClientRect();
		if (!box || clientX < box.left || clientX > box.right) return undefined;
		if (clientY < box.top || clientY > box.bottom) return undefined;
		return this.at(clientX - box.left, clientY - box.top);
	}

	/** Moves the table by this much of the room. */
	pan(dx: number, dy: number): void {
		const { x, y } = this.#middle;
		this.#place(x - dx / this.scale, y - dy / this.scale, this.scale);
	}

	/** Zooms by `by`, the place under this point staying under it. */
	zoom(by: number, x: number, y: number): void {
		const scale = Math.min(Math.max(this.scale * by, this.#whole), this.#closest);
		const under = this.at(x, y);
		this.#place(
			under.x - (x - this.width / 2) / scale,
			under.y - (y - this.height / 2) / scale,
			scale
		);
	}

	/** The whole table, as big as fits. */
	fit(): void {
		this.#place(this.table.width / 2, this.table.height / 2, this.#whole);
	}

	/** The middle of the room is always on the table, so it can't be lost. */
	#place(x: number, y: number, scale: number): void {
		if (!this.moving) {
			this.#rested = this.scale;
			this.moving = true;
		}
		clearTimeout(this.#stopped);
		this.#stopped = setTimeout(() => (this.moving = false), REST_MS);
		const within = (value: number, max: number) => Math.min(Math.max(value, 0), max);
		this.#own = {
			x: within(x, this.table.width),
			y: within(y, this.table.height),
			...(scale > this.#whole ? { scale } : {})
		};
	}
}
