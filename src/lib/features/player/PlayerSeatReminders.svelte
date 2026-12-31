<script lang="ts">
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import BoardReminderChip from '#lib/features/board/BoardReminderChip.svelte';
	import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
	import { avoidBoxes, toPercent, toPx } from '#lib/features/board/board-geometry.ts';
	import type { Box } from '#lib/features/board/name-placement.ts';
	import { fitReminders } from '#lib/features/board/reminder-fan.ts';
	import ReminderTethers from '#lib/features/board/ReminderTethers.svelte';
	import { reminderStacks } from '#lib/features/board/board-stacks.ts';
	import type { TrayGestures } from '#lib/features/board/tray-gestures.svelte.ts';
	import { placedId } from './player-tray-places.ts';
	import { playerSettings } from './player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import { statsBox, type StatsRoom } from '#lib/ui/seating/stats-room.ts';
	import {
		placedKey,
		playerLook,
		reminderChip,
		remindersOn,
		type PlayerReminder,
		type PlayerReminders
	} from './player-reminders.ts';

	/**
	 * The player's own reminders on their grim (Trevor, 2026-10-26), lined up in front of each
	 * seat towards the middle as on the board (reminder-fan.ts), at the board's reminder size and
	 * never under a finger's tap target, each with the board's line back to its seat (Trevor,
	 * 2026-10-29), by the player's own Reminder lines. A tap picks the token up, as on the board
	 * (Trevor, 2026-10-31: not the seat's reminders, which the seat itself opens). Goes inside
	 * the town.
	 */
	interface Props {
		seats: readonly PublicSeat[];
		/** Each seat's centre, in % of the town. */
		points: readonly SeatPoint[];
		board: { width: number; height: number };
		/** Token diameter in px. */
		size: number;
		reminders: PlayerReminders;
		/** Each seat's name box, which its reminders keep clear of. */
		names: readonly { box: Box }[];
		characterOf: (id: CharacterId) => Character | undefined;
		/**
		 * What a finger does with a token: the Storyteller bank's own gestures
		 * (tray-gestures.svelte.ts): a tap picks it up, a drag takes it to a seat, onto the tray
		 * (off it comes) or onto "+ New token" (a new ∞ token like it).
		 */
		gestures: TrayGestures;
		/** The seat whose token or reminder a finger is on, for "While held" lines. */
		held?: string;
		/**
		 * Boxes every reminder keeps clear of, in px: the controls in the top right and the
		 * script's name lower left.
		 */
		clear?: readonly Box[];
		/**
		 * The part of the town reminders stay inside, from its top: the ring above the tray, so
		 * none sits under the tray (Trevor, 2026-12-03). The whole town when left out.
		 */
		area?: { width: number; height: number };
		/** The players' stats this grim shows under the names, which reminders keep clear of. */
		stats?: StatsRoom;
	}

	let {
		seats,
		points,
		board,
		size,
		reminders,
		names,
		characterOf,
		gestures,
		held = $bindable(),
		clear = [],
		area,
		stats
	}: Props = $props();

	/** The token under a finger, as on the board (Trevor, 2026-11-01). */
	const drag = $derived(gestures.placedDrag);
	const pickUp = (seatId: string, reminder: PlayerReminder) =>
		gestures.hand.toggle({ kind: 'placed', reminderId: placedId(seatId, reminder), from: seatId });

	/**
	 * Each seat's reminders as stacks, as on the board (board-stacks.ts): a run's tokens are one
	 * token with a count. A player's seat never holds the same reminder twice.
	 */
	const stacks = $derived(
		seats.map((seat) => reminderStacks(remindersOn(reminders, seat.seatId), characterOf, false))
	);
	/** Each stack's top, the one a tap or drag takes. */
	const tops = $derived(stacks.map((row) => row.map((stack) => stack.at(-1)!)));

	/** Where the dragged reminder sits in a seat's row, when it is that seat's: it gets no line. */
	function liftedIndex(seatId: string): number | undefined {
		if (drag === undefined) return undefined;
		const k = (tops[seats.findIndex((s) => s.seatId === seatId)] ?? []).findIndex(
			(r) => placedId(seatId, r) === drag.reminderId
		);
		return k < 0 ? undefined : k;
	}

	/** "Seat 3 (Alex)", read out after each of the seat's reminders. */
	const seatWords = (seat: PublicSeat) => {
		const words = t('common.seat', { number: seat.seatNumber });
		const name = seat.playerName;
		// eslint-disable-next-line grim/names-as-badges -- only read out, never shown
		return name ? t('common.seatWithName', { seat: words, name }) : words;
	};

	const chip = $derived(reminderChip(size, preferences.current.tokenAppearance.reminderScale));
	const fan = $derived.by(() => {
		if (board.width <= 0 || board.height <= 0) return seats.map(() => []);
		const room = area && area.height > 0 ? area : board;
		return fitReminders(
			seats.map((seat, i) => ({
				seat: toPx(points[i], board),
				middle: { x: room.width / 2, y: room.height / 2 },
				count: stacks[i]?.length ?? 0,
				size,
				chip,
				avoid: avoidBoxes({
					centre: toPx(points[i], board),
					size,
					// Every seat's name is a badge on its rim (SeatDisc).
					hasFace: true,
					name: names[i]?.box,
					nameOffset: boardLooks.current.nameOffset,
					pronouns: stats?.pronouns?.[i],
					stats: stats && statsBox(toPx(points[i], board), size, stats)
				})
			})),
			clear,
			room
		).at.map((spots) => spots.map((p) => toPercent(p, board)));
	});
</script>

<!-- Lifting a finger anywhere lets go of the seat. -->
<svelte:window onpointerup={() => (held = undefined)} onpointercancel={() => (held = undefined)} />

<ReminderTethers
	seats={seats.map((seat, i) => ({
		at: points[i],
		spots: fan[i] ?? [],
		held: held === seat.seatId,
		lifted: liftedIndex(seat.seatId)
	}))}
	{board}
	{size}
	{chip}
	mode={playerSettings.current.reminderLines}
	under
/>

{#each seats as seat, i (seat.seatId)}
	{#each tops[i] ?? [] as reminder, k (placedKey(reminder))}
		{@const id = placedId(seat.seatId, reminder)}
		{@const dragged = drag?.reminderId === id}
		<div class="hold" role="presentation" onpointerdown={() => (held = seat.seatId)}>
			<BoardReminderChip
				look={playerLook(reminder, characterOf)}
				count={stacks[i]?.[k]?.length ?? 1}
				at={dragged && drag ? drag.at : (fan[i]?.[k] ?? points[i] ?? { x: 50, y: 50 })}
				size={chip}
				disabled={false}
				seatNumber={i + 1}
				ariaSeat={seatWords(seat)}
				dragging={dragged}
				inHand={gestures.hand.placed === id}
				onTap={() => pickUp(seat.seatId, reminder)}
				onDrag={(x, y, end) => gestures.dragPlaced(id, seat.seatId, x, y, end)}
				onCancel={() => gestures.cancel()}
			/>
		</div>
	{/each}
{/each}

<style>
	/* Only marks the seat held for "While held" lines; the chip places itself. */
	.hold {
		display: contents;
	}
</style>
