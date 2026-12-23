<script lang="ts">
	// For CallBeside.svelte.test.ts: a board with a call whose people the test chooses.
	import CallBeside from './CallBeside.svelte';
	import { followGameCall } from './game-call.svelte.ts';
	import type { RemoteMedia, VoiceCall, VoiceSocket } from './voice-call.svelte.ts';

	let { socket, people }: { socket: VoiceSocket; people: { here: string[] } } = $props();
	const gameCall = followGameCall(
		() => ({ socket, code: 'ABCDEFGHI' }),
		'player',
		() => undefined
	);
	const silence = new MediaStream();
	const remote = $derived(
		people.here.map((speaker) => ({ speaker, kind: 'audio', stream: silence }) as RemoteMedia)
	);
	/** Sounds and pictures need a real call: these people are heard without one. */
	function heard(call: VoiceCall): boolean {
		Object.defineProperty(call, 'remote', { get: () => remote });
		return true;
	}
</script>

<div style:--u="1rem" style:inline-size="70rem">
	{#if gameCall.call && heard(gameCall.call)}
		<CallBeside><p data-testid="board">Board</p></CallBeside>
	{/if}
</div>
