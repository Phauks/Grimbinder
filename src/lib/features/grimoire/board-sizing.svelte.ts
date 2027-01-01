/**
 * Where everything sits on the grimoire board (GrimoireBoard): how big the tokens are, where
 * each seat goes round the ring, where each player's name goes, and where each seat's
 * reminders line up. The board measures itself and the things the reminders keep clear of
 * into this; the maths is in seat-layout.ts, board-geometry.ts and reminder-fan.ts.
 */
import { untrack } from 'svelte';
import type { CharacterLookup, Game, SeatId } from '#lib/core/model/index.ts';
import { heldAbilitiesOf } from '#lib/core/rules/abilities/gained-abilities.ts';
import { playerStatsOf } from '#lib/core/model/player-stats.ts';
import { reachBelow, statsBox, type StatsRoom } from '#lib/ui/seating/stats-room.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import {
	clearOfCorner,
	keepInside,
	onRing,
	reminderTokenSize,
	ringOnly,
	seatPoints,
	seatTokenSize,
	type SeatLayout,
	type SeatPoint
} from '#lib/ui/seating/seat-layout.ts';
import {
	avoidBoxes,
	keepClear,
	nameBoxes,
	nominationPill,
	toPercent,
	toPx
} from '#lib/features/board/board-geometry.ts';
import type { Box } from '#lib/features/board/name-placement.ts';
import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
import { fitReminders } from '#lib/features/board/reminder-fan.ts';
import { reminderStacks } from '#lib/features/board/board-stacks.ts';
import { remindersBeside } from '#lib/features/grimoire/seats/true-character-marks.ts';

/**
 * Each seat's slot is its token plus one --u (16px, unscaled by text size) either side;
 * keep it all on the board so a narrow phone never scrolls sideways.
 */
const UNIT = 16;

/** What the sizing reads from the board, fresh on each call. */
export interface BoardSizingContext {
	game: Game;
	characters: CharacterLookup;
	/** A function, as a ready-made room is laid out for `sizingHeight`: read only to size and place. */
	layout: () => SeatLayout;
	/** A watched board spaces its seats for the Storyteller's board shape. */
	spacedFor: number | undefined;
	/**
	 * Nominations are tracked: the seats' marks stay on the board, day or night, so no
	 * seat moves as the day starts.
	 */
	nominations: boolean;
	/** The night's walk-through is open, so its strip takes part of the board's height. */
	walking: boolean;
	/**
	 * Each seat's place as shown, a dragged seat where it is (seat-arranging.svelte.ts). A
	 * function, as it is built from `points`: read only once the ring is known.
	 */
	shown: () => SeatPoint[];
	/** The seat being dragged, if any. */
	drag: { seatId: SeatId; at: SeatPoint } | undefined;
	rootFont: number;
	/** Whether a seat has its player's pronouns under the name. */
	pronounsOn: (seatId: SeatId) => boolean;
}

export class BoardSizing {
	#context: () => BoardSizingContext;

	// The board's size, measured.
	width = $state(0);
	height = $state(0);
	/** The walk-through strip's share of the board's height. */
	stripReserve = $state(0);
	/** The day timer's row, top right: seats and reminders keep clear of it. */
	timerW = $state(0);
	timerH = $state(0);
	/** The Fabled and Loric in the top left corner. */
	edgeW = $state(0);
	edgeH = $state(0);
	/** A card open in the middle (a secret choice), which reminders keep clear of. */
	middle = $state.raw<Box>();
	/** The tap target, the height every reminder takes on the board. */
	tapPx = $state(0);

	constructor(context: () => BoardSizingContext) {
		this.#context = context;
	}

