<script lang="ts">
	// For RecordYou.svelte.test.ts and streaming/StreamThis.svelte.test.ts: a player's Call view,
	// the shared mark and the Record you and being streamed dialogs over a room
	// socket the test plays, with the 18 or over question the root layout mounts.
	import AdultDialog from '#lib/features/account/AdultDialog.svelte';
	import CallView from '../CallView.svelte';
	import LiveMark from '../LiveMark.svelte';
	import StreamedYou from '../streaming/StreamedYou.svelte';
	import { followGameCall } from '../game-call.svelte.ts';
	import type { VoiceSocket } from '../voice-call.svelte.ts';
	import RecordYou from './RecordYou.svelte';

	let { socket }: { socket: VoiceSocket } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code: '482913' }),
		'player',
		() => undefined
	);
</script>

<CallView />
{#if gameCall.call}<RecordYou call={gameCall.call} /><StreamedYou call={gameCall.call} />{/if}
<LiveMark />
<AdultDialog />
