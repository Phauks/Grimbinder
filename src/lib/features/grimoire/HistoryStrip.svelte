<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { bookLook } from '#lib/ui/layout/book-look.svelte.ts';
	import { setOverlayLook } from '#lib/ui/primitives/overlay-look.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { Grimoire } from './grimoire.svelte.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { historyStageEnds } from './history-stages.ts';
	import { historyItems } from './history.ts';
	import HistoryLine from './HistoryLine.svelte';

	/**
	 * An ended game's board steps through its History (Trevor, 2026-10-18): Previous and Next
	 * show the board just after each change, read-only. It takes the reminder bank's place,
	 * which an ended game cannot use, so the board never moves. The double arrows go by whole
	 * night or day (plan M187, Trevor, 2026-12-24), to the board as that one left it.
	 */
	interface Props {
		grimoire: Grimoire;
	}

	let { grimoire }: Props = $props();
	// A leaf of the book beside the board (Trevor, 2027-01-01).
	const look = bookLook();
	setOverlayLook(() => look.current);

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
	const stages = $derived(historyStageEnds(items, grimoire.starts));
	const stage = $derived(stages.find((s) => s.cursor >= cursor));
	const stageBefore = $derived(stages.findLast((s) => s.cursor < cursor));
	const stageAfter = $derived(stages.find((s) => s.cursor > cursor));
	const position = $derived(stops.filter((c) => c <= cursor).length);
</script>

<!-- Left out of Export's picture, which is the board and its game info (Trevor, 2026-11-01). -->
<section
	class="strip"
	{...look.current}
	data-frame="leaf"
	aria-label="Game history"
	data-testid="history-strip"
	data-screenshot="skip"
>
	<IconButton
		icon="stageBack"
		label={t('history.stageBefore')}
		disabled={!stageBefore}
		onclick={() => stageBefore && open.goTo(stageBefore.cursor)}
	/>
	<IconButton
		icon="back"
		label="Previous change"
		disabled={previous === undefined}
		onclick={() => previous !== undefined && open.goTo(previous)}
	/>
	<div class="line" {@attach moreGlow}>
		<p aria-live="polite">
			{#if stage}<strong class="stage">{phaseText(stage.phase)}</strong>{/if}
			<span class="count"><CountBadge count={position} total={stops.length} /></span>
			{#if item}<HistoryLine parts={item.parts} characters={open.characters} />{/if}
		</p>
	</div>
	<IconButton
		icon="forward"
		label="Next change"
		disabled={next === undefined}
		onclick={() => next !== undefined && open.goTo(next)}
	/>
	<IconButton
		icon="stageForward"
		label={t('history.stageAfter')}
		disabled={!stageAfter}
		onclick={() => stageAfter && open.goTo(stageAfter.cursor)}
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
	}
	/* Fixed height: a long change scrolls inside, so stepping never moves anything. The box that
	   scrolls is the strip's own height, so its glow is at the foot of the strip and a badge's
	   tap area fits in it; a short change sits in its middle. */
	.line {
		flex: 1;
		align-self: stretch;
		display: flex;
		flex-direction: column;
		justify-content: safe center;
		min-width: 0;
		overflow-y: auto;
		scrollbar-width: none;
	}
	p {
		margin: 0;
		line-height: calc(1.6 * var(--line-spacing));
	}
	.line::-webkit-scrollbar {
		display: none;
	}
	.stage {
		margin-inline-end: var(--space-2);
		color: var(--heading);
	}
	.count {
		margin-inline-end: var(--space-2);
		font-size: 0.8rem;
	}
</style>