	/**
	 * Keeps the size of the board's element; returns how to stop. Measured on the next frame
	 * rather than with bind:clientWidth, so resizing the tokens never re-enters the
	 * ResizeObserver callback (a "ResizeObserver loop" error).
	 */
	follow(board: HTMLElement): () => void {
		let frame = 0;
		const observer = new ResizeObserver(([entry]) => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				this.width = entry.contentRect.width;
				this.height = entry.contentRect.height;
			});
		});
		observer.observe(board);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	}

	readonly board = $derived.by(() => ({ width: this.width, height: this.height }));

	/** What each seat's stats take under its name, in a game that keeps some. */
	readonly stats = $derived.by((): StatsRoom => {
		const { game, rootFont, pronounsOn } = this.#context();
		const { nameSize, nameOffset } = boardLooks.current;
		const pronouns = game.seating.map(pronounsOn);
		return { count: playerStatsOf(game).length, nameSize, nameOffset, rootFont, pronouns };
	});

	/**
	 * Tokens are sized as if the walk-through strip weren't there, so starting the night only
	 * draws the seats closer together and never shrinks them (Trevor, 2026-10-23).
	 */
	readonly sizingHeight = $derived.by(() =>
		this.#context().walking ? this.height + this.stripReserve : this.height
	);

	/**
	 * The token size setting is applied here, within the spacing, so seats never overlap. It
	 * sizes the board only (Trevor, 2026-10-19): tokens elsewhere keep their own size.
	 */
	readonly size = $derived.by(() => {
		const { game, layout } = this.#context();
		return seatTokenSize(
			game.seating,
			layout(),
			{ width: this.width, height: this.sizingHeight },
			preferences.current.tokenAppearance.tokenScale,
			this.stats
		);
	});

	readonly chip = $derived(
		reminderTokenSize(this.size, preferences.current.tokenAppearance.reminderScale)
	);

	/**
	 * The ring comes down just far enough to keep every seat clear of the day timer and the
	 * buttons beside it (Trevor, 2026-10-27: Soundboard beside the timer), tappable on a phone.
	 */
	readonly points = $derived.by(() => {
		const { game, spacedFor, nominations, ...context } = this.#context();
		const layout = context.layout();
		const board = this.board;
		const edge = this.size / 2 + UNIT;
		// The nomination marks reach out past a token's left: on a phone they ran off the screen
		// (Trevor, 2026-12-23). The same room on the right keeps the ring in the middle.
		const pill = nominationPill({ x: 0, y: 0 }, this.size, UNIT);
		const across = nominations ? Math.max(edge, pill.w / 2 - pill.x) : edge;
		// The stats under the lowest seat stay clear of the bank and its handle.
		const below = Math.max(edge, reachBelow(this.size, this.stats) + UNIT);
		const onBoard = (l: SeatLayout) =>
			keepInside(seatPoints(game.seating, l, board, spacedFor), board, edge, across, below);
		return clearOfCorner(
			onBoard(layout),
			game.seating.map((id, i) => onRing(layout, id, i)),
			onBoard(ringOnly(layout)),
			board,
			{ w: this.timerW + 12, h: this.timerH + 12 },
			this.size / 2
		);
	});

	/**
	 * A name goes beneath its token unless that is covered (name-placement.ts); each seat's
	 * reminders then line up in front of it, towards the middle, clear of the name.
	 */
	readonly nameBoxes = $derived.by(() => {
		const { game, rootFont } = this.#context();
		const shown = this.#context().shown();
		return nameBoxes({
			names: game.seating.map(
				(id, i) => game.seats[id].playerName ?? t('common.seat', { number: i + 1 })
			),
			seats: shown,
			size: this.size,
			unit: UNIT,
			rootFont,
			board: this.board
		});
	});

	/** What a seat's reminders keep off: its name and the space kept for its marks. */
	#avoidFor(i: number): Box[] {
		const { game } = this.#context();
		const shown = this.#context().shown();
		const seat = game.seats[game.seating[i]];
		const centre = toPx(shown[i], this.board);
		return avoidBoxes({
			centre,
			size: this.size,
			hasFace: seat?.characterId !== undefined,
			name: this.nameBoxes[i]?.box,
			nameOffset: boardLooks.current.nameOffset,
			pronouns: this.stats.pronouns?.[i],
			stats: statsBox(centre, this.size, this.stats)
		});
	}

	/**
	 * Every seat's reminders, laid out together as one group per seat (reminder-fan.ts) so one
	 * seat's never cover another's (Trevor, 2026-10-16), and every one is shown so each can be
	 * dragged. They are laid out at the height a finger needs (the tap target),
	 * which is what a reminder takes up on screen.
	 */
	readonly #restFan = $derived.by(() => {
		const { game, characters } = this.#context();
		const shown = this.#context().shown();
		const seats = game.seating.map((id) => game.seats[id]);
		// Vanilla: a held ability's token lines up after the seat's reminders (BoardSeats).
		const vanilla = boardLooks.current.abilityLook === 'vanilla';
		// "Is The …" reminders sit in the seat's pill, not beside it, by what the big token shows.
		const counts = seats.map(
			(s) =>
				// A stack of reminders takes one place (board-stacks.ts).
				reminderStacks(
					remindersBeside(s, characters, boardLooks.current.bigToken),
					(id) => characters.get(id),
					preferences.current.assistance.stackReminders
				).length + (vanilla ? heldAbilitiesOf(game, s.seatId, characters).length : 0)
		);
		const { width, height } = this;
		if (width <= 0 || height <= 0)
			return seats.map((_, i) => Array.from({ length: counts[i] }, () => shown[i]));
		const board = this.board;
		const fitted = fitReminders(
			seats.map((_, i) => ({
				seat: toPx(shown[i], board),
				middle: { x: width / 2, y: height / 2 },
				count: counts[i],
				size: this.size,
				chip: Math.max(this.chip, this.tapPx),
				avoid: this.#avoidFor(i)
			})),
			// The Fabled and Loric in the corner and the day timer stay clear and tappable.
			[
				...keepClear({
					edge: { w: this.edgeW, h: this.edgeH },
					timer: { w: this.timerW, h: this.timerH },
					board
				}),
				...(this.middle ? [this.middle] : [])
			],
			board
		);
		return fitted.at.map((at) => at.map((p) => toPercent(p, board)));
	});

	#dragBase: { seatId: SeatId; at: SeatPoint; fan: SeatPoint[][] } | undefined;

	/**
	 * Each seat's reminders' places. While a seat is dragged, every reminder stays where it was
	 * when the seat was picked up and the seat's own go along with it, so none scatter mid-drag
	 * (Trevor, 2026-10-26); dropped, they fit around the seats again.
	 */
	readonly fan = $derived.by(() => {
		const { game, drag } = this.#context();
		if (!drag) {
			this.#dragBase = undefined;
			return this.#restFan;
		}
		if (this.#dragBase?.seatId !== drag.seatId)
			this.#dragBase = { seatId: drag.seatId, at: drag.at, fan: untrack(() => this.#restFan) };
		const { at, fan: base } = this.#dragBase;
		const i = game.seating.indexOf(drag.seatId);
		const dx = drag.at.x - at.x;
		const dy = drag.at.y - at.y;
		return base.map((spots, j) =>
			j === i ? spots.map((p) => ({ x: p.x + dx, y: p.y + dy })) : spots
		);
	});
}
