/**
 * Arranging the room map in Seating (plan M105, Trevor 2026-12-18: "each is just a pre-set
 * seat on a location, or a blocker like a table"): seat spots and blockers are added from the
 * Room map tools, dragged where they are in the room, and tapped to pick them for the tools.
 * A picked box or round blocker has a handle at each corner to stretch it and a knob to turn
 * it; a drawn one has a handle on each corner. Draw makes a new outline corner by corner.
 * Turns and drawn edges snap to `ANGLE_STEP`, so right angles and 30° and 45° are exact.
 *
 * Outside Seating, a couch (the spots that share a name) or a blocker held on the board can be
 * dragged too (Trevor, 2026-12-25: "a chair of couch is moved for some purpose mid-game").
 *
 * Only where things are drawn changes; the seating order never does. Part of `SeatArranging`,
 * so it reads the same board and saves through the same `SeatTable`.
 */
import { hold } from '#lib/ui/hold.ts';
import { toPx } from '#lib/features/board/board-geometry.ts';
import {
	addBlocker,
	addDrawn,
	addSpot,
	blockerCorners,
	closeOutline,
	mapUnit,
	moveBlocker,
	moveCorner,
	moveGroup,
	moveSpot,
	nameBlocker,
	nameSpot,
	removeFromMap,
	snapFrom,
	snapTurn,
	spotGroups,
	spotSeat,
	stretchBlocker,
	turnBlocker,
	type Blocker,
	type BlockerShape,
	type MapPoint,
	type RoomMap,
	type SeatSpot
} from '#lib/ui/seating/room-map.ts';
import { withMap, type SeatLayout, type SeatPoint } from '#lib/ui/seating/seat-layout.ts';
import type { ArrangeContext } from './seat-arranging.svelte.ts';

/** Pointer movement, in pixels, before a press counts as a drag. */
const DRAG_SLOP = 6;

/** What a press on the map holds. */
export type MapGrip =
	| { kind: 'blocker'; id: string }
	| { kind: 'spot'; id: string }
	/** Every spot with this name. */
	| { kind: 'group'; id: string }
	| { kind: 'stretch'; id: string; cx: -1 | 1; cy: -1 | 1 }
	| { kind: 'corner'; id: string; index: number }
	| { kind: 'turn'; id: string };

interface MapDrag {
	grip: MapGrip;
	pointerId: number;
	/** From the pointer to what is dragged, so it does not jump under a finger. */
	offset: SeatPoint;
	at: SeatPoint;
	moved: boolean;
	/**
	 * The board's size when the drag began: what the drag is drawn against, read once, as
	 * the board's own layout is drawn from `shown` (reading it there again would loop).
	 */
	board: { width: number; height: number };
}

export class MapArranging {
	/** The spot or blocker the tools work on: the one last tapped or added. */
	picked = $state<string | undefined>();
	drag = $state<MapDrag | undefined>();
	/** A new outline's corners so far, in % of the board, while drawing one. */
	drawing = $state<MapPoint[] | undefined>();
	/** Where the next corner would go, while a finger is down drawing. */
	pending = $state<MapPoint | undefined>();
	#pressedAt = { x: 0, y: 0 };
	/** A press outside Seating, which becomes a drag once it is a hold. */
	#pressed: { drag: MapDrag; target: Element } | undefined;
	#context: () => ArrangeContext;

	constructor(context: () => ArrangeContext) {
		this.#context = context;
	}

	get map(): RoomMap {
		return this.#context().layout.map;
	}

	/** The map as drawn now: what is being dragged follows the finger. */
	shown(layout: SeatLayout): SeatLayout {
		const drag = this.drag;
		if (!drag?.moved) return layout;
		return { ...layout, map: this.#dragged(layout.map, drag) };
	}

	#dragged(map: RoomMap, drag: MapDrag): RoomMap {
		const { grip, at, board } = drag;
		switch (grip.kind) {
			case 'spot':
				return moveSpot(map, grip.id, at);
			case 'group': {
				const from = groupAt(map, grip.id);
				return from ? moveGroup(map, grip.id, { x: at.x - from.x, y: at.y - from.y }) : map;
			}
			case 'blocker':
				return moveBlocker(map, grip.id, at);
			case 'stretch':
				return stretchBlocker(map, grip.id, grip, at, board);
			case 'corner':
				return moveCorner(map, grip.id, grip.index, at, board);
			case 'turn': {
				const blocker = map.blockers.find((b) => b.id === grip.id);
				if (!blocker) return map;
				const c = toPx(blocker.at, board);
				const p = toPx(at, board);
				// The knob sits above the middle: straight up is no turn.
				const degrees = (Math.atan2(p.x - c.x, c.y - p.y) * 180) / Math.PI;
				return turnBlocker(map, grip.id, degrees);
			}
		}
	}

