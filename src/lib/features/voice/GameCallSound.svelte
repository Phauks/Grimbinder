<script lang="ts">
	import CallAudio from './CallAudio.svelte';
	import CallSetup from './CallSetup.svelte';
	import RecordYou from './recording/RecordYou.svelte';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * The voices of the room's call for a party game's page, and its set-up: mounted once beside
	 * its lobby and its play, so nobody drops out as one gives way to the other. Nothing with no call.
	 */
	const gameCall = gameCallOf();
</script>

{#if gameCall?.call}<CallAudio call={gameCall.call} /><RecordYou call={gameCall.call} />{/if}
{#if gameCall}<CallSetup {gameCall} />{/if}
