<script lang="ts">
	import { marksOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FullScreenButton from '#lib/ui/primitives/FullScreenButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { CallFace } from './call-faces.ts';
	import CallFaceView from './CallFaceView.svelte';
	import ReportCameraButton from './moderation/ReportCameraButton.svelte';
	import { screenTitle, sharerOf } from './screen-name.ts';
	import ScreenPicture from './ScreenPicture.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * A shared screen in the middle of the board, with everyone still round it (Trevor,
	 * 2026-12-24: "Allow both", this and ScreenStage over the board). Full screen opens the stage,
	 * which has the words large. It is as wide as its box; whoever has no seat is under it.
	 */
	interface Props {
		call: VoiceCall;
		/** Faces the middle of the board had: the Storyteller's, on a player's device. */
		faces?: readonly CallFace[];
		/** How tall its name and buttons are, in px. */
		bar?: number;
	}
	let { call, faces = [], bar = $bindable(0) }: Props = $props();
	const screen = $derived(call.screen);
</script>

<section class="middle" aria-label={screenTitle(call)} data-testid="shared-screen">
	<ScreenPicture {screen} />
	<div class="bar" bind:clientHeight={bar}>
		{#each faces as face (face.id)}<span class="tile"
				><CallFaceView
					{face}
					speaking={call.speaking.includes(face.id)}
					{...marksOf(call.moderation, face.id)}
				/></span
			>{/each}
		<h2>{screenTitle(call)}</h2>
		<div class="tools">
			{#if screen.own || screen.runs}<IconButton
					icon="stopShare"
					label={t('voice.screen.stop')}
					onclick={() => (screen.own ? screen.stop() : screen.stopTheirs())}
				/>{:else if screen.who}<ReportCameraButton
					{call}
					member={screen.who}
					name={sharerOf(call)}
					screen
				/>{/if}
			<IconButton icon="hide" label={t('voice.screen.hide')} onclick={() => screen.leave(true)} />
			{#if screen.stage}<FullScreenButton target={screen.stage} />{/if}
		</div>
	</div>
</section>

<style>
	.middle {
		display: grid;
		gap: var(--space-1);
		inline-size: 100%;
		pointer-events: auto;
	}
	/* The room for it is there before it arrives, whatever its own shape is. */
	.middle > :global(.picture) {
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--radius-md);
		background: var(--surface);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		column-gap: var(--space-2);
		/* Over the script's logo. */
		text-shadow:
			0 0 0.4em var(--surface),
			0 0 0.4em var(--surface);
	}
	.tile {
		inline-size: calc(1.5 * var(--tap-target));
	}
	h2 {
		min-inline-size: 0;
		margin: 0;
		overflow: hidden;
		font-size: 1rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tools {
		display: flex;
	}
</style>
