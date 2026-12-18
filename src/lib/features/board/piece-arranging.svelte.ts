/**
 * Arranging the room map's furniture in Seating (plan M105): a piece is added from the Room
 * map tools, dragged to where it stands in the room, tapped to pick it for the tools (Turn,
 * Places, Name, Remove). Seats sitting on a piece move with it as it is dragged. Only where
 * things are drawn changes; the seating order never does. Part of `SeatArranging`, so it
 * reads the same board and saves through the same `SeatTable`.
 */
import { toPx } from '#lib/features/board/board-geometry.ts';
import {
	addPiece,
	movePiece,
	namePiece,
	removePiece,
	turnPiece,
	withPlaces,
	type Piece,
	type PieceKind,
	type RoomMap
} from '#lib/ui/seating/room-map.ts';
import { withMap, type SeatLayout, type SeatPoint } from '#lib/ui/seating/seat-layout.ts';
import type { ArrangeContext } from './seat-arranging.svelte.ts';

/** Pointer movement, in pixels, before a press on a piece counts as a drag. */
const DRAG_SLOP = 6;

interface PieceDrag {
	id: string;
	pointerId: number;
	/** From the pointer to the piece's centre, so the piece does not jump under a finger. */
	offset: SeatPoint;
	at: SeatPoint;
	moved: boolean;
}

export class PieceArranging {
	/** The piece the tools work on: the one last tapped or added. */
	picked = $state<string | undefined>();
	drag = $state<PieceDrag | undefined>();
	#pressedAt = { x: 0, y: 0 };
	#context: () => ArrangeContext;

	constructor(context: () => ArrangeContext) {
		this.#context = context;
	}

	/** `layout` with a dragged piece where the finger is, so its seats come along. */
	shown(layout: SeatLayout): SeatLayout {
		const drag = this.drag;
		if (!drag?.moved) return layout;
		return { ...layout, map: movePiece(layout.map, drag.id, drag.at) };
	}

	get map(): RoomMap {
		return this.#context().layout.map;
	}

	/** The picked piece, while it is on the map. */
	get piece(): Piece | undefined {
		const id = this.picked;
		return id === undefined ? undefined : this.map.pieces.find((p) => p.id === id);
	}

	#save(map: RoomMap) {
		const { table, layout, board } = this.#context();
		table.setLayout(withMap(layout, map, board));
	}

	/** Adds a piece in the middle of the board, picked, to be dragged where it stands. */
	add(kind: PieceKind) {
		const map = addPiece(this.map, kind);
		this.#save(map);
		this.picked = map.pieces.at(-1)?.id;
	}

	turn() {
		if (this.picked) this.#save(turnPiece(this.map, this.picked));
	}

	setPlaces(places: number) {
		if (this.picked) this.#save(withPlaces(this.map, this.picked, places));
	}

	rename(name: string) {
		if (this.picked) this.#save(namePiece(this.map, this.picked, name));
	}

	/** Takes the picked piece away; anyone sitting on it stays where they were drawn. */
	remove() {
		if (!this.picked) return;
		this.#save(removePiece(this.map, this.picked));
		this.picked = undefined;
	}

	/** Seating is over: nothing is picked. */
	reset() {
		this.picked = undefined;
		this.drag = undefined;
	}

	#boardPoint(event: PointerEvent, element: HTMLElement): SeatPoint {
		const rect = element.getBoundingClientRect();
		return {
			x: ((event.clientX - rect.left) / rect.width) * 100,
			y: ((event.clientY - rect.top) / rect.height) * 100
		};
	}

	dragStart(event: PointerEvent, piece: Piece) {
		const { element } = this.#context();
		if (this.drag || !element) return;
		const p = this.#boardPoint(event, element);
		this.#pressedAt = { x: event.clientX, y: event.clientY };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		this.drag = {
			id: piece.id,
			pointerId: event.pointerId,
			offset: { x: piece.at.x - p.x, y: piece.at.y - p.y },
			at: piece.at,
			moved: false
		};
	}

	dragMove(event: PointerEvent) {
		const drag = this.drag;
		const { element } = this.#context();
		if (!drag || event.pointerId !== drag.pointerId || !element) return;
		const moved =
			drag.moved ||
			Math.hypot(event.clientX - this.#pressedAt.x, event.clientY - this.#pressedAt.y) >= DRAG_SLOP;
		const p = this.#boardPoint(event, element);
		this.drag = { ...drag, moved, at: { x: p.x + drag.offset.x, y: p.y + drag.offset.y } };
	}

	/** A drag puts the piece down where it is; a tap picks it, or lets it go if it was picked. */
	dragEnd(event: PointerEvent) {
		const drag = this.drag;
		if (!drag || event.pointerId !== drag.pointerId) return;
		if (drag.moved) {
			this.#save(movePiece(this.map, drag.id, drag.at));
			this.picked = drag.id;
		} else this.picked = this.picked === drag.id ? undefined : drag.id;
		this.drag = undefined;
	}

	dragCancel() {
		this.drag = undefined;
	}

	/** Arrow keys move a piece, for keyboards and switch access. */
	nudge(event: KeyboardEvent, piece: Piece) {
		const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
			event.key
		];
		if (!step) return;
		event.preventDefault();
		const { board } = this.#context();
		// One step is the same distance across as down: 1% of the shorter side.
		const unit = Math.min(board.width, board.height) / 100;
		const at = toPx(piece.at, board);
		this.#save(
			movePiece(this.map, piece.id, {
				x: ((at.x + step[0] * unit) / board.width) * 100,
				y: ((at.y + step[1] * unit) / board.height) * 100
			})
		);
		this.picked = piece.id;
	}
}
