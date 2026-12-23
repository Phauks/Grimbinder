<script lang="ts">
	// For RecordYou.svelte.test.ts: a player's Call view and the Record you dialog over a room
	// socket the test plays, with the 18 or over question the root layout mounts.
	import AdultDialog from '#lib/features/account/AdultDialog.svelte';
	import CallView from '../CallView.svelte';
	import { followGameCall } from '../game-call.svelte.ts';
	import type { VoiceSocket } from '../voice-call.svelte.ts';
	import RecordYou from './RecordYou.svelte';

	let { socket }: { socket: VoiceSocket } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code: 'ABCDEFGHI' }),
		'player',
		() => undefined,
		true
	);
</script>

<CallView />
{#if gameCall.call}<RecordYou call={gameCall.call} />{/if}
<AdultDialog />
