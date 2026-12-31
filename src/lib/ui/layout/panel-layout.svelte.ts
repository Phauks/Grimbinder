import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import {
	SIDEBAR,
	fitArrangement,
	isUsual,
	keepPanels,
	movePanel,
	panelsIn,
	readArrangement,
	roomToMove,
	spotsFor,
	usualArrangement,
	type Arrangement,
	type PanelId,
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
		if (kept?.version === VERSION) this.#chosen = readArrangement(kept, views);
	}

	readonly shown = $derived.by<Arrangement<V>>(() => {
		if (!this.room) return usualArrangement();
		const now = keepPanels(
			this.#chosen,
			this.#faces.map((face) => face.value)
		);
		return fitArrangement(now, this.room);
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
		return isUsual(this.#chosen);
	}

	spots(panel: PanelId<V>): Spot<V>[] {
		return this.room ? spotsFor(this.shown, panel, this.room) : [];
	}

	/** Moves a panel from what is on the screen now, so what is seen is what is kept. */
	move(panel: PanelId<V>, spot: Spot<V>): void {
		this.#keep(movePanel(this.shown, panel, spot));
	}

	reset(): void {
		this.#keep(usualArrangement());
	}

	face(panel: PanelId<V>): PanelFace<V> | undefined {
		return panel === SIDEBAR ? undefined : this.faces.find((face) => face.value === panel);
	}

	#keep(next: Arrangement<V>): void {
		this.#chosen = next;
		if (this.#key)
			writeStored(this.#key, isUsual(next) ? undefined : { version: VERSION, ...next });
	}
}
