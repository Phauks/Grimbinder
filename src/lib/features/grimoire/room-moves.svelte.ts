/**
 * A couch, a chair or a table moved on the board during a game (Trevor, 2026-12-25: "allow
 * editing rooms on the spot (for example, a chair of couch is moved for some purpose
 * mid-game)", option A): held and dragged, it moves in this game only. Until Done, a bar over
 * the bank offers to undo each move, or to save the room as it now is (RoomMovedBar).
 * Changes made in Session's Edit map are the room's, and are kept there as they are made.
 */
import type { MapGrip } from '#lib/features/board/map-arranging.svelte.ts';
import type { SeatTable } from '#lib/features/board/seat-arranging.svelte.ts';
import { slot } from '#lib/features/characters/slots.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { RoomMap } from '#lib/ui/seating/room-map.ts';
import type { SeatLayout } from '#lib/ui/seating/seat-layout.ts';
import type { Grimoire } from './grimoire.svelte.ts';

interface RoomMove {
	/** "You moved the Couch, in this game only", with a slot for `seatId`'s player. */
	text: string;
	seatId?: SeatId;
	/** The room before it, and after. */
	before: RoomMap;
	after: RoomMap;
}

export class RoomMoves {
	#moves = $state.raw<readonly RoomMove[]>([]);
	#grimoire: () => Grimoire;

	constructor(grimoire: () => Grimoire) {
		this.#grimoire = grimoire;
	}

	/** The last move, unless the room was changed another way since (Edit map, another room). */
	readonly #last = $derived.by(() => {
		const move = this.#moves.at(-1);
		return move && move.after === this.#grimoire().layout.map ? move : undefined;
	});

	/** What was moved last, while the bar is open. */
	get last(): Pick<RoomMove, 'text' | 'seatId'> | undefined {
		return this.#last;
	}

	/** How the board keeps its seats, drawn as `drawn`: what is dragged outside Edit map is a move. */
	table(drawn: SeatLayout, editing: () => boolean): SeatTable {
		const grimoire = this.#grimoire();
		return {
			setLayout: (next, dragged) => {
				// A swapped or hand-placed seat leaves the room as it was, not as drawn for these seats.
				if (next.map === drawn.map) grimoire.setLayout({ ...next, map: grimoire.layout.map });
				else if (dragged && !editing()) this.move(next, dragged);
				else grimoire.setLayout(next);
			},
			swap: (a, b) => grimoire.swap(a, b),
			move: (seatId, position) => grimoire.move(seatId, position)
		};
	}

	/** `grip` was moved: `layout` is the board after it. */
	move(layout: SeatLayout, grip: MapGrip): void {
		const grimoire = this.#grimoire();
		const before = grimoire.layout.map;
		const earlier = this.#last ? this.#moves : [];
		grimoire.setLayout(layout, 'game');
		const moved = this.#moved(layout.map, grip);
		this.#moves = [...earlier, { ...moved, before, after: grimoire.layout.map }];
	}

	#moved(map: RoomMap, grip: MapGrip): Pick<RoomMove, 'text' | 'seatId'> {
		if (grip.kind === 'group') return { text: t('room.moved.thing', { name: grip.id }) };
		const spot = map.spots.find((s) => s.id === grip.id);
		const { game } = this.#grimoire();
		if (spot) {
			const seatId = game.seating[spot.seat - 1];
			return { text: t('room.moved.seat', { name: slot('player') }), seatId };
		}
		const name = map.blockers.find((b) => b.id === grip.id)?.name;
		return { text: name ? t('room.moved.thing', { name }) : t('room.moved.blocker') };
	}

	/** Takes the last move back. */
	undo(): void {
		const move = this.#last;
		if (!move) return;
		const grimoire = this.#grimoire();
		grimoire.setLayout({ ...grimoire.layout, map: move.before }, 'game');
		this.#moves = this.#moves.slice(0, -1);
	}

	/** The room is kept as it is on the board now, for the next games too. */
	save(): string | undefined {
		const saved = this.#grimoire().keepRoom();
		this.done();
		return saved;
	}

	/** What moved stays moved, in this game only. */
	done(): void {
		this.#moves = [];
	}
}
