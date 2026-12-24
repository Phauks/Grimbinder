<script lang="ts">
	// For CallSetup.svelte.test.ts: a game screen's call over a room socket the test plays.
	import CallControls from './CallControls.svelte';
	import CallSetup from './CallSetup.svelte';
	import CallView from './CallView.svelte';
	import { followGameCall } from './game-call.svelte.ts';
	import type { VoiceSocket } from './voice-call.svelte.ts';

	let { socket, code = 'ABCDEFGHI' }: { socket: VoiceSocket; code?: string } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code }),
		'player',
		() => undefined
	);
</script>

{#if gameCall.call}<CallView /><CallControls call={gameCall.call} />{/if}
<CallSetup {gameCall} />
