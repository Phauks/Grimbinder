<script lang="ts">
	import type { CallFace } from './call-faces.ts';
	import CallControls from './CallControls.svelte';
	import CallFaceView from './CallFaceView.svelte';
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
</script>

<span class="own" data-testid="call-own-face">
	<CallFaceView
		{face}
		speaking={call.speaking.includes(face.id)}
		onRename={player ? () => (naming = true) : undefined}
	/>
	<span class="controls"><CallControls {call} /></span>
</span>
{#if player}<PlayerNameDialog bind:open={naming} {player} />{/if}

<style>
	.own {
		position: relative;
		display: block;
		inline-size: 100%;
	}
	/* Along the top, clear of the name at the foot. */
	.controls {
		position: absolute;
		inset-inline: 0;
		inset-block-start: var(--space-1);
		display: flex;
		justify-content: center;
		z-index: var(--z-above);
	}
</style>
