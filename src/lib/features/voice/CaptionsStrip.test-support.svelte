<script lang="ts">
	// For CaptionsStrip.svelte.test.ts: a game screen's captions over a room socket the test plays.
	import CallSetup from './CallSetup.svelte';
	import CaptionsStrip from './CaptionsStrip.svelte';
	import { followGameCall } from './game-call.svelte.ts';
	import type { VoiceSocket } from './voice-call.svelte.ts';

	let { socket }: { socket: VoiceSocket } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code: 'ABCDEFGHI' }),
		'player',
		() => undefined
	);
</script>

<!-- The strip's height counts in the app's spacing and icon size, which tests don't load. -->
<div
	style:--icon-size="1.5rem"
	style:--space-2="0.5rem"
	style:--space-3="0.75rem"
	style:--line-spacing="1"
>
	{#if gameCall.call && gameCall.captioned}<CaptionsStrip call={gameCall.call} />{/if}
</div>
<CallSetup {gameCall} />
