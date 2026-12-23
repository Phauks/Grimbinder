<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import type { SavedFeedbackEntry } from '#lib/core/feedback/index.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import FeedbackSummary from './FeedbackSummary.svelte';

	/**
	 * Players' feedback over the page, for one game (the board's Game over) or a script's games
	 * (History): a Dialog on a computer, a sheet on a phone.
	 */
	interface Props {
		open: boolean;
		title: string;
		entries: readonly SavedFeedbackEntry[];
		seatOf?: (seatId: string) => number | undefined;
	}

	let { open = $bindable(), title, entries, seatOf }: Props = $props();

	const wide = new MediaQuery('min-width: 56rem', true);
</script>

{#if wide.current}
	<Dialog bind:open {title} scroll><FeedbackSummary {entries} {seatOf} /></Dialog>
{:else}
	<BottomSheet bind:open {title}><FeedbackSummary {entries} {seatOf} /></BottomSheet>
{/if}
