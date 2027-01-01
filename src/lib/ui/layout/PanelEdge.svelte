<script lang="ts" generics="V extends string">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { SIDEBAR, type Column, type Side } from './arrangement.ts';
	import { rootRem } from './beside.ts';
	import type { PanelLayout } from './panel-layout.svelte.ts';
	import { resizePanel, type Edge } from './resize-panel.ts';

	/**
	 * The edge a column's width is dragged by, on its board side, or the line two panels in a
	 * column share (plan M225). It fills whatever box it is put in. `quiet` is the one that is
	 * always there for a mouse, unseen until pointed at; Move panels shows a grip instead, for a
	 * finger or the keyboard.
	 */
	interface Props {
		layout: PanelLayout<V>;
		side: Side;
		/** The column's place on its side. */
		at: number;
		column: Column<V>;
		/** The line between the column's two panels: gives their height together, in px. */
		split?: () => number;
		quiet?: boolean;
	}
	let { layout, side, at, column, split, quiet = false }: Props = $props();

	const PERCENT = 100;
	const edge = $derived<Edge>(
		split
			? {
					along: 'y',
					size: () => ({ now: layout.share(column), least: 0, most: 1 }),
					unit: split,
					step: 0.05,
					set: (share) => layout.split(column, share),
					done: () => layout.keepSizes()
				}
			: {
					along: 'x',
					size: () => layout.limits(side, at),
					unit: () => (side === 'left' ? rootRem() : -rootRem()),
					step: 1,
					set: (width) => layout.resize(side, at, width),
					done: () => layout.keepSizes()
				}
	);
	const size = $derived(edge.size());
	const scale = $derived(split ? PERCENT : 1);
	const name = $derived(
		layout.face(column.flat().includes(SIDEBAR) && !split ? SIDEBAR : layout.front(column[0]))
			?.label ?? t('room.panels.theSidebar')
	);
</script>

{#if quiet}
	<span class="edge" data-along={edge.along} aria-hidden="true" {@attach resizePanel(() => edge)}
	></span>
{:else}
	<!-- A focusable separator is a widget (ARIA 1.2 window splitter); Svelte lists it as static. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<span
		class="edge grip"
		data-along={edge.along}
		data-testid="panel-grip"
		role="separator"
		aria-orientation={split ? 'horizontal' : 'vertical'}
		aria-label={t(split ? 'room.panels.height' : 'room.panels.width', { panel: name })}
		aria-valuemin={Math.round(size.least * scale)}
		aria-valuemax={Math.round(size.most * scale)}
		aria-valuenow={Math.round(size.now * scale)}
		tabindex="0"
		{@attach resizePanel(() => edge)}
	></span>
{/if}

<style>
	.edge {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		cursor: col-resize;
		touch-action: none;
	}
	.edge[data-along='y'] {
		cursor: row-resize;
	}
	/* The line it is dragged by, in the middle of the box. */
	.edge::after {
		content: '';
		width: 0.25rem;
		height: 100%;
		border-radius: var(--radius-full);
		background: var(--accent);
		opacity: 0;
	}
	.edge[data-along='y']::after {
		width: 100%;
		height: 0.25rem;
	}
	.edge:hover::after,
	.edge:global([data-held])::after {
		opacity: 0.6;
	}
	.grip::after {
		height: 3rem;
		opacity: 1;
	}
	.grip[data-along='y']::after {
		width: 3rem;
	}
	.grip:is(:hover, :global([data-held]))::after {
		opacity: 1;
	}
</style>
