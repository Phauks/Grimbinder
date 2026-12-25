<script lang="ts">
	import { frameById, type FrameId, type LaurelFile } from '#lib/core/frames/index.ts';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import { laurelFrame } from './laurel-frame.ts';
	import { libraryMotions } from './library-motions.svelte.ts';
	import SeatPreview from './SeatPreview.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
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
	const frame = $derived(frameById(value));
	const name = savedPlayerName();
</script>

{#snippet face()}
	<AvatarFace avatar={playerSettings.current.avatar} {name} picture={avatarPicture.url} />
{/snippet}

<div class="preview" data-testid="laurel-preview">
	<SeatPreview {frame} />
	<SettingFrame
		label={laurel.name}
		colourLabel={t('player.frameColour')}
		motionLabel={t('player.frameMotion')}
		{value}
		defaultValue={value}
		onChange={(next) => (picked = next)}
		{face}
		motions={libraryMotions.list}
		only
	/>
</div>

<style>
	.preview {
		display: grid;
		gap: var(--space-2);
	}
</style>
