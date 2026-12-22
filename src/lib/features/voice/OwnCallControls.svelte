<script lang="ts">
	import CallControls from './CallControls.svelte';
	import { callSettings } from './call-settings.svelte.ts';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * This device's microphone and camera alone, while something else has the middle of the board
	 * where its own face shows (BoardCentreCall): a vote on a nomination. Nothing without a call,
	 * or with the faces beside the board, which keep their own.
	 */
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
</script>

{#if call?.on && callSettings.current.view === 'seats'}<CallControls {call} />{/if}
