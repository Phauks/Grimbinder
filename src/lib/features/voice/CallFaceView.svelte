<script lang="ts">
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CallMarks from './moderation/CallMarks.svelte';
	import type { CallFace } from './call-faces.ts';

	/**
	 * One face in the call: their camera, or while it is off their own picture, or their initial
	 * when they have none (Trevor, 2026-12-17: "replace black screen with their profile
	 * picture"). Lit up while they talk ("you should see their video get highlighted"). Used for
	 * a tile and for the big spotlit face alike, so both look the same (Trevor, 2026-10-28).
	 */
	interface Props {
		face: CallFace;
		/** They are talking now. */
		speaking?: boolean;
		/** Marks the Storyteller set on them (moderation), shown in the corner. */
		muted?: boolean;
		cameraOff?: boolean;
	}
	let { face, speaking = false, muted = false, cameraOff = false }: Props = $props();

	// Their name in the room, yours too as the others see it (Trevor, 2026-12-17: "Instead of
	// You, show the profile name"); You only before the room has said it.
	const name = $derived(
		face.id === STORYTELLER
			? t('voice.call.storyteller')
			: face.name || (face.you ? t('voice.call.youAlone') : '')
	);

	function show(stream: MediaStream) {
		return (video: HTMLVideoElement) => {
			video.srcObject = stream;
			return () => {
				video.srcObject = null;
			};
		};
	}
</script>

<span
	class="face"
	data-storyteller={face.id === STORYTELLER || undefined}
	data-speaking={speaking || undefined}
	data-testid="call-face"
>
	{#if face.video}
		<!-- Never their sound: that plays once, from CallAudio, wherever the screen is. -->
		<video muted autoplay playsinline class:mirror={face.you} {@attach show(face.video)}></video>
	{:else if face.picture}
		<img src={face.picture} alt="" data-testid="call-face-picture" />
	{:else}
		<span class="initial" aria-hidden="true">{name.slice(0, 1)}</span>
	{/if}
	<span class="name">{name}</span>
	{#if muted || cameraOff}<span class="marks"><CallMarks {muted} {cameraOff} /></span>{/if}
</span>

<style>
	.face {
		position: relative;
		display: grid;
		place-items: center;
		inline-size: 100%;
		block-size: 100%;
		overflow: hidden;
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		transition:
			box-shadow var(--duration-fast) var(--ease-out),
			scale var(--duration-fast) var(--ease-out);
	}
	/* Talking: a bright green frame, no glow, and a touch bigger, over its neighbours (Trevor,
	   2026-12-17: "the enlarge is fine, but we should do a bright single color"). */
	.face[data-speaking] {
		box-shadow: inset 0 0 0 calc(0.25 * var(--u)) var(--call-speaking);
		scale: 1.05;
		z-index: var(--z-above);
	}
	video,
	img {
		inline-size: 100%;
		block-size: 100%;
		object-fit: cover;
		display: block;
	}
	/* Your own camera as a mirror, as every video call shows it; others see you the right way. */
	video.mirror {
		transform: scaleX(-1);
	}
	.initial {
		font-family: var(--font-player);
		font-size: 1.6em;
		color: var(--on-surface-muted);
	}
	.name {
		position: absolute;
		inset-inline-start: var(--space-1);
		inset-block-end: var(--space-1);
		max-inline-size: calc(100% - 2 * var(--space-1));
		padding: 0 var(--space-1);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		border-radius: var(--radius-sm);
		background: var(--call-name-background);
		color: var(--on-surface);
		font-size: 0.75rem;
	}
	.marks {
		position: absolute;
		inset-inline-end: var(--space-1);
		inset-block-start: var(--space-1);
		display: flex;
		gap: var(--space-1);
	}
</style>
