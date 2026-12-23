<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { Grimoire } from './grimoire.svelte.ts';
	import { historyItems } from './history.ts';
	import HistoryLine from './HistoryLine.svelte';

	/**
	 * An ended game's board steps through its History (Trevor, 2026-10-18): Previous and Next
	 * show the board just after each change, read-only. It takes the reminder bank's place,
	 * which an ended game cannot use, so the board never moves.
	 */
	interface Props {
		grimoire: Grimoire;
	}

	let { grimoire }: Props = $props();

	const open = $derived(grimoire.open);
	const cursor = $derived(open.session.log.cursor);
	/** The last change the game kept; later (undone) entries are not part of it. */
	const last = $derived(open.savedCursor);
	const items = $derived(historyItems(open.session.log.entries, last, open.characters));
	/** Oldest first: the points Previous and Next step between (a draw and its confirmation are one). */
	const stops = $derived(items.map((i) => i.cursor).reverse());
	const item = $derived(items.find((i) => i.cursor === cursor));
	const previous = $derived(stops.findLast((c) => c < cursor));
	const next = $derived(stops.find((c) => c > cursor));
	const position = $derived(stops.filter((c) => c <= cursor).length);
</script>

<!-- Left out of Export's picture, which is the board and its game info (Trevor, 2026-11-01). -->
<section class="strip" aria-label="Game history" data-testid="history-strip" data-screenshot="skip">
	<IconButton
		icon="back"
		label="Previous change"
		disabled={previous === undefined}
		onclick={() => previous !== undefined && open.goTo(previous)}
	/>
	<p class="line" {@attach moreGlow} aria-live="polite">
		<span class="count"><CountBadge count={position} total={stops.length} /></span>
		{#if item}<HistoryLine parts={item.parts} characters={open.characters} />{/if}
	</p>
	<IconButton
		icon="forward"
		label="Next change"
		disabled={next === undefined}
		onclick={() => next !== undefined && open.goTo(next)}
	/>
</section>

<style>
	.strip {
		position: absolute;
		left: 0;
		right: 0;
		top: calc(100% + var(--space-2));
		z-index: var(--z-above-2);
		display: flex;
		align-items: center;
		gap: var(--space-1);
		height: var(--tray-h);
		box-sizing: border-box;
		padding: var(--space-1);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--board-bar-background);
	}
	/* Fixed height: a long change scrolls inside, so stepping never moves anything. */
	.line {
		flex: 1;
		min-width: 0;
		max-height: 100%;
		margin: 0;
		overflow-y: auto;
		line-height: calc(1.6 * var(--line-spacing));
		scrollbar-width: none;
	}
	.line::-webkit-scrollbar {
		display: none;
	}
	.count {
		margin-inline-end: var(--space-2);
		font-size: 0.8rem;
	}
</style>
