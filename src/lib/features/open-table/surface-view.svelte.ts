/**
 * What part of the open table is in view, and how big: dragged and pinched on a touchscreen,
 * dragged and scrolled with a mouse.
 */
import { PIECE_SIZE, TABLE_SIZE } from '#lib/core/open-table/pieces.ts';

/** How far past the whole table's own size it can be zoomed. */
const CLOSEST = 8;

export class SurfaceView {
	/** The room there is, in CSS pixels. */
	width = $state(0);
	height = $state(0);
	/** The table's place in the middle of the room, and its zoom; none until someone moves it. */
	#own = $state.raw<{ x: number; y: number; scale: number }>();

	/** CSS pixels a unit at which the whole table shows. */
	readonly #whole = $derived(
		Math.min(this.width / TABLE_SIZE.width, this.height / TABLE_SIZE.height) || 0.01
	);
	/** Where it starts: all of it, or on a phone near enough that a token is big enough to press. */
	readonly #start = $derived.by(() => {
		const cover = Math.max(this.width / TABLE_SIZE.width, this.height / TABLE_SIZE.height);
		return Math.max(this.#whole, Math.min(cover, this.#tap / PIECE_SIZE.token.width));
	});
	/** A tap target, in CSS pixels. */
	readonly #tap = 48;

	/** CSS pixels a unit. */
	readonly scale = $derived(this.#own?.scale ?? this.#start);
	readonly #middle = $derived(this.#own ?? { x: TABLE_SIZE.width / 2, y: TABLE_SIZE.height / 2 });
	/** Where the table's top left corner is in the room. */
	readonly left = $derived(this.width / 2 - this.#middle.x * this.scale);
	readonly top = $derived(this.height / 2 - this.#middle.y * this.scale);

	/** The place on the table under a point in the room. */
	at(x: number, y: number): { x: number; y: number } {
		return { x: (x - this.left) / this.scale, y: (y - this.top) / this.scale };
	}

	/** Moves the table by this much of the room. */
	pan(dx: number, dy: number): void {
		const { x, y } = this.#middle;
		this.#place(x - dx / this.scale, y - dy / this.scale, this.scale);
	}

	/** Zooms by `by`, the place under this point staying under it. */
	zoom(by: number, x: number, y: number): void {
		const scale = Math.min(Math.max(this.scale * by, this.#whole), this.#whole * CLOSEST);
		const under = this.at(x, y);
		this.#place(
			under.x - (x - this.width / 2) / scale,
			under.y - (y - this.height / 2) / scale,
			scale
		);
	}

	/** The whole table, as big as fits. */
	fit(): void {
		this.#place(TABLE_SIZE.width / 2, TABLE_SIZE.height / 2, this.#whole);
	}

	/** The middle of the room is always on the table, so it can't be lost. */
	#place(x: number, y: number, scale: number): void {
		const within = (value: number, max: number) => Math.min(Math.max(value, 0), max);
		this.#own = {
			x: within(x, TABLE_SIZE.width),
			y: within(y, TABLE_SIZE.height),
			scale
		};
	}
}
