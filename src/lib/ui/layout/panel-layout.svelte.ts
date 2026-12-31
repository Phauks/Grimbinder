import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import {
	SIDEBAR,
	USUAL_SIZES,
	columnWidths,
	fitArrangement,
	isUsual,
	keepPanels,
	movePanel,
	panelsIn,
	readArrangement,
	readSizes,
	resizeColumn,
	splitColumn,
	roomToMove,
	spotsFor,
	topShare,
	usualArrangement,
	widthLimits,
	type Arrangement,
	type Column,
	type PanelId,
	type PanelSizes,
	type Side,
	type Spot
} from './arrangement.ts';

/** A view the sidebar has now, as its rail names it. */
export interface PanelFace<V extends string> {
	value: V;
	label: string;
	icon: IconSlot;
}

const VERSION = 1;

/**
 * Where one game screen's panels are (plan M225), remembered on this device only: the
 * Storyteller's screen, a player's and a table game's each have their own. What shows is as much
 * of it as the window has room for, of the views the game has now (no Chat without a call).
 */
export class PanelLayout<V extends string> {
	readonly #key: string | undefined;
	readonly #views: readonly V[];
	#chosen = $state.raw<Arrangement<V>>(usualArrangement());
	#sizes = $state.raw<PanelSizes>(USUAL_SIZES);
	/** The screen's width in rem while the sidebar is beside the board; 0 where it isn't. */
	room = $state(0);
	#faces = $state.raw<readonly PanelFace<V>[]>([]);
	/** Whether the screen has room to move any (an upright tablet hasn't). */
	readonly offered = $derived(roomToMove(this.room));
	#moving = $state(false);
	/** Panels are being moved (PanelMover). */
	get moving(): boolean {
		return this.#moving && this.offered;
	}
	set moving(on: boolean) {
		this.#moving = on;
	}

	/** `views` can be taken out; without a `key` nothing is remembered. */
	constructor(key: string | undefined, views: readonly V[]) {
		this.#key = key && `grim-games:panels:${key}`;
		this.#views = views;
		const kept = this.#key ? readStored<{ version?: number }>(this.#key) : undefined;
		if (kept?.version !== VERSION) return;
		this.#chosen = readArrangement(kept, views);
		this.#sizes = readSizes(kept, views);
	}

	readonly shown = $derived.by<Arrangement<V>>(() => {
		if (!this.room) return usualArrangement();
		const now = keepPanels(
			this.#chosen,
			this.#faces.map((face) => face.value)
		);
		return fitArrangement(now, this.room, this.#sizes);
	});
	readonly #out = $derived(panelsIn(this.shown));

	/** The views that can be moved, in the sidebar's rail or out of it, in the rail's order. */
	get faces(): readonly PanelFace<V>[] {
		return this.#faces;
	}

	/** Tells which of them the game has now; the same again changes nothing. */
	offer(faces: readonly PanelFace<V>[]): void {
		if (JSON.stringify(faces) !== JSON.stringify(this.#faces)) this.#faces = faces;
	}

	/** Whether a view is out of the sidebar, in a place of its own. */
	holds(view: V): boolean {
		return this.#out.includes(view);
	}

	/** Whether a view may be taken out at all: one that turns the board to its own use stays in. */
	movable(view: V): boolean {
		return this.#views.includes(view);
	}

	get usual(): boolean {
		return isUsual(this.#chosen) && !this.#resized;
	}

	get #resized(): boolean {
		return [this.#sizes.widths, this.#sizes.shares].some((sizes) => Object.keys(sizes).length);
	}

	readonly #widths = $derived(
		this.room ? columnWidths(this.shown, this.room, this.#sizes) : undefined
	);

	/** The width in rem of a side's column on the screen; undefined where it is the usual one. */
	width(side: Side, at: number): number | undefined {
		return this.#widths?.[this.#place(side, at)];
	}

	/** How wide a column is now, and can be. */
	limits(side: Side, at: number): { now: number; least: number; most: number } {
		return widthLimits(this.shown, this.#place(side, at), this.room, this.#sizes);
	}

	#place(side: Side, at: number): number {
		return side === 'left' ? at : this.shown.left.length + at;
	}

	/** The top panel's share of a shared column's height. */
	share(column: Column<V>): number {
		return topShare(column, this.#sizes);
	}

	/** Makes a column as wide as `width` rem, or as its limits let it; the usual width without. */
	resize(side: Side, at: number, width: number | undefined): void {
		const { least, most } = this.limits(side, at);
		const column = this.shown[side][at];
		this.#sizes = resizeColumn(
			this.#sizes,
			column,
			width === undefined ? undefined : Math.min(most, Math.max(least, width))
		);
	}

	/** Gives a shared column's top panel `share` of its height; half of it without. */
	split(column: Column<V>, share: number | undefined): void {
		this.#sizes = splitColumn(this.#sizes, column, share);
	}

	/** Remembers the sizes, once an edge is let go of rather than at every step. */
	keepSizes(): void {
		this.#keep(this.#chosen);
	}

	spots(panel: PanelId<V>): Spot<V>[] {
		return this.room ? spotsFor(this.shown, panel, this.room, this.#sizes) : [];
	}

	/** Moves a panel from what is on the screen now, so what is seen is what is kept. */
	move(panel: PanelId<V>, spot: Spot<V>): void {
		this.#keep(movePanel(this.shown, panel, spot));
	}

	reset(): void {
		this.#sizes = USUAL_SIZES;
		this.#keep(usualArrangement());
	}

	face(panel: PanelId<V>): PanelFace<V> | undefined {
		return panel === SIDEBAR ? undefined : this.faces.find((face) => face.value === panel);
	}

	#keep(next: Arrangement<V>): void {
		this.#chosen = next;
		if (this.#key)
			writeStored(
				this.#key,
				this.usual ? undefined : { version: VERSION, ...next, ...this.#sizes }
			);
	}
}
