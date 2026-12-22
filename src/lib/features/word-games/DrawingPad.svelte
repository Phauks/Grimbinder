<script lang="ts">
	import { playerInk, sizeWidth, type ScratchStroke } from '#lib/core/scratch/scratch.ts';
	import type { Stroke } from '#lib/core/word-games/fake-artist.ts';
	import ScratchCanvas from '#lib/ui/scratch/ScratchCanvas.svelte';
	import type { ScratchSurface } from '#lib/ui/scratch/scratch-store.svelte.ts';

	/**
	 * The drawing the table makes together, on the scratch pad's canvas (one drawing surface in
	 * the app): each player's lines in their own ink, on parchment. While `drawer` is set, that
	 * player's one line for the turn goes in `line`; drawing again replaces it, until the turn
	 * is done. With no drawer, the drawing is only looked at.
	 */
	interface Props {
		strokes: readonly Stroke[];
		/** The seat drawing now, if any. */
		drawer?: number;
		/** This turn's line, as the scratch pad keeps points; empty until drawn. */
		line?: number[];
		/** Told of the line as it is being drawn, for the others to watch. */
		onlive?: (points: readonly number[]) => void;
	}

	let { strokes, drawer, line = $bindable([]), onlive }: Props = $props();

	const SIZE = sizeWidth('pen', 5);
	const asScratch = (seat: number, points: number[]): ScratchStroke => ({
		tool: 'pen',
		colour: playerInk(seat),
		size: SIZE,
		points
	});

	const surface: ScratchSurface = {
		get strokes() {
			const done = strokes.filter((s) => s.points.length).map((s) => asScratch(s.seat, s.points));
			return drawer !== undefined && line.length ? [...done, asScratch(drawer, line)] : done;
		},
		paper: 'parchment',
		get locked() {
			return drawer === undefined;
		},
		add(stroke: ScratchStroke) {
			line = stroke.points;
		}
	};
</script>

<div class="pad" data-scratch-paper="parchment">
	<ScratchCanvas pad={surface} tool="pen" colour={playerInk(drawer ?? 0)} size={SIZE} {onlive} />
</div>

<style>
	/* The canvas fills its frame; the frame keeps one shape so every phone draws alike. */
	.pad {
		display: flex;
		width: 100%;
		aspect-ratio: 4 / 3;
	}
</style>
