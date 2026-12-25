<script lang="ts">
	// For CallBeside.test-support.svelte: the middle of its board, as a game's own.
	import BoardCentreCall from './BoardCentreCall.svelte';
	import { boardFirst } from './board-first.svelte.ts';

	let { vote, middle }: { vote: boolean; middle: boolean } = $props();
	boardFirst(() => vote);
</script>

{#if middle && !vote}<BoardCentreCall
		points={[]}
		size={40}
		board={{ width: 800, height: 600 }}
	/>{/if}
