<script lang="ts" module>
	/** A panel beside the content, in one of the columns (`columns`), or half of one. */
	export interface BesidePanel {
		id: string;
		/** Its name, read out for its landmark. */
		label: string;
		side: 'left' | 'right';
		/** Its place among the grid's columns, the content's counted, from 1. */
		column: number;
		half?: 'over' | 'under';
		/** Of the column's height: where it starts, and how much is its own. */
		from?: number;
		share?: number;
	}
</script>

<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { Snippet } from 'svelte';
	import type { BesidePlacement } from './beside.ts';

	/**
	 * Something shown beside a screen's content while it is on (plan E3: the player screen's
	 * Notes beside its tabs; M86: the Storyteller's Game notes and Players beside the board,
	 * Trevor 2026-11-15: "I really like seeing the notes right next to the game grim"). `side`
	 * is a column on the right with a hairline, `under` splits `room` between the content (the
	 * top three fifths, given to it as `--panel-room`) and the pane. Each scrolls on its own.
	 * The content stays where it is as the pane comes and goes, so it keeps its scroll.
	 */
	interface Props {
		/** Where the pane goes; none shows the content alone. */
		placement: BesidePlacement | undefined;
		/** The pane's name, read out for its landmark. */
		label: string;
		/** The height the two share (a CSS length); the screen's by default. */
		room?: string;
		/** The pane's own contents; leave out while it is off. With `panels`, told which it is. */
		pane?: Snippet<[string?]>;
		/**
		 * The panels to show in place of the one pane, on either side of the content (plan M225):
		 * each keeps its contents and scroll as it moves from place to place.
		 */
		panels?: readonly BesidePanel[];
		/** With `panels`: the grid's columns, and which of them is the content's. */
		columns?: { widths: string; content: number };
		/** The pane is closed down to its row of tabs: under the content, that is all it takes. */
		shut?: boolean;
		/** With `panels`: what drags a panel's edge towards the content, or the line over it. */
		edge?: Snippet<[BesidePanel, 'side' | 'line']>;
		/**
		 * Beside, the content scrolls in its own column too, in the room given, so the screen or
		 * dialog round it doesn't scroll as well (Trevor, 2026-11-18: notes stopped short and
		 * "we have two scrollbars"): one scroll bar for each column, each reaching the bottom.
		 */
		ownScroll?: boolean;
		children: Snippet;
	}

	let {
		placement,
		label,
		room,
		pane,
		panels,
		columns,
		shut = false,
		edge,
		ownScroll = false,
		children
	}: Props = $props();
	const ONE: readonly BesidePanel[] = [{ id: 'pane', label: '', side: 'right', column: 2 }];
	const placed = $derived(placement && pane ? (panels ?? ONE) : []);
	const on = $derived(placed.length ? placement : undefined);
	/** The sides on which another panel's column is right next to this one's. */
	const meets = (panel: BesidePanel) =>
		([-1, 1] as const)
			.filter((step) =>
				placed.some((other) => other.side === panel.side && other.column === panel.column + step)
			)
			.map((step) => (step < 0 ? 'left' : 'right'))
			.join(' ') || undefined;
	const halves = $derived(on === 'side' && placed.some((panel) => panel.half));

	let box = $state<HTMLElement>();
	const asides = () => [...(box?.querySelectorAll<HTMLElement>(':scope > .pane') ?? [])];
	/**
	 * What the panes take from the screen's sides and bottom, so a background fixed to the screen
	 * behind the content stops at the content's edge and is centred on it rather than on the
	 * whole screen (Trevor, 2026-11-17: "the background is not centered on the actual part on
	 * the grim"). `--beside-end` and `--beside-bottom`, for whatever is fixed inside the content;
	 * `--beside-start` where a panel or the app's sidebar is on its left.
	 */
	let taken = $state({ start: 0, end: 0, bottom: 0 });
	/** How tall a row of tabs alone is, under the content: one line of them or two. */
	let row = $state(0);
	$effect(() => {
		const at = on;
		const sides = placed.map((panel) => panel.side);
		if (!box || !at) {
			taken = { start: 0, end: 0, bottom: 0 };
			return;
		}
		const measure = () => {
			const rects = asides().map((aside) => aside.getBoundingClientRect());
			row = at === 'under' ? (rects[0]?.height ?? 0) : 0;
			// Up to the pane's edge, so the gap between the two is the content's too.
			const right = rects.filter((_, i) => sides[i] === 'right').map((rect) => rect.left);
			const left = rects.filter((_, i) => sides[i] === 'left').map((rect) => rect.right);
			const from = box?.getBoundingClientRect().left ?? 0;
			taken = {
				start: at === 'side' ? Math.max(0, from, ...left) : 0,
				end:
					at === 'side'
						? Math.max(0, window.innerWidth - Math.min(...right, window.innerWidth))
						: 0,
				bottom: at === 'under' ? Math.max(0, window.innerHeight - (rects[0]?.top ?? 0)) : 0
			};
		};
		measure();
		const resized = new ResizeObserver(measure);
		for (const aside of asides()) resized.observe(aside);
		window.addEventListener('resize', measure, { passive: true });
		return () => {
			resized.disconnect();
			window.removeEventListener('resize', measure);
		};
	});
	/** As the keyboard opens and the pane shrinks above it, the field being typed in stays shown. */
	$effect(() => {
		const viewport = window.visualViewport;
		if (!viewport || !on) return;
		const keep = () => {
			const focused = document.activeElement;
			if (focused instanceof HTMLElement && asides().some((aside) => aside.contains(focused)))
				requestAnimationFrame(() => focused.scrollIntoView({ block: 'nearest' }));
		};
		viewport.addEventListener('resize', keep);
		return () => viewport.removeEventListener('resize', keep);
	});
