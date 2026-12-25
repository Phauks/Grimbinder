<script lang="ts">
	import { initialsOf } from '#lib/core/avatars/index.ts';
	import type { Shown } from './stream-people.ts';

	/**
	 * What viewers see of someone: their camera, their own picture, or their initials; and only
	 * their seat's number when they haven't said yes. It fills its box.
	 */
	let { face }: { face: Shown } = $props();
	let failed = $state<string>();
	const show = (stream: MediaStream) => (video: HTMLVideoElement) => {
		video.srcObject = stream;
		return () => (video.srcObject = null);
	};
</script>

{#if face.video}
	<!-- Never their sound: that plays once, from StreamSound. -->
	<video muted autoplay playsinline {@attach show(face.video)}></video>
{:else if face.picture && face.picture !== failed}
	<img src={face.picture} alt="" onerror={() => (failed = face.picture)} />
{:else}
	<span class="plain" class:number={face.number !== undefined}
		>{face.number ?? initialsOf(face.name)}</span
	>
{/if}

<style>
	video,
	img,
	.plain {
		display: block;
		inline-size: 100%;
		block-size: 100%;
		border-radius: inherit;
	}
	video,
	img {
		object-fit: cover;
	}
	.plain {
		display: grid;
		place-items: center;
		background: var(--surface-raised);
		color: var(--on-surface-muted);
		font-family: var(--font-player);
		font-size: calc(4 * var(--v));
		font-weight: 600;
	}
	.number {
		box-sizing: border-box;
		border: calc(0.16 * var(--v)) dashed var(--border);
		background: var(--surface);
	}
</style>
