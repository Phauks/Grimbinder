<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { CallScreen } from './call-screen.svelte.ts';
	import { showPicture } from './show-picture.svelte.ts';

	/** The shared screen's picture itself, as big as the box it is in, or why there is none yet. */
	interface Props {
		screen: CallScreen;
	}
	let { screen }: Props = $props();
	/** Its own whole screen would show itself inside itself, so it is only named. */
	const mirrors = $derived(
		(
			screen.own?.getVideoTracks()[0]?.getSettings() as
				(MediaTrackSettings & { displaySurface?: string }) | undefined
		)?.displaySurface === 'monitor'
	);
</script>

<div class="picture">
	{#if mirrors}<NoneState as="div" text={t('voice.screen.whole')} />
	{:else if screen.picture}
		<!-- A shared screen carries no sound, so it has nothing to caption. -->
		<video autoplay playsinline muted {@attach showPicture(screen.picture)}></video>
	{:else}<NoneState as="div" text={t('voice.screen.loading')} />{/if}
</div>

<style>
	.picture {
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		place-items: center;
		min-block-size: 0;
	}
	video {
		inline-size: 100%;
		block-size: 100%;
		border-radius: var(--radius-md);
		object-fit: contain;
	}
</style>
