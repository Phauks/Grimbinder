<script lang="ts">
	import { marksOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import ReactionMark from './ReactionMark.svelte';
	import CallMarks from './moderation/CallMarks.svelte';
	import AwayMark from './places/AwayMark.svelte';
	import { placeOf } from './places/where.ts';
	import TalkMark from './talks/TalkMark.svelte';
	import { talkOfOther } from './talks/talk-now.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { showPicture } from './show-picture.svelte.ts';

	/**
	 * Someone's face on their seat (the On the seats view, Trevor's pick 2026-12-17: "A"): their
	 * camera, or while it is off their own picture. Over the whole seat when it shows no token,
	 * else small at its top left so the token stays readable. Lit up while they talk, as their
	 * tile is (Trevor, 2026-12-17: "you should see their video get highlighted"), and a seat
	 * with neither camera nor picture still lights up. Shows only: the seat beneath takes the tap.
	 * Big faces (CallView) fill the seat and the token shrinks to a badge on them (Trevor,
	 * 2026-12-17: "takes up the space of the token, and the token they are is small"); the frame
	 * is this device's shape, a circle, a square or the camera's own rectangle.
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
	const marks = $derived(
		face && gameCall?.call ? marksOf(gameCall.call.moderation, face.id) : undefined
	);
	const muted = $derived(marks?.muted ?? false);
	const cameraOff = $derived(marks?.cameraOff ?? false);
	const big = $derived(
		callSettings.current.size === 'big' && !covers && !!face && !!(face.video || face.picture)
	);
	const shape = $derived(callSettings.current.shape);
	/** Who sits here, in the call. */
	const who = $derived(
		gameCall?.call && Object.entries(gameCall.call.seats).find(([, seat]) => seat === seatId)?.[0]
	);
	/** The place they went to, out of Town. */
	const place = $derived(placeOf(gameCall?.call?.view, who));
	/** Who a player hears now, in a private talk or a place; everyone else is dimmed. */
	const near = $derived.by(() => {
		if (!who || who === gameCall?.call?.you) return !!who;
		if (gameCall?.privateTalk) return gameCall.privateTalk.others.includes(who);
		return place?.id === gameCall?.place?.id;
	});
	const outside = $derived(
		!!gameCall?.player && !!(gameCall.privateTalk || gameCall.place) && !near
	);
	/** Who the player here talks privately with, where this device may know. */
	const apart = $derived(
		gameCall?.call?.on && !gameCall.privateTalk
			? talkOfOther(gameCall.call.view, who)?.people.filter((id) => id !== who)
			: undefined
	);
	let ratio = $state(4 / 3);
	function measure(event: Event) {
		const video = event.currentTarget as HTMLVideoElement;
		if (video.videoWidth && video.videoHeight) ratio = video.videoWidth / video.videoHeight;
	}
</script>

{#if face && (face.video || face.picture || speaking || muted || cameraOff)}<span
		class="seat-camera"
		data-covers={covers || big || undefined}
		data-camera-big={big || undefined}
		data-shape={shape}
		style:aspect-ratio={shape === 'video' && face.video ? ratio : undefined}
		data-speaking={speaking || undefined}
		data-testid="seat-camera"
		aria-hidden="true"
	>
		{#if face.video}
			<!-- Never their sound: that plays once, from CallAudio. -->
			<video
				muted
				autoplay
				playsinline
				class:mirror={face.mirrored}
				onloadedmetadata={measure}
				onresize={measure}
				{@attach showPicture(face.video)}
			></video>
		{:else if face.picture}
			<img src={face.picture} alt="" />
		{/if}
		{#if muted || cameraOff}<span class="marks"><CallMarks {muted} {cameraOff} /></span>{/if}
	</span>{/if}
{#if who}<span class="reaction"><ReactionMark {who} /></span>{/if}
{#if outside}<span class="outside" data-testid="talk-outside"></span>{/if}
{#if apart?.length && gameCall?.call}<TalkMark call={gameCall.call} others={apart} />
{:else if place && gameCall?.call?.on && !gameCall.privateTalk && place.id !== gameCall.place?.id}<AwayMark
		icon="places"
		text={place.name}
		testid="place-mark"
	/>{/if}

<style>
	.outside {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: var(--call-outside);
		pointer-events: none;
	}
	/* A quick emoji, at the seat's top right, over the face. */
	.reaction {
		position: absolute;
		z-index: var(--z-above);
		inset-block-start: -14%;
		inset-inline-end: -14%;
		display: flex;
		pointer-events: none;
	}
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
	/* The camera's own rectangle: as wide as the seat, centred on it, as tall as the picture. */
	.seat-camera[data-covers][style*='aspect-ratio'] {
		inset-block: auto;
		inset-block-start: 50%;
		translate: 0 -50%;
		block-size: auto;
	}
	.seat-camera:not([data-covers])[style*='aspect-ratio'] {
		block-size: auto;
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
	/* Talking: a bright green ring round the whole seat, no glow, whether it shows a face or not. */
	.seat-camera[data-speaking]::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--call-speaking);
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
		inset-inline-end: 2%;
		inset-block-end: 4%;
		display: flex;
		padding: calc(0.2 * var(--u));
		border-radius: var(--radius-full);
		background: var(--surface);
		font-size: 0.75rem;
	}
	/* A square or the camera's rectangle: soft corners, the talking frame with them. */
	.seat-camera:not([data-shape='circle']) :is(video, img),
	.seat-camera:not([data-shape='circle'])::after {
		border-radius: var(--radius-sm);
	}
</style>
