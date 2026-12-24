<script lang="ts">
	import CallSetup from './CallSetup.svelte';
	import CaptionsStrip from './CaptionsStrip.svelte';
	import TranscriptView from './TranscriptView.svelte';
	import { followGameCall, type TableNow } from './game-call.svelte.ts';
	import type { VoiceSocket } from './voice-call.svelte.ts';

	/** The Transcript of a room's call, with the game on its table, as a game screen mounts it. */
	let {
		socket,
		code = 'ABCDEFGHI',
		table
	}: { socket: VoiceSocket; code?: string; table: { now: TableNow } } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code }),
		'player',
		() => undefined,
		() => table.now
	);
</script>

<!-- A pane's height and the app's spacing, which tests don't load. -->
<div
	style:block-size="30rem"
	style:--space-2="0.5rem"
	style:--space-3="0.75rem"
	style:--line-spacing="1"
>
	<TranscriptView />
</div>
{#if gameCall.call && gameCall.captioned}<CaptionsStrip call={gameCall.call} />{/if}
<CallSetup {gameCall} />
