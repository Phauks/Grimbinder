<script lang="ts">
	import type { VoiceCall } from '../voice-call.svelte.ts';

	/**
	 * What a stream of this game asks of this device (StreamHere), downloaded once there is one. It
	 * stays from then on: it remembers whose stream it asked about, and what the stream's end asks of
	 * it comes after the stream.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();

	let streamed = $state(false);
	$effect(() => {
		if (call.stream?.live) streamed = true;
	});
</script>

{#if streamed}{#await import('./StreamHere.svelte') then { default: StreamHere }}<StreamHere
			{call}
		/>{/await}{/if}
