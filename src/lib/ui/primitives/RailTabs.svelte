<script lang="ts" generics="T extends string">
	import { Tabs } from '@ark-ui/svelte/tabs';
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import CountBadge from './CountBadge.svelte';
	import { keepTabs } from './kept-tabs.ts';
	import { useLook } from '#lib/ui/themes/look.ts';

	/**
	 * Every view of a pane in one rail, an icon over its name, one tap each (Trevor, 2026-12-22,
	 * picked "A: one side rail" over two rows of tabs). It runs down the pane's left; in a wide,
	 * short pane (under the board on an upright tablet) it runs along the top instead. A line
	 * parts each group from the next. On a window too short for them all it scrolls, glowing at the
	 * edge that has more. The panels keep their place once shown, as Tabs' do. The app's menu is
	 * the same rail, on the other side of the screen (NavList; Trevor, 2026-12-23).
	 */
	interface Props {
		value?: T;
		groups: {
			value: T;
			label: string;
			icon: IconSlot;
			/** Things waiting in the view, as a CountBadge on its icon (none at 0). */
			count?: number;
			/** The count in the accent colour, when it needs attention. */
			warn?: boolean;
		}[][];
		/** Renders the panel for one view. */
		panel: Snippet<[T]>;
		/** The rail's name, read out. */
		label: string;
		/** Down the left, or along the top. */
		along?: 'left' | 'top';
		/** Only the rail shows, with no view open; pressing any opens it. */
		shut?: boolean;
	}

	let { value = $bindable(), groups, panel, label, along = 'left', shut = false }: Props = $props();

	/** With no view open, the keyboard comes in at the first. */
	const FIRST = { tabindex: 0 };
	const views = $derived(groups.flat());
	const keep = keepTabs<T>();
	const panels = $derived(keep(views.map((view) => view.value)));
	const look = useLook();

	/**
	 * On a window too short for every view, the chosen one is always on screen. Along the top,
	 * `data-open-above` says another row of tabs is under it, so it doesn't meet its view.
	 */
	function followChosen(list: HTMLElement) {
		void value;
		// Once the tabs have marked it, and again when the window gets shorter.
		const sized = new ResizeObserver(() => {
			const chosen = list.querySelector<HTMLElement>(':scope > [data-selected]');
			chosen?.scrollIntoView({ block: 'nearest' });
			const last = list.querySelector<HTMLElement>(':scope > [data-part="trigger"]:last-of-type');
			list.toggleAttribute(
				'data-open-above',
				along === 'top' && !!chosen && !!last && last.offsetTop > chosen.offsetTop
			);
		});
		sized.observe(list);
		return () => sized.disconnect();
	}
</script>

