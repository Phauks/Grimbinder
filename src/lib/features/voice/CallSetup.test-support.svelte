<script lang="ts">
	// For CallSetup.svelte.test.ts: a game screen's call over a room socket the test plays.
	import CallSetup from './CallSetup.svelte';
	import CameraViewMenu from './CameraViewMenu.svelte';
	import { followGameCall } from './game-call.svelte.ts';
	import type { VoiceSocket } from './voice-call.svelte.ts';

	let { socket }: { socket: VoiceSocket } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code: 'ABCDEFGHI' }),
		'player',
		() => undefined
	);
</script>

{#if gameCall.call}<CameraViewMenu />{/if}
<CallSetup {gameCall} />
