<script lang="ts">
	// For CallSetup.svelte.test.ts: a game screen's call over a room socket the test plays.
	import CallSetup from './CallSetup.svelte';
	import OwnFace from './OwnFace.svelte';
	import { ownFace } from './call-faces.ts';
	import { facesOf } from './faces-of.ts';
	import { followGameCall } from './game-call.svelte.ts';
	import type { VoiceSocket } from './voice-call.svelte.ts';

	let { socket }: { socket: VoiceSocket } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code: 'ABCDEFGHI' }),
		'player',
		() => undefined
	);
</script>

{#if gameCall.call}<OwnFace call={gameCall.call} face={ownFace(facesOf(gameCall.call))} />{/if}
<CallSetup {gameCall} />
