<script lang="ts" module>
	import { MediaQuery } from 'svelte/reactivity';

	/** A computer window: room for two columns beside an open sidebar. */
	const computer = new MediaQuery('min-width: 75rem', true);
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { columnScroll } from './column-scroll.ts';

	/**
	 * Parts side by side, each scrolling on its own with its scroll bar at its own edge, in the
	 * height the screen or dialog gives, which doesn't scroll as well (Trevor, 2026-12-23: "We
	 * need to centralize how we scroll when there are parallel components, but also allow for
	 * scrolling outside of those if necessary"). The wheel outside them, and the keyboard:
	 * column-scroll.ts. A window too short to read them in scrolls as a page (Page's floor).
	 *
	 * Where they aren't side by side (`on` false) they are one under the other in the page's
	 * own flow and nothing in here scrolls.
	 *
	 * Page gives it the rest of the window; in a dialog, everything between its body and this
	 * passes the height on.
	 */
	interface Props {
		/** The columns' widths side by side, as `grid-template-columns`. */
		template: string;
		/** Whether they are side by side; on a computer window by default. */
		on?: boolean;
		/** Before the main column (above it when stacked). */
		start?: Snippet;
		/** After it (under it when stacked), with its landmark's name. */
		end?: Snippet;
		endLabel?: string;
		endTestid?: string;
		/**
		 * That column holds one card that scrolls inside, under its own heading (PageSection
		 * `card scroll`), rather than scrolling whole. The part that scrolls is marked
		 * `data-column-scroll`.
		 */
		startCard?: boolean;
		/** The main column fills its height and never scrolls (a picture, a board). */
		mainCard?: boolean;
		endCard?: boolean;
		/**
		 * Stacked, the start's pieces join the page's flow (Page's `sideFlow`), or every column's,
		 * so their `order` can mix them (a Workshop item's Play between its gallery and its tabs).
		 */
		flow?: 'start' | 'all';
		/**
		 * On a `full` page: the columns reach its edges and each other with a line between them,
		 * and each part brings its own padding (Trevor, 2026-12-23: "might as well use full space").
		 */
		joined?: boolean;
		children: Snippet;
	}

	let {
		template,
		on = computer.current,
		start,
		end,
		endLabel,
		endTestid,
		startCard = false,
		mainCard = false,
		endCard = false,
		flow,
		joined = false,
		children
	}: Props = $props();
</script>

<div
	class="columns"
	class:joined
	data-side-by-side={on ? '' : undefined}
	data-flow={flow}
	style:--columns={template}
	{@attach on ? columnScroll : undefined}
>
	{#if start}
		<div
			class="column start"
			class:card={startCard}
			data-column-scroll={on && !startCard ? '' : undefined}
			{@attach moreGlow}
		>
			{@render start()}
		</div>
	{/if}
	<div
		class="column"
		class:card={mainCard}
		data-main
		data-column-scroll={on && !mainCard ? '' : undefined}
		{@attach moreGlow}
	>
		{@render children()}
	</div>
	{#if end}
		<aside
			class="column"
			class:card={endCard}
			aria-label={endLabel}
			data-testid={endTestid}
			data-column-scroll={on && !endCard ? '' : undefined}
			{@attach moreGlow}
		>
			{@render end()}
		</aside>
	{/if}
</div>

<style>
	.columns {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		min-width: 0;
	}
	.column {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		min-width: 0;
	}
	.column.start {
		gap: var(--space-2);
	}
	[data-flow]:not([data-side-by-side]) > .start,
	[data-flow='all']:not([data-side-by-side]) > .column {
		display: contents;
	}
	.columns[data-side-by-side] {
		flex: 1;
		grid-template-columns: var(--columns);
		grid-template-rows: minmax(0, 1fr);
		column-gap: var(--space-5);
		height: 100%;
		min-height: 0;
	}
	/* The scroll box reaches out as far as a type's band does (Collapsible), with that room given
	   back inside, so nothing is clipped. Its top is where a pinned heading stops. */
	.columns[data-side-by-side] > .column {
		--app-top: 0rem;
		--pin-top: 0rem;
		/* What is placed in it (a hidden input) scrolls with it, rather than making the page longer. */
		position: relative;
		min-height: 0;
		margin-inline: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
		padding-bottom: var(--space-3);
		overflow-y: auto;
		/* Room kept for the scroll bar, so nothing moves as it comes and goes. */
		scrollbar-gutter: stable;
	}
	.columns[data-side-by-side] > .column.card {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		scrollbar-gutter: auto;
	}
	.columns.joined {
		gap: 0;
	}
	.columns.joined[data-side-by-side] > .column {
		margin-inline: 0;
		padding: 0;
	}
	.columns.joined[data-side-by-side] > .column + .column {
		border-inline-start: var(--column-line, var(--card-border));
	}
	/* Each column scrolls itself, so the screen doesn't: the room the page keeps for its own
	   scroll bar (base.css) would stand empty beside them. Not for columns in a dialog. */
	:global(html:has(main .columns[data-side-by-side])) {
		scrollbar-gutter: auto;
	}
</style>