	/** The picked spot, while it is on the map. */
	get spot(): SeatSpot | undefined {
		return this.map.spots.find((s) => s.id === this.picked);
	}

	/** The picked blocker, while it is on the map. */
	get blocker(): Blocker | undefined {
		return this.map.blockers.find((b) => b.id === this.picked);
	}

	#save(map: RoomMap, dragged?: MapGrip) {
		const { table, layout, seating } = this.#context();
		table.setLayout(withMap(layout, map, seating), dragged);
	}

	/** Adds a spot for the lowest seat with none, in the middle of the board, picked. */
	addSpot() {
		this.stopDrawing();
		const map = addSpot(this.map, { x: 50, y: 50 });
		this.#save(map);
		this.picked = map.spots.at(-1)?.id;
	}

	/** Adds a box blocker in the middle of the board, picked. */
	addBlocker() {
		this.stopDrawing();
		const map = addBlocker(this.map, 'box');
		this.#save(map);
		this.picked = map.blockers.at(-1)?.id;
	}

	/** Spot `id` is for seat `seat`; a spot that seat had takes this one's old seat. */
	setSeat(seat: number) {
		if (this.spot) this.#save(spotSeat(this.map, this.spot.id, seat));
	}

	setTurn(degrees: number) {
		if (this.blocker) this.#save(turnBlocker(this.map, this.blocker.id, degrees));
	}

	/**
	 * A blocker's shape: a box and a round shape swap freely; a drawn outline becomes its
	 * bounding box, and a box or round shape becomes an outline of its own four corners.
	 */
	setShape(shape: BlockerShape) {
		const blocker = this.blocker;
		if (!blocker || blocker.shape === shape) return;
		const next: Blocker =
			shape === 'drawn'
				? {
						...blocker,
						shape,
						corners: [
							{ x: -blocker.width / 2, y: -blocker.depth / 2 },
							{ x: blocker.width / 2, y: -blocker.depth / 2 },
							{ x: blocker.width / 2, y: blocker.depth / 2 },
							{ x: -blocker.width / 2, y: blocker.depth / 2 }
						]
					}
				: { ...blocker, shape, corners: undefined };
		if (next.corners === undefined) delete next.corners;
		this.#save({
			...this.map,
			blockers: this.map.blockers.map((b) => (b.id === blocker.id ? next : b))
		});
	}

	rename(name: string) {
		const id = this.picked;
		if (!id) return;
		const isSpot = this.map.spots.some((s) => s.id === id);
		this.#save(isSpot ? nameSpot(this.map, id, name) : nameBlocker(this.map, id, name));
	}

	/** Takes the picked spot or blocker away; a seat on that spot stays where it was drawn. */
	remove() {
		if (!this.picked) return;
		this.#save(removeFromMap(this.map, this.picked));
		this.picked = undefined;
	}

	/** Seating is over: nothing is picked or drawn. */
	reset() {
		this.picked = undefined;
		this.drag = undefined;
		this.#pressed = undefined;
		this.stopDrawing();
	}

	// ── Drawing an outline ─────────────────────────────────────────────────────

	/** Starts a new outline: each tap on the board is a corner. */
	startDrawing() {
		this.picked = undefined;
		this.drawing = [];
		this.pending = undefined;
	}

	stopDrawing() {
		this.drawing = undefined;
		this.pending = undefined;
	}

	/** Takes the last corner back. */
	undoCorner() {
		if (this.drawing?.length) this.drawing = this.drawing.slice(0, -1);
	}

	/** Makes the outline drawn so far a blocker, picked, once it has three corners. */
	finishDrawing() {
		const corners = this.drawing;
		if (!corners || corners.length < 3) return;
		const { board } = this.#context();
		const map = addDrawn(this.map, closeOutline(corners, board), board);
		this.stopDrawing();
		this.#save(map);
		this.picked = map.blockers.at(-1)?.id;
	}

	/** Where a corner pressed at `p` goes: its edge from the corner before snapped. */
	#snapped(p: MapPoint): MapPoint {
		const before = this.drawing?.at(-1);
		return before ? snapFrom(before, p, this.#context().board) : p;
	}

	/** Whether `p` is on the first corner, which closes the outline. */
	#onFirst(p: MapPoint): boolean {
		const first = this.drawing?.[0];
		if (!first || (this.drawing?.length ?? 0) < 3) return false;
		const { board, size } = this.#context();
		const a = toPx(first, board);
		const b = toPx(p, board);
		return Math.hypot(a.x - b.x, a.y - b.y) <= Math.max(size / 3, 22);
	}

	drawDown(event: PointerEvent) {
		const { element } = this.#context();
		if (!this.drawing || !element) return;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		this.pending = this.#snapped(this.#boardPoint(event, element));
	}

	drawMove(event: PointerEvent) {
		const { element } = this.#context();
		if (!this.drawing || !element || this.pending === undefined) return;
		this.pending = this.#snapped(this.#boardPoint(event, element));
	}

	/** A corner goes where the finger lets go; on the first corner, the outline is done. */
	drawUp(event: PointerEvent) {
		const { element } = this.#context();
		if (!this.drawing || !element) return;
		const p = this.#boardPoint(event, element);
		this.pending = undefined;
		if (this.#onFirst(p)) this.finishDrawing();
		else this.drawing = [...this.drawing, this.#snapped(p)];
	}

	// ── Dragging ───────────────────────────────────────────────────────────────

	#boardPoint(event: PointerEvent, element: HTMLElement): SeatPoint {
		const rect = element.getBoundingClientRect();
		return {
			x: ((event.clientX - rect.left) / rect.width) * 100,
			y: ((event.clientY - rect.top) / rect.height) * 100
		};
	}

	/** Where a grip is now, in % of the board. */
	#gripAt(grip: MapGrip): SeatPoint | undefined {
		const { board } = this.#context();
		if (grip.kind === 'spot') return this.map.spots.find((s) => s.id === grip.id)?.at;
		if (grip.kind === 'group') return groupAt(this.map, grip.id);
		const blocker = this.map.blockers.find((b) => b.id === grip.id);
		if (!blocker) return undefined;
		if (grip.kind === 'blocker') return blocker.at;
		if (grip.kind === 'corner') return blockerCorners(blocker, board)[grip.index];
		return gripPoint(blocker, grip, board);
	}

	dragStart(event: PointerEvent, grip: MapGrip) {
		const drag = this.#grab(event, grip);
		if (!drag) return;
		event.stopPropagation();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		this.drag = drag;
	}

	/** The drag a press on `grip` starts, not under way yet. */
	#grab(event: PointerEvent, grip: MapGrip): MapDrag | undefined {
		const { element, board } = this.#context();
		if (this.drag || !element || this.drawing) return undefined;
		const at = this.#gripAt(grip);
		if (!at) return undefined;
		const p = this.#boardPoint(event, element);
		this.#pressedAt = { x: event.clientX, y: event.clientY };
		return {
			grip,
			pointerId: event.pointerId,
			offset: { x: at.x - p.x, y: at.y - p.y },
			at,
			moved: false,
			board: { width: board.width, height: board.height }
		};
	}

	/** The pointer has gone far enough from where it went down to be a drag. */
	#wandered(event: PointerEvent): boolean {
		const { x, y } = this.#pressedAt;
		return Math.hypot(event.clientX - x, event.clientY - y) >= DRAG_SLOP;
	}

	/** What was pressed is held: dragging moves it. */
	#held() {
		const pressed = this.#pressed;
		this.#pressed = undefined;
		if (!pressed || this.drag) return;
		try {
			pressed.target.setPointerCapture(pressed.drag.pointerId);
		} catch {
			// The pointer is already up: nothing to drag.
			return;
		}
		this.drag = pressed.drag;
	}

	/** Each thing's attachment outside Seating, kept so a redrawn one keeps its press. */
	#holds: Record<string, (node: Element) => () => void> = {};

	/**
	 * A couch or blocker on the board outside Seating: held, or with the pane's Seats open at
	 * once, it is dragged, as a seat is.
	 */
	holding(grip: MapGrip) {
		return (this.#holds[`${grip.kind} ${grip.id}`] ??= (node) => this.#attach(node, grip));
	}

	#attach(node: Element, grip: MapGrip) {
		const on = node as HTMLElement;
		const stopHold = hold(() => this.#held())(on);
		const down = (event: PointerEvent) => {
			if (event.button !== 0) return;
			const drag = this.#grab(event, grip);
			this.#pressed = drag && { drag, target: node };
		};
		const move = (event: PointerEvent) => {
			const loose = this.#context().loose && this.#pressed?.drag.pointerId === event.pointerId;
			if (loose && this.#wandered(event)) this.#held();
			this.dragMove(event);
		};
		const up = (event: PointerEvent) => {
			this.#pressed = undefined;
			this.dragEnd(event);
		};
		const cancel = () => {
			this.#pressed = undefined;
			this.dragCancel();
		};
		on.addEventListener('pointerdown', down);
		on.addEventListener('pointermove', move);
		on.addEventListener('pointerup', up);
		on.addEventListener('pointercancel', cancel);
		return () => {
			stopHold();
			on.removeEventListener('pointerdown', down);
			on.removeEventListener('pointermove', move);
			on.removeEventListener('pointerup', up);
			on.removeEventListener('pointercancel', cancel);
		};
	}

	dragMove(event: PointerEvent) {
		const drag = this.drag;
		const { element } = this.#context();
		if (!drag || event.pointerId !== drag.pointerId || !element) return;
		const moved = drag.moved || this.#wandered(event);
		const p = this.#boardPoint(event, element);
		this.drag = { ...drag, moved, at: { x: p.x + drag.offset.x, y: p.y + drag.offset.y } };
	}

	/** A drag puts it down; a tap on a spot or blocker picks it, or lets it go if picked. */
	dragEnd(event: PointerEvent) {
		const drag = this.drag;
		if (!drag || event.pointerId !== drag.pointerId) return;
		const id = drag.grip.id;
		if (drag.moved) {
			this.#save(this.#dragged(this.map, drag), drag.grip);
			if (drag.grip.kind !== 'group') this.picked = id;
		} else if (drag.grip.kind === 'spot' || drag.grip.kind === 'blocker')
			this.picked = this.picked === id ? undefined : id;
		this.drag = undefined;
	}

	dragCancel() {
		this.drag = undefined;
	}

	/** Arrow keys move a spot or blocker, for keyboards and switch access. */
	nudge(
		event: KeyboardEvent,
		grip: { kind: 'blocker'; id: string } | { kind: 'spot'; id: string }
	) {
		const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
			event.key
		];
		const at = this.#gripAt(grip);
		if (!step || !at) return;
		event.preventDefault();
		const { board } = this.#context();
		// One step is the same distance across as down: 1% of the shorter side.
		const unit = mapUnit(board);
		const px = toPx(at, board);
		const to = {
			x: ((px.x + step[0] * unit) / board.width) * 100,
			y: ((px.y + step[1] * unit) / board.height) * 100
		};
		this.#save(
			grip.kind === 'spot' ? moveSpot(this.map, grip.id, to) : moveBlocker(this.map, grip.id, to)
		);
		this.picked = grip.id;
	}
}

