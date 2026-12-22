<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { CallFace } from './call-faces.ts';
	import CallControls from './CallControls.svelte';
	import CallFaceView from './CallFaceView.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import PlayerNameDialog from '#lib/features/room/PlayerNameDialog.svelte';
	import { gameCallOf } from './game-call.svelte.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * This device's own face, with its microphone and camera on it (Trevor, 2026-12-17: "audio
	 * and video controls for yourself should be on your video, not separate places"). The same
	 * in every view: the middle of the board, or the column beside it.
	 */
	interface Props {
		call: VoiceCall;
		face: CallFace;
	}
	let { call, face }: Props = $props();
	// A player's name is theirs to change from their own face (Trevor, 2026-12-17: "allow
	// clicking your name in the video area"); the Storyteller is named Storyteller in the call.
	const gameCall = gameCallOf();
	const player = $derived(gameCall?.player);
	let naming = $state(false);
	// Said on your face until you are in, so a call that takes a moment never looks stuck.
	const waiting = $derived(
		!call.on || call.moderation.removed
			? undefined
			: call.status === 'connecting' || call.status === 'joining'
				? t('voice.call.joining')
				: call.keeper.reconnecting
					? t('voice.health.reconnecting')
					: undefined
	);
	/** Something stops this device from being heard or seen: the cog turns into a warning. */
	const trouble = $derived(!!(call.problem ?? call.keeper.problem) || call.keeper.silent > 0);
</script>

<span class="own" data-testid="call-own-face">
	<CallFaceView
		{face}
		speaking={call.speaking.includes(face.id)}
		onRename={player ? () => (naming = true) : undefined}
		{waiting}
	/>
	<span class="controls"
		><CallControls {call} />{#if gameCall}<IconButton
				outlined
				icon={trouble ? 'warning' : 'settings'}
				label={t(trouble ? 'voice.setup.trouble' : 'voice.setup.title')}
				data-testid="call-setup-open"
				onclick={() => (gameCall.setupOpen = true)}
			/>{/if}</span
	>
</span>
{#if player}<PlayerNameDialog bind:open={naming} {player} />{/if}

<style>
	.own {
		display: grid;
		gap: var(--space-1);
		inline-size: 100%;
	}
	/* Under the face, outside its frame, so they never cover it or your name (Trevor,
	   2026-12-17: "need better placement of controls"; mockup A). */
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		justify-content: center;
	}
</style>
