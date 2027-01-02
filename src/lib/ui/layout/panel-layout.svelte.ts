import { getContext, setContext, type Snippet } from 'svelte';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import {
	PAGE,
	SIDEBAR,
	USUAL_SIZES,
	VIDEOS,
	columnWidths,
	fitArrangement,
	isUsual,
	keepPanels,
	movePanel,
	pageSizes,
	panelsIn,
	placeOf,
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
	type Place,
	type PanelSizes,
	type Side,
	type Spot
} from './arrangement.ts';

/** A view the sidebar has now, as its rail names it. */
export interface PanelFace<V extends string> {
	value: V;
	label: string;
	icon: IconSlot;
	/** Things waiting in it, for its tab while another is in front. */
	count?: number;
	warn?: boolean;
}

/** The call's faces, for a panel of their own (CallBeside). */
export interface VideosPanel {
	label: string;
	icon: IconSlot;
	content: Snippet;
	/** They are to go back under the board. */
	onback: () => void;
}

const VERSION = 2;

/**
 * Where one game screen's panels are (plan M225), remembered on this device only: the
 * Storyteller's screen, a player's and a table game's each have their own. What shows is as much
 * of it as the window has room for, of the views the game has now (no Chat without a call).
 */
export class PanelLayout<V extends string> {
	readonly #key: string | undefined;
	readonly #views: readonly V[];
	readonly #back: (view: V) => void;
	#chosen = $state.raw<Arrangement<V>>(usualArrangement());
	#sizes = $state.raw<PanelSizes>(USUAL_SIZES);
	/** The panels turned to, the last one first: which tab of a place is in front. */
	#turned = $state.raw<readonly PanelId<V>[]>([]);
	/** The screen's width in rem while the sidebar is beside the board; 0 where it isn't. */
	room = $state(0);
	#faces = $state.raw<readonly PanelFace<V>[]>([]);
	/** Whether the screen has room to move any (an upright tablet hasn't). */
	readonly offered = $derived(roomToMove(this.room));
	#shut = $state(false);
	/** The sidebar is closed, down to its tabs, so the board has its room (Trevor, 2027-01-01). */
	get shut(): boolean {
		return this.#shut;
	}
	set shut(shut: boolean) {
		if (shut === this.#shut) return;
		this.#shut = shut;
		this.#keep(this.#chosen);
	}
	#moving = $state(false);
	/** Panels are being moved (PanelMover). */
	get moving(): boolean {
		return this.#moving && this.offered;
	}
	set moving(on: boolean) {
		this.#moving = on;
	}

	/**
	 * `views` can be taken out; without a `key` nothing is remembered. `back` opens the sidebar at
	 * a view put back in it.
	 */
	constructor(key: string | undefined, views: readonly V[], back: (view: V) => void = () => {}) {
		this.#back = back;
		this.#key = key && `grim-games:panels:${key}`;
		this.#views = views;
		const kept = this.#key
			? readStored<{ version?: number; turned?: unknown }>(this.#key)
			: undefined;
		if (kept?.version !== VERSION) return;
		this.#chosen = readArrangement(kept, views);
		this.#sizes = readSizes(kept, views);
		this.#shut = (kept as { shut?: unknown }).shut === true;
		if (Array.isArray(kept.turned)) this.#turned = kept.turned;
	}

	readonly shown = $derived.by<Arrangement<V>>(() => {
		if (!this.room) return usualArrangement();
		const views: PanelId<V>[] = this.#faces.map((face) => face.value);
		const now = keepPanels(this.#chosen, this.#videos ? [...views, VIDEOS] : views);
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

	#videos = $state.raw<VideosPanel>();
	/** The call's faces while they show by the board or in a panel; none on the seats. */
	get videos(): VideosPanel | undefined {
		return this.#videos;
	}

	/** Offers the videos for a panel of their own; returns what takes them away again. */
	offerVideos(videos: VideosPanel): () => void {
		this.#videos = videos;
		return () => {
			if (this.#videos === videos) this.#videos = undefined;
		};
	}

	/** Takes the videos out of their panel, once somewhere else is picked for them. */
	dropVideos(): void {
		if (panelsIn(this.#chosen).includes(VIDEOS))
			this.#keep(movePanel(this.#chosen, VIDEOS, { kind: 'inside' }));
	}

	/** Whether a view is out of the sidebar, or the videos from by the board, in a panel. */
	holds(view: V | typeof VIDEOS): boolean {
		return this.#out.includes(view);
	}

	/** The tab in front of a place. */
	front(place: Place<V>): PanelId<V> {
		return this.#turned.find((panel) => place.includes(panel)) ?? place[0];
	}

	/** Whether a view is out and shows, rather than behind another tab. */
	fronts(view: V): boolean {
		const place = placeOf(this.shown, view);
		return !!place && this.front(place) === view;
	}

	/** Brings a panel's tab to the front of its place. */
	turn(panel: PanelId<V>): void {
		if (this.#turned[0] === panel) return;
		this.#turned = [panel, ...this.#turned.filter((other) => other !== panel)];
		this.#keep(this.#chosen);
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

	#page = $state<V>();
	/**
	 * Gives the column that shows `view`, its own or the sidebar's, a width to read a page at
	 * (a rulebook's, plan M262), apart from the one it has for everything else. Returns what
	 * puts it back.
	 */
	readPage(view: V): () => void {
		this.#page = view;
		return () => {
			if (this.#page === view) this.#page = undefined;
		};
	}

	#showsPage(column: Column<V>): boolean {
		const view = this.#page;
		return view !== undefined && column.flat().includes(this.holds(view) ? view : SIDEBAR);
	}

	/** The sizes the columns have now: as chosen, or a page's width for the one that shows it. */
	readonly #now = $derived.by(() => {
		const column = [...this.shown.left, ...this.shown.right].find((each) => this.#showsPage(each));
		return column ? pageSizes(this.#sizes, column) : this.#sizes;
	});
	readonly #widths = $derived(
		this.room ? columnWidths(this.shown, this.room, this.#now) : undefined
	);

	/** The width in rem of a side's column on the screen; undefined where it is the usual one. */
	width(side: Side, at: number): number | undefined {
		return this.#widths?.[this.#place(side, at)];
	}

	/** How wide a column is now, and can be. */
	limits(side: Side, at: number): { now: number; least: number; most: number } {
		return widthLimits(this.shown, this.#place(side, at), this.room, this.#now);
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
			this.#showsPage(column) ? [[PAGE as V]] : column,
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
		this.#turned = [panel, ...this.#turned.filter((other) => other !== panel)];
		this.#keep(movePanel(this.shown, panel, spot));
		if (panel === VIDEOS && spot.kind === 'inside') this.#videos?.onback();
	}

	/** Closes a panel: a view opens in the sidebar again, the videos go under the board. */
	putBack(panel: PanelId<V>): void {
		this.move(panel, { kind: 'inside' });
		if (panel !== SIDEBAR && panel !== VIDEOS) this.#back(panel);
	}

	reset(): void {
		this.#sizes = USUAL_SIZES;
		this.#turned = [];
		this.#keep(usualArrangement());
	}

	face(panel: PanelId<V>): Omit<PanelFace<V>, 'value'> | undefined {
		if (panel === VIDEOS) return this.#videos;
		return this.faces.find((face) => face.value === panel);
	}

	#keep(next: Arrangement<V>): void {
		this.#chosen = next;
		if (this.#key)
			writeStored(
				this.#key,
				this.usual && !this.#shut
					? undefined
					: {
							version: VERSION,
							...next,
							...this.#sizes,
							turned: this.#turned,
							shut: this.#shut || undefined
						}
			);
	}
}

/** What the videos need of the layout they are in, whichever views it has. */
export type VideosPlace = Pick<PanelLayout<never>, 'offerVideos' | 'dropVideos' | 'holds'>;
const KEY = Symbol('panel-layout');

/** Called by the game's screen, so its board can put the call's faces in a panel. */
export function setVideosPlace(place: () => VideosPlace | undefined): void {
	setContext(KEY, place);
}

/** Called by the board while it is set up; none where panels can't be moved. */
export function videosPlace(): () => VideosPlace | undefined {
	return getContext<(() => VideosPlace | undefined) | undefined>(KEY) ?? (() => undefined);
}
