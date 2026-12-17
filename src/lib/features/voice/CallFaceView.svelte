<script lang="ts">
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CallMarks from './moderation/CallMarks.svelte';
	import type { CallFace } from './call-faces.ts';

	/**
	 * One face in the call: their camera, or their initial while it is off. Used for a tile and
	 * for the big spotlit face alike, so both look the same (Trevor, 2026-10-28: one feature).
	 */
	interface Props {
		face: CallFace;
		/** Marks the Storyteller set on them (moderation), shown in the corner. */
		muted?: boolean;
		cameraOff?: boolean;
	}
	let { face, muted = false, cameraOff = false }: Props = $props();

	const name = $derived(
		face.you
			? t('voice.call.youAlone')
			: face.id === STORYTELLER
				? t('voice.call.storyteller')
				: face.name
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

<span class="face" data-storyteller={face.id === STORYTELLER || undefined} data-testid="call-face">
	{#if face.video}
		<!-- Never their sound: that plays once, from CallAudio, wherever the screen is. -->
		<video muted autoplay playsinline class:mirror={face.you} {@attach show(face.video)}></video>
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
	}
	video {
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
