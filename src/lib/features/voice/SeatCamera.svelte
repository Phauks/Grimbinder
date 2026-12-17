<script lang="ts">
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import CallMarks from './moderation/CallMarks.svelte';

	/**
	 * Someone's face on their seat (the On the seats view, Trevor's pick 2026-12-17: "A"): their
	 * camera, or while it is off their own picture. Over the whole seat when it shows no token,
	 * else small at its top left so the token stays readable. Lit up while they talk, as their
	 * tile is (Trevor, 2026-12-17: "you should see their video get highlighted"), and a seat
	 * with neither camera nor picture still lights up. Shows only: the seat beneath takes the tap.
	 */
	interface Props {
		seatId: string;
		/** It covers the seat (the seat shows no token of its own). */
		covers: boolean;
	}
	let { seatId, covers }: Props = $props();

	const gameCall = gameCallOf();
	const face = $derived(gameCall?.onSeats.get(seatId));
	const speaking = $derived(face ? (gameCall?.call?.speaking.includes(face.id) ?? false) : false);
	const held = $derived(
		face && gameCall?.call ? heldOf(gameCall.call.moderation, face.id) : undefined
	);
	const muted = $derived(held?.muted ?? false);
	const cameraOff = $derived(held?.cameraOff ?? false);

	function show(stream: MediaStream) {
		return (video: HTMLVideoElement) => {
			video.srcObject = stream;
			return () => {
				video.srcObject = null;
			};
		};
	}
</script>

{#if face && (face.video || face.picture || speaking || muted || cameraOff)}<span
		class="seat-camera"
		data-covers={covers || undefined}
		data-speaking={speaking || undefined}
		data-testid="seat-camera"
		aria-hidden="true"
	>
		{#if face.video}
			<!-- Never their sound: that plays once, from CallAudio. -->
			<video muted autoplay playsinline class:mirror={face.you} {@attach show(face.video)}></video>
		{:else if face.picture}
			<img src={face.picture} alt="" />
		{/if}
		{#if muted || cameraOff}<span class="marks"><CallMarks {muted} {cameraOff} /></span>{/if}
	</span>{/if}

<style>
	.seat-camera {
		position: absolute;
		inset-inline-start: -6%;
		inset-block-start: -6%;
		inline-size: 52%;
		block-size: 52%;
		border-radius: 50%;
		pointer-events: none;
		transition: box-shadow var(--duration-fast) var(--ease-out);
	}
	.seat-camera[data-covers] {
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
	}
	video,
	img {
		inline-size: 100%;
		block-size: 100%;
		object-fit: cover;
		display: block;
		border-radius: 50%;
		box-shadow: 0 0 0 calc(0.1 * var(--u)) var(--surface);
		background: var(--surface-raised);
	}
	/* A token stays readable under a face too small to cover it. */
	.seat-camera:not([data-covers]) :is(video, img) {
		box-shadow: 0 0 0 calc(0.15 * var(--u)) var(--surface);
	}
	video.mirror {
		transform: scaleX(-1);
	}
	/* Talking: a gold ring round the whole seat, whether it shows a face or not. */
	.seat-camera[data-speaking]::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		box-shadow:
			0 0 0 calc(0.2 * var(--u)) var(--heading),
			0 0 var(--u) calc(0.2 * var(--u)) var(--heading);
	}
	.seat-camera[data-speaking]:not([data-covers])::after {
		inset: auto;
		inset-inline-start: 11.5%;
		inset-block-start: 11.5%;
		inline-size: 192%;
		block-size: 192%;
	}
	.marks {
		position: absolute;
		inset-inline-end: -10%;
		inset-block-end: -10%;
		display: flex;
		font-size: 0.75rem;
	}
</style>
