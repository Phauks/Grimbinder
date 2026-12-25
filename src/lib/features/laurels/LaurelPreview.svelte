<script lang="ts">
	import { FRAME_REACH, frameById, type FrameId, type LaurelFile } from '#lib/core/frames/index.ts';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import { laurelFrame } from './laurel-frame.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import SettingFrame from '#lib/ui/settings/SettingFrame.svelte';

	/**
	 * A laurel round the player's own avatar (Trevor, 2026-12-18: laurels on the Workshop), with
	 * its colour and motion to try, as backgrounds offer their settings on their page. `picked`
	 * is the colour and motion picked here (`laurelFrame` reads it), for Use as your laurel.
	 */
	interface Props {
		laurel: LaurelFile;
		picked?: FrameId;
	}

	let { laurel, picked = $bindable() }: Props = $props();
	const value = $derived(laurelFrame(laurel, picked));
	const shown = $derived(frameById(value));
	const name = savedPlayerName();
	let width = $state(0);
	let screenHeight = $state(0);
	const size = $derived(Math.max(0, Math.min(width * 0.36, screenHeight * 0.2)));
</script>

<svelte:window bind:innerHeight={screenHeight} />

{#snippet face()}
	<AvatarFace avatar={playerSettings.current.avatar} {name} picture={avatarPicture.url} />
{/snippet}

<div class="preview" bind:clientWidth={width} data-testid="laurel-preview">
	<div class="seat" data-testid="laurel-seat" style:padding="{FRAME_REACH * 1.1 * size}px">
		{#if size && shown}<SeatDisc
				{size}
				{name}
				number={1}
				avatar={playerSettings.current.avatar}
				picture={avatarPicture.url}
				frame={shown}
				growIn={false}
			/>{/if}
	</div>
	<SettingFrame
		label={laurel.name}
		colourLabel={t('player.frameColour')}
		motionLabel={t('player.frameMotion')}
		{value}
		defaultValue={value}
		onChange={(next) => (picked = next)}
		{face}
		only
	/>
</div>

<style>
	.preview {
		display: grid;
		gap: var(--space-2);
	}
	.seat {
		justify-self: center;
	}
</style>