/** Where a group of spots is: the place its name marks. */
const groupAt = (map: RoomMap, name: string): MapPoint | undefined =>
	spotGroups(map).find((g) => g.name === name)?.at;

/** How far the turn knob sits above a blocker's top edge, in units. */
export const KNOB_GAP = 7;

/**
 * Where a blocker's stretch handle, turn knob or the middle of its top edge (`top`, where the
 * knob's stem starts) is, in % of the board.
 */
export function gripPoint(
	blocker: Blocker,
	grip: { kind: 'stretch'; cx: -1 | 1; cy: -1 | 1 } | { kind: 'turn' | 'top' },
	board: { width: number; height: number }
): SeatPoint {
	const unit = mapUnit(board);
	const lx = grip.kind === 'stretch' ? (grip.cx * blocker.width) / 2 : 0;
	const ly =
		grip.kind === 'stretch'
			? (grip.cy * blocker.depth) / 2
			: -blocker.depth / 2 - (grip.kind === 'turn' ? KNOB_GAP : 0);
	const th = (snapTurn(blocker.turn) * Math.PI) / 180;
	const x = (lx * Math.cos(th) - ly * Math.sin(th)) * unit;
	const y = (lx * Math.sin(th) + ly * Math.cos(th)) * unit;
	return { x: blocker.at.x + (x / board.width) * 100, y: blocker.at.y + (y / board.height) * 100 };
}
