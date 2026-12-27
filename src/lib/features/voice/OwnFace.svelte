<script lang="ts">
	import type { CallFace } from './call-faces.ts';
	import CallFaceView from './CallFaceView.svelte';
	import { callWaiting } from './call-state.ts';
	import PlayerNameDialog from '#lib/features/room/PlayerNameDialog.svelte';
	import { gameCallOf } from './game-call.svelte.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * This device's own face, where it has no seat to show on: the middle of the board, or last
	 * in the column beside it. Its microphone and camera are the game screen's own (CallControls
	 * in the phone's bottom bar or the top bar; Trevor, 2026-12-22, "A: Middle of the bottom bar").
	 */
	interface Props {
		call: VoiceCall;
		face: CallFace;
		/** It fills the box it is in (CallFaceView). */
		fill?: boolean;
	}
	let { call, face, fill = false }: Props = $props();
	// A player's name is theirs to change from their own face (Trevor, 2026-12-17: "allow
	// clicking your name in the video area"); the Storyteller is named Storyteller in the call.
	const gameCall = gameCallOf();
	const player = $derived(gameCall?.player);
	let naming = $state(false);
</script>

<span class="own" data-testid="call-own-face">
	<CallFaceView
		{face}
		{fill}
		speaking={call.speaking.includes(face.id)}
		onRename={player ? () => (naming = true) : undefined}
		waiting={callWaiting(call)}
	/>
</span>
{#if player}<PlayerNameDialog bind:open={naming} {player} />{/if}

<style>
	.own {
		display: grid;
		inline-size: 100%;
		border-radius: inherit;
	}
</style>
