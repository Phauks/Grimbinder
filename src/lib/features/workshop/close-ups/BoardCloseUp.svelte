<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import type {
		CloseUpPicture,
		CloseUpReminder,
		CloseUpSeat
	} from '#lib/core/workshop/close-up-kinds.ts';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import TetherLine from '#lib/features/board/TetherLine.svelte';
	import { colouredIcon } from '#lib/features/characters/coloured-icon.svelte.ts';
	import { FALLBACK_ICON_URL } from '#lib/features/characters/icon-url.ts';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import TokenFace from '#lib/ui/token/TokenFace.svelte';
	import { PLAYERS } from './sample.ts';

	/**
	 * A corner of the board in a game: up to three seats on their tokens, the first with the
	 * reminders beside it and its lines to them.
	 */
	let { seats, unit }: { seats: readonly CloseUpSeat[]; unit: number } = $props();

	/** Where each seat is, in % of the stage, and where its reminders go. */
	const TWO = [
		{ x: 24, y: 58 },
		{ x: 79, y: 34 }
	];
	const THREE = [
		{ x: 17, y: 54 },
		{ x: 83, y: 27 },
		{ x: 70, y: 74 }
	];
	const places = $derived(seats.length > 2 ? THREE : seats.length > 1 ? TWO : [{ x: 38, y: 48 }]);
	/** From the seat, in tokens: up to the right, then beside it. */
	const BESIDE = [
		{ x: 0.78, y: -0.72 },
		{ x: 1.06, y: 0.16 }
	];
	const RATIO = 430 / 242;
	const TOKEN = 108;
	const REMINDER = 58;

	const reminders = $derived(
		seats.flatMap((seat, i) =>
			seat.reminders.slice(0, BESIDE.length).map((reminder, n) => {
				const at = places[i];
				// To its left where there is no room to the right.
				const side = at.x > 60 ? -1 : 1;
				const step = (TOKEN / 430) * 100;
				return {
					reminder,
					from: at,
					x: at.x + side * BESIDE[n].x * step,
					y: at.y + BESIDE[n].y * step * RATIO
				};
			})
		)
	);

	const src = ({ src, colour, strength }: CloseUpPicture) =>
		colour ? colouredIcon(src, colour, strength) : src;

	/** Who put a reminder down, as the board's own reminder token reads them. */
	const owner = ({ picture, side }: CloseUpReminder): Character => ({
		id: `close-up-${picture.src}`,
		name: '',
		type: side === 'evil' ? 'demon' : 'townsfolk',
		game: 'close-up',
		image: picture.src,
		...(picture.colour
			? { imageColour: { colour: picture.colour, strength: picture.strength } }
			: {}),
		ability: '',
		setup: false,
		reminders: [],
		remindersGlobal: [],
		special: []
	});
	const NO_MARKS = { firstNight: false, otherNight: false };
</script>

<svg viewBox="0 0 100 100" preserveAspectRatio="none">
	{#each reminders as { reminder, from, x, y } (reminder)}<TetherLine {from} to={{ x, y }} />{/each}
</svg>
{#each reminders as { reminder, x, y } (reminder)}
	<div class="piece" style:left="{x}%" style:top="{y}%">
		<BoardReminder
			label={reminder.label}
			character={owner(reminder)}
			alignment={reminder.side === 'evil' ? 'evil' : 'good'}
			size={REMINDER * unit}
		/>
	</div>
{/each}
{#each seats as seat, i (i)}
	<div class="piece" style:left="{places[i].x}%" style:top="{places[i].y}%">
		<SeatDisc size={TOKEN * unit} name={PLAYERS[i]} number={i + 1} growIn={false}>
			{#snippet face()}<TokenFace
					src={src(seat.picture)}
					fallback={FALLBACK_ICON_URL}
					label={seat.name ?? ''}
					name={seat.name}
					marks={NO_MARKS}
					size={TOKEN * unit}
				/>{/snippet}
		</SeatDisc>
	</div>
{/each}

<style>
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.piece {
		position: absolute;
		translate: -50% -50%;
	}
</style>