<div class="rail-tabs" data-along={along} data-style={look.current.tabs}>
	<Tabs.Root
		value={shut ? null : (value ?? views[0]?.value)}
		onValueChange={(details) => (value = details.value as T)}
		orientation={along === 'left' ? 'vertical' : 'horizontal'}
		activationMode={shut ? 'manual' : 'automatic'}
		lazyMount
	>
		<Tabs.List aria-label={label} {@attach moreGlow} {@attach followChosen}>
			{#each groups as group, i (i)}
				{#each group as view, j (view.value)}
					<Tabs.Trigger
						value={view.value}
						data-group={i}
						{...shut && !i && !j ? FIRST : {}}
						data-group-start={(i > 0 && j === 0) || undefined}
					>
						<span class="icon">
							<Icon name={view.icon} weight={view.value === value && !shut ? 'fill' : undefined} />
						</span><span>{view.label}</span>{#if view.count}<span class="count"
								><CountBadge count={view.count} warn={view.warn} /></span
							>{/if}
					</Tabs.Trigger>
				{/each}
			{/each}
			<Tabs.Indicator />
		</Tabs.List>
		{#each panels as { value: view, here } (view)}
			<Tabs.Content value={view}
				>{#if here}{@render panel(view)}{/if}</Tabs.Content
			>
		{/each}
	</Tabs.Root>
</div>

<style>
	/* Child selectors throughout, so tabs inside a view keep their own look (Tabs.svelte). */
	.rail-tabs,
	.rail-tabs > :global([data-part='root']) {
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	.rail-tabs[data-along='top'] > :global([data-part='root']) {
		flex-direction: column;
	}
	.rail-tabs > :global([data-part='root'] > [data-part='list']) {
		position: relative;
		display: flex;
		flex: none;
		gap: 0;
		scrollbar-width: none;
	}
	.rail-tabs[data-along='left'] > :global([data-part='root'] > [data-part='list']) {
		flex-direction: column;
		/* `--rail-width` for a narrower one (the app's menu). */
		width: var(--rail-width, calc(4.25 * var(--u)));
		overflow: hidden auto;
	}
	/* All on one row; at a large text size the names that don't fit go to a second. */
	.rail-tabs[data-along='top'] > :global([data-part='root'] > [data-part='list']) {
		flex-wrap: wrap;
	}
	.rail-tabs > :global([data-part='root'] > [data-part='list'] > [data-part='trigger']) {
		position: relative;
		z-index: var(--z-above);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: calc(0.125 * var(--u));
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--on-surface-muted);
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
		font-size: 0.75rem;
		line-height: calc(1.2 * var(--line-spacing));
		cursor: pointer;
	}
	/* Tall while the pane is, down to a tap target each on a short laptop. */
	.rail-tabs[data-along='left']
		> :global([data-part='root'] > [data-part='list'] > [data-part='trigger']) {
		flex: 0 1 calc(3.25 * var(--u));
		min-width: 0;
	}
	.rail-tabs[data-along='top']
		> :global([data-part='root'] > [data-part='list'] > [data-part='trigger']) {
		flex: 1 1 var(--tap-target);
		min-height: calc(3.25 * var(--u));
	}
	.rail-tabs
		> :global([data-part='root'] > [data-part='list'] > [data-part='trigger'][data-selected]) {
		color: var(--heading);
		-webkit-text-stroke: var(--chosen-stroke);
	}
	/* The chosen view's fill, sliding between them as every tab's mark does. */
	.rail-tabs > :global([data-part='root'] > [data-part='list'] > [data-part='indicator']) {
		top: var(--top);
		left: var(--left);
		width: var(--width);
		height: var(--height);
		border-radius: var(--radius-sm);
		background: var(--surface-selected);
	}
	/* The theme's other tab styles, as Tabs draws them; a folder's tab opens towards its view. */
	.rail-tabs[data-style='folder'] > :global([data-part='root'] > [data-part='list']) {
		background: var(--surface);
		box-shadow: inset 0 -1px 0 var(--button-edge);
	}
	.rail-tabs[data-style='folder'][data-along='left']
		> :global([data-part='root'] > [data-part='list']) {
		box-shadow: inset -1px 0 0 var(--button-edge);
	}
	.rail-tabs[data-style='folder']
		> :global([data-part='root'] > [data-part='list'] > [data-part='indicator']) {
		border: 1px solid var(--button-edge);
		border-bottom: 0;
		border-radius: var(--radius-md) var(--radius-md) 0 0;
		background: var(--surface-raised);
	}
	.rail-tabs[data-style='folder'][data-along='left']
		> :global([data-part='root'] > [data-part='list'] > [data-part='indicator']) {
		border-bottom: 1px solid var(--button-edge);
		border-right: 0;
		border-radius: var(--radius-md) 0 0 var(--radius-md);
	}
	.rail-tabs[data-style='filled']
		> :global([data-part='root'] > [data-part='list'] > [data-part='indicator']) {
		border-radius: var(--radius-md);
		background: var(--accent);
	}
	.rail-tabs[data-style='filled']
		> :global([data-part='root'] > [data-part='list'] > [data-part='trigger'][data-selected]) {
		color: var(--on-accent);
	}
	/* The line between two groups. */
	.rail-tabs[data-along='left']
		> :global([data-part='root'] > [data-part='list'] > [data-group-start]) {
		margin-top: calc(2 * var(--space-1));
	}
	.rail-tabs[data-along='top']
		> :global([data-part='root'] > [data-part='list'] > [data-group-start]) {
		margin-inline-start: calc(2 * var(--space-1));
	}
	.rail-tabs > :global([data-part='root'] > [data-part='list'] > [data-group-start])::before {
		content: '';
		position: absolute;
		background: var(--border);
	}
	.rail-tabs[data-along='left']
		> :global([data-part='root'] > [data-part='list'] > [data-group-start])::before {
		inset: calc(-1 * var(--space-1)) 0 auto;
		height: 1px;
	}
	.rail-tabs[data-along='top']
		> :global([data-part='root'] > [data-part='list'] > [data-group-start])::before {
		inset: 0 auto 0 calc(-1 * var(--space-1));
		width: 1px;
	}
	/* A tablet on its side has room for all sixteen views once only the line parts the groups. */
	@media (max-height: 49em) {
		.rail-tabs[data-along='left']
			> :global([data-part='root'] > [data-part='list'] > [data-group-start]) {
			margin-top: 0;
		}
		.rail-tabs[data-along='left']
			> :global([data-part='root'] > [data-part='list'] > [data-group-start])::before {
			inset-block-start: 0;
		}
	}
	.icon {
		display: inline-flex;
		font-size: 1.3rem;
	}
	.count {
		position: absolute;
		top: var(--space-1);
		inset-inline-start: 55%;
		font-size: 0.65rem;
	}
	.rail-tabs > :global([data-part='root'] > [data-part='content']:not([hidden])) {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		padding-top: 0;
	}
</style>