</script>

<div
	class="beside"
	bind:this={box}
	data-beside={on}
	data-shut={shut || undefined}
	data-halves={halves || undefined}
	data-own-scroll={(on && ownScroll) || undefined}
	style:--beside-room={room}
	style:--columns={on === 'side' ? columns?.widths : undefined}
	style:--content-column={on === 'side' ? columns?.content : undefined}
	style:--beside-start={taken.start ? `${taken.start}px` : undefined}
	style:--beside-end={taken.end ? `${taken.end}px` : undefined}
	style:--beside-row={shut && row ? `${row}px` : undefined}
	style:--beside-bottom={taken.bottom ? `${taken.bottom}px` : undefined}
>
	<div class="main" {@attach moreGlow}>{@render children()}</div>
	{#each placed as panel (panel.id)}
		<aside
			class="pane"
			{@attach moreGlow}
			aria-label={panel.label || label}
			data-testid="beside-pane"
			data-panel={panel.id}
			data-side={panel.side}
			data-half={panel.half}
			data-meets={on === 'side' ? meets(panel) : undefined}
			style:--column={on === 'side' && columns ? panel.column : undefined}
			style:--from={panel.from}
			style:--share={panel.share}
		>
			{@render pane?.(panels && panel.id)}
		</aside>
	{/each}
	{#each on === 'side' && edge ? placed : [] as panel (panel.id)}
		{#if panel.half !== 'under'}
			<div class="edge" data-side={panel.side} style:--column={panel.column}>
				{@render edge?.(panel, 'side')}
			</div>
		{:else}
			<div class="edge line" style:--column={panel.column} style:--from={panel.from}>
				{@render edge?.(panel, 'line')}
			</div>
		{/if}
	{/each}
</div>

<style>
	.beside {
		--room: var(--beside-room, var(--screen-height));
	}
	/* The content's own width, for what sizes to it rather than the screen (the board's bar). */
	.beside > .main {
		container: beside / inline-size;
	}
	.beside[data-beside] {
		display: grid;
		gap: var(--space-4);
	}
	/* --pane-width: a host's own, where its pane holds more than one column (PaneScreen). */
	.beside[data-beside='side'] {
		grid-template-columns: var(--columns, minmax(0, 1fr) var(--pane-width, minmax(18rem, 30%)));
		align-items: start;
	}
	.beside[data-beside='side'] > .main {
		grid-column: var(--content-column, auto);
		grid-row: 1 / -1;
	}
	.beside[data-beside='side'] > .pane {
		grid-column: var(--column, auto);
		grid-row: 1 / -1;
	}
	/* A game's top bar runs over the gap to the book beside it, whose cover starts at the top too,
	   so the two are one piece of leather (Trevor, 2027-01-02). */
	.beside[data-beside='side']:has(> .pane[data-side='right']) > .main {
		--to-end: var(--space-4);
	}
	.beside[data-beside='side']:has(> .pane[data-side='left']) > .main {
		--to-start: var(--space-4);
	}
	.beside[data-beside='side'] > .pane:not([data-half='under']) {
		--pane-top: 0rem;
	}
	/* Two panels sharing a column: the one below sticks where the other ends, so there is always
	   that much to stick in. */
	.beside[data-halves] {
		grid-template-rows: minmax(var(--room), auto);
	}
	.beside[data-halves] > .pane[data-half='under'] {
		border-top: 1px solid var(--border); /* px-ok: a hairline, as the bar's */
	}
	.pane {
		/* Headings pin to the top of the pane, which scrolls itself. */
		--pin-top: 0rem;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	/* With the on-screen keyboard up (keyboard-inset.ts), the pane ends above it and starts at
	   the top of what is shown, so a note being typed in it stays in view (Trevor, 2026-11-16). */
	.beside[data-beside='side'] > .pane {
		--from: 0;
		--shown: calc(var(--room) - var(--keyboard-inset, 0rem) - var(--keyboard-top, 0rem));
		position: sticky;
		top: calc(var(--keyboard-top, 0rem) + var(--from) * var(--shown));
		box-sizing: border-box;
		height: calc(var(--share, 1) * var(--shown));
		padding-inline-start: var(--space-3);
		border-inline-start: 1px solid var(--border); /* px-ok: a hairline, as the bar's */
	}
	.beside[data-beside='side'] > .pane[data-side='left'] {
		border-inline: 0 1px solid var(--border); /* px-ok: a hairline, as the bar's */
	}
	/* In the gap between a column and what is nearer the board, or on the line between two panels,
	   as long as the column: only a mouse can hit it, so only a mouse gets it (PanelEdge). */
	.edge {
		/* Under the top bar, whose last button is in the gap. */
		--under: var(--under-bar, 0rem);
		position: sticky;
		top: var(--under);
		z-index: var(--z-raised);
		display: none;
		grid-column: var(--column);
		grid-row: 1 / -1;
		align-self: start;
		justify-self: start;
		width: var(--space-4);
		height: calc(var(--room) - var(--under));
		margin-inline-start: calc(-1 * var(--space-4));
	}
	.edge[data-side='left'] {
		justify-self: end;
		margin-inline: 0 calc(-1 * var(--space-4));
	}
	.edge.line {
		top: calc(var(--from) * var(--room) - var(--space-1));
		justify-self: stretch;
		width: auto;
		height: var(--space-2);
		margin-inline: 0;
	}
	@media (pointer: fine) {
		.edge {
			display: block;
		}
	}
	/* Over the host's side margin (--beside-edge, a wide Page's gutter) to the screen's edge, so
	   its scroll bar runs down the edge rather than boxed inside the page (Trevor, 2026-12-16:
	   "constrained right scrollbar area"). A host that keeps no margin there sets none. */
	.beside[data-beside='side'] > .pane {
		margin-inline-end: calc(-1 * var(--beside-edge, 0rem));
		padding-inline-end: min(var(--beside-edge, 0rem), var(--space-3));
	}
	/* Under, the pane keeps its two fifths and the content above gives up what the keyboard
	   covers, so the pane sits just above the keyboard. Only that: what the browser scrolled up
	   (--keyboard-top) goes off the content's top, and the pane still ends at the keyboard. */
	.beside[data-beside='under'] {
		--kept: var(--keyboard-inset, 0rem);
		gap: 0;
		height: calc(var(--room) - var(--kept));
		grid-template-rows: minmax(0, 1fr) calc(0.4 * var(--room));
	}
	.beside[data-beside='under'] > .main {
		--panel-room: max(0rem, calc(0.6 * var(--room) - var(--space-2) - var(--kept)));
		--pin-top: 0rem;
		min-height: 0;
		overflow-y: auto;
	}
	.beside[data-beside='under'][data-shut] {
		grid-template-rows: minmax(0, 1fr) auto;
		& > .main {
			--panel-room: max(0rem, calc(var(--room) - var(--kept) - var(--beside-row, 0rem)));
		}
	}
	/* Typing in the content instead (the bank's search): the pane gives up what the keyboard
	   covers, so the content keeps its room above the keyboard. */
	.beside[data-beside='under']:not([data-shut]):has(> .main:focus-within) {
		grid-template-rows: minmax(0, 1fr) max(0rem, calc(0.4 * var(--room) - var(--kept)));
	}
	.beside[data-beside='under']:not([data-shut]):has(> .main:focus-within) > .main {
		--panel-room: max(0rem, calc(0.6 * var(--room) - var(--space-2)));
	}
	/* Each column scrolls itself in the room given, the pane beside the content to its foot.
	   The content's scroll box reaches out by the sheets' bleed (PlayerScriptTabs), with that
	   room given back inside, so nothing is clipped or scrolls sideways. */
	.beside[data-beside='side'][data-own-scroll] {
		--kept: calc(var(--keyboard-inset, 0rem) + var(--keyboard-top, 0rem));
		height: calc(var(--room) - var(--kept));
		grid-template-rows: minmax(0, 1fr);
		align-items: stretch;
	}
	.beside[data-beside='side'][data-own-scroll] > .main {
		--panel-room: calc(var(--room) - var(--kept));
	}
	.beside[data-own-scroll] > .main {
		--pin-top: 0rem;
		min-height: 0;
		margin-inline: calc(-1 * var(--space-3));
		padding-inline: var(--space-3);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.beside[data-beside='side'][data-own-scroll] > .pane {
		position: static;
		height: auto;
	}
	/* Each column scrolls itself, so the screen never does: the room the page keeps for its own
	   scroll bar (base.css) would only stand empty beside the pane's. */
	:global(html:has(.beside[data-beside='side'][data-own-scroll])) {
		scrollbar-gutter: auto;
	}
	.beside[data-beside='under'] > .pane {
		border-top: 1px solid var(--border); /* px-ok: a hairline, as the bar's */
	}
</style>
