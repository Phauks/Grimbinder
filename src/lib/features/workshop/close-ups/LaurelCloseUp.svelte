<script lang="ts">
	import {
		frameById,
		frameId,
		readLaurelFile,
		readMotionFile,
		type Frame
	} from '#lib/core/frames/index.ts';
	import { laurelFrame } from '#lib/features/laurels/laurel-frame.ts';
	import { motionFrame } from '#lib/features/laurels/motion-frame.ts';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import { faceFor } from './sample.ts';

	/** A laurel, or a laurel's motion, round a player at the table. */
	interface Props {
		file: unknown;
		motion: boolean;
		/** The item's id, which picks the player. */
		id: string;
		unit: number;
	}
	let { file, motion, id, unit }: Props = $props();

	/** Leaves show how a motion goes; a plain ring hardly moves. */
	const WORN = frameId('vines', 'gold');
	const frame = $derived.by((): Frame | undefined => {
		if (motion) {
			const read = readMotionFile(file);
			return read.ok ? motionFrame(read.motion, WORN) : undefined;
		}
		const read = readLaurelFile(file);
		return read.ok ? frameById(laurelFrame(read.laurel, undefined)) : undefined;
	});
	const face = $derived(faceFor(id));
</script>

<div class="seat">
	{#await face.draw() then picture}
		<SeatDisc
			size={142 * unit}
			name={face.name}
			number={1}
			avatar="initials"
			{picture}
			{frame}
			growIn={false}
		/>
	{/await}
</div>

<style>
	.seat {
		display: grid;
		place-items: center;
		height: 100%;
	}
</style>
