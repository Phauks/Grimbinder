<script lang="ts">
	// For CaptionsStrip.svelte.test.ts: a game screen's captions over a room socket the test plays.
	import { untrack } from 'svelte';
	import CallSetup from './CallSetup.svelte';
	import CaptionsStrip from './CaptionsStrip.svelte';
	import { followGameCall } from './game-call.svelte.ts';
	import type { VoiceSocket } from './voice-call.svelte.ts';

	/** `alone`: a game with no Storyteller. */
	let { socket, alone = false }: { socket: VoiceSocket; alone?: boolean } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code: 'ABCDEFGHI' }),
		'player',
		() => undefined,
		untrack(() => !alone)
	);
</script>

<!-- The strip's height counts in the app's spacing, which tests don't load. -->
<div style:--space-2="0.5rem" style:--space-3="0.75rem" style:--line-spacing="1">
	{#if gameCall.call && gameCall.captioned}<CaptionsStrip call={gameCall.call} />{/if}
</div>
<CallSetup {gameCall} />
