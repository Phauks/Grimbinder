<script lang="ts">
	import type { Snippet } from 'svelte';
	import { joinPanel } from './panel.ts';

	interface Props {
		/** The page's first content: on a phone it starts right under the page's header. */
		first?: boolean;
		/** No taller than its box: its one section scrolls under its heading. */
		scroll?: boolean;
		/** Beside `children` where there is room for two columns, else under them. */
		second?: Snippet;
		/** `PageSection`s, each `card`; anything else in it brings its own `--panel-inset`. */
		children: Snippet;
	}

	let { first = false, scroll = false, second, children }: Props = $props();
	joinPanel();
</script>

<!-- One raised panel for a run of sections, a line between them (Trevor, 2026-12-23: picked
     "A: One panel"). On a phone it runs from edge to edge of the page. Never a box in a box: a
     list inside a section has lines, not a border of its own. -->
<div class="panel" class:first class:scroll class:two={!!second}>
	<div class="box">
		<div class="run">{@render children()}</div>
		{#if second}<div class="run">{@render second()}</div>{/if}
	</div>
</div>

<style>
	/* `Page` sets the `--panel-` parts on a phone: over its gutters, with no sides or corners.
	   Anywhere else (a sheet, a pane) a panel keeps its box. */
	.panel {
		--panel-inset: var(--panel-page-inset, var(--space-4));
		min-width: 0;
		margin-inline: var(--panel-reach, 0rem);
	}
	.box {
		border: var(--card-border);
		border-inline: var(--panel-side, var(--card-border));
		border-radius: var(--panel-radius, var(--card-radius));
		background: var(--card-background);
	}
	.first {
		margin-top: var(--panel-lift, 0rem);
	}
	.first .box {
		border-top: var(--panel-side, var(--card-border));
	}
	.run {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		min-width: 0;
	}
	.run > :global(* + *),
	.run + .run {
		border-top: var(--card-border);
	}
	.scroll,
	.scroll .box,
	.scroll .run {
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		align-content: stretch;
		min-height: 0;
	}
	.two {
		container: panel / inline-size;
	}
	@container panel (min-width: 52rem) {
		.box {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.run + .run {
			border-top: 0;
			border-inline-start: var(--card-border);
		}
	}
</style>
