<script lang="ts" generics="T extends string">
	import { Tabs } from '@ark-ui/svelte/tabs';
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Menu from './Menu.svelte';
	import { fillToBottom } from './tabs-fill.ts';
	import BesidePane from '#lib/ui/layout/BesidePane.svelte';
	import CountBadge from './CountBadge.svelte';
	import { fitEvenTabs, fitTabs } from './tabs-fit.ts';
	import { keepTabs } from './kept-tabs.ts';
	import { useLook } from '#lib/ui/themes/look.ts';

	interface Props {
		value?: T;
		/**
		 * `icon` draws over the label in a bottom bar; with `iconOnly`, in place of the label on
		 * a top row, the label then only read out (a Search tab beside named ones).
		 */
		tabs: {
			value: T;
			label: string;
			icon?: IconSlot;
			iconOnly?: boolean;
			/** Things waiting under the tab, as a CountBadge after its name (none at 0). */
			count?: number;
			/** The count in the accent colour, when it needs attention. */
			warn?: boolean;
		}[];
		/**
		 * Renders the panel for one tab. Leave out for the bar alone, its host showing what is
		 * chosen itself (PaneScreen's bar on a phone, over a board that stays laid out).
		 */
		panel?: Snippet<[T]>;
		label?: string;
		/**
		 * Every panel takes the tallest one's height, so switching tabs never moves what is
		 * under or around them (Trevor's no-reflow rule; a dialog's tabs keep its size).
		 */
		steady?: boolean;
		/**
		 * `bottom`: the tabs sit in a bar along the bottom of the screen or dialog, an icon over
		 * each label, and stay there while the panel scrolls (Trevor, 2026-10-31: the player
		 * screen's tabs). The chosen tab's icon is filled, gold and a little larger, with no
		 * line or pill.
		 */
		placement?: 'top' | 'bottom';
		/**
		 * Less space either side of each tab's name, so more tabs fit on the row before any
		 * move into ⋯ (the token editor's four on a phone). The tabs still share the row.
		 */
		dense?: boolean;
		/**
		 * Top tabs only: the tabs sit in one rounded track and the chosen one is a gold pill
		 * that slides between them, as the gold section pills below them (Trevor, 2026-11-17,
		 * picked "B Segmented track"; Join game's Private and Public).
		 */
		segmented?: boolean;
		/**
		 * Top tabs only: every tab is one of this many equal shares of the row, whatever its name
		 * (Trevor, 2027-01-02: "Widths and sizes of ribbons should all be the same, regardless of
		 * text width"), so rows given the same number match. A longer name makes its row's words
		 * smaller; past that the shares widen. A count stands on its tab's corner.
		 */
		even?: number;
		/**
		 * Bottom bar only: a button at the end of the bar, drawn as a tab is and filled while
		 * on, that shows `aside` beside whichever tab is chosen (the player screen's Notes
		 * beside its Script or Grim, plan E3).
		 */
		toggle?: { label: string; icon: IconSlot; pressed: boolean; onToggle: () => void };
		/**
		 * Bottom bar only: three buttons to use, not tabs, in the middle of the bar, with three tabs'
		 * share of its width (the call's microphone, camera and React).
		 */
		middle?: Snippet;
		/**
		 * Shown with every panel while `toggle` is on: `side` is a column on the right, `under`
		 * splits the room above the bar between the panel and it. Each scrolls on its own and
		 * ends above the bar, so nothing goes under it. Shown once, so it keeps its scroll and
		 * what is being typed in it when the tab changes.
		 */
		aside?: { content: Snippet; placement: 'side' | 'under' };
	}

	let {
		value = $bindable(),
		tabs,
		panel,
		label,
		steady = false,
		placement = 'top',
		dense = false,
		segmented = false,
		even,
		toggle,
		middle,
		aside
	}: Props = $props();
	/** The bar's height, so `aside` ends above it. */
	let barHeight = $state(0);
	const bottom = $derived(placement === 'bottom');
	/** A top row of icons alone. */
	const icons = $derived(!bottom && tabs.every((tab) => tab.iconOnly));
	const look = useLook();
	/** What `middle` covers: the room left for it between two tabs. */
	let middleAt = $state<{ left: number; width: number }>();
	function followRoom(room: HTMLElement) {
		const measure = () => (middleAt = { left: room.offsetLeft, width: room.offsetWidth });
		const observer = new ResizeObserver(measure);
		observer.observe(room);
		if (room.parentElement) observer.observe(room.parentElement);
		return () => observer.disconnect();
	}

	const selected = $derived(value ?? tabs[0]?.value);
	const keep = keepTabs<T>();
	const kept = $derived(keep(tabs.map((tab) => tab.value)));

	/*
	 * Tabs stay on one row. Those that don't fit move, whole, into a ⋯ menu at the end of
	 * the row (Trevor, 2026-10-20: the player screen's tabs wrapped onto a second line on his
	 * Pixel; "triple dot drop down"), so the list never wraps or scrolls sideways at large
	 * text sizes. The selected tab always stays on the row.
	 */
	let bar = $state<HTMLElement>();
	let measure = $state<HTMLElement>();
	let shown = $state(Infinity);
	/** With `even`: the shares the row is cut into, and its words' size. */
	let share = $state<{ shares: number; scale: number }>();
	$effect(() => {
		if (!bar || !measure) return;
		const row = bar;
		const sizes = measure;
		const refit = () => {
			const faces = [...sizes.querySelectorAll<HTMLElement>('[data-face]')];
			const more = sizes.querySelector<HTMLElement>('[data-more]');
			const gap = parseFloat(getComputedStyle(sizes).columnGap) || 0;
			// The toggle keeps its place at the end of the bar.
			const button = sizes.querySelector<HTMLElement>('[data-toggle]');
			const toggleRoom = button ? button.getBoundingClientRect().width + gap : 0;
			// So does what is in its middle.
			const between = sizes.querySelector<HTMLElement>('[data-middle]');
			const middleRoom = between ? between.getBoundingClientRect().width + gap : 0;
			// The row's own padding (the segmented track's) is not room for tabs: counted, the last
			// tab was cut off at the track's end (Trevor, 2026-11-18: "slightly cut off on right side").
			const padding = [row, row.querySelector('[data-part="list"]')].reduce((sum, el) => {
				if (!el) return sum;
				const style = getComputedStyle(el);
				return sum + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
			}, 0);
			const widths = faces.map((face) => face.getBoundingClientRect().width);
			const room = row.clientWidth - padding - toggleRoom - middleRoom;
			const moreRoom = more?.getBoundingClientRect().width ?? 0;
			if (even) {
				share = fitEvenTabs(widths, room, gap, moreRoom, even);
				shown = share.shares;
			} else shown = fitTabs(widths, room, gap, moreRoom);
		};
		const observer = new ResizeObserver(refit);
		observer.observe(row);
		observer.observe(sizes);
		return () => observer.disconnect();
	});

	// A bottom bar starts at the bottom of the screen or dialog, however short the panel.
	$effect(() => {
		const root = bar?.parentElement;
		if (bottom && panel && root) return fillToBottom(root);
	});

	const onRow = $derived.by(() => {
		if (shown >= tabs.length) return tabs;
		const first = tabs.slice(0, shown);
		if (first.some((tab) => tab.value === selected)) return first;
		const current = tabs.find((tab) => tab.value === selected);
		return current ? [...first.slice(0, Math.max(0, shown - 1)), current] : first;
	});
	const inMenu = $derived(tabs.filter((tab) => !onRow.includes(tab)));
</script>

{#snippet panels()}
	{#if panel}{#each kept as { value: tab, here } (tab)}
			<Tabs.Content value={tab}
				>{#if here}{@render panel(tab)}{/if}</Tabs.Content
			>
		{/each}{/if}
{/snippet}

{#snippet contents()}
	{#if aside}
		<!-- The aside ends above the bar: its room runs from the top of the tabs to the top of
		     the bar (--fill-room, from fillToBottom). -->
		<BesidePane
			placement={toggle?.pressed ? aside.placement : undefined}
			label={toggle?.label ?? ''}
			room="calc(var(--fill-room, var(--screen-height)) - {barHeight}px)"
			ownScroll
			pane={aside.content}>{@render panels()}</BesidePane
		>
	{:else}
		{@render panels()}
	{/if}
{/snippet}

<Tabs.Root
	class={[
		bottom && 'bottom',
		dense && 'dense',
		icons && 'icons',
		segmented && !bottom && 'segmented',
		even && 'even'
	]}
	data-style={bottom ? undefined : look.current.tabs}
	value={selected}
	onValueChange={(details) => (value = details.value as T)}
	lazyMount={!steady}
>
	<div
		class="bar"
		bind:this={bar}
		bind:offsetHeight={barHeight}
		data-bottom-bar={bottom ? '' : undefined}
	>
		<!-- With a toggle, the tabs and it share the bar equally. -->
		<Tabs.List
			aria-label={label}
			style={even
				? `--shares: ${share?.shares ?? even}; font-size: ${share?.scale ?? 1}em`
				: toggle && bottom
					? `flex-grow: ${onRow.length}`
					: undefined}
		>
			{#each onRow as tab, at (tab.value)}
				{#if middle && bottom && at === Math.ceil(onRow.length / 2)}
					<span class="middle-room" aria-hidden="true" {@attach followRoom}></span>
				{/if}
				<!-- Without a panel of ours there is nothing for the tab to point at. -->
				<Tabs.Trigger
					value={tab.value}
					data-icon-only={(!bottom && tab.iconOnly) || undefined}
					{...panel ? {} : { 'aria-controls': null }}
				>
					{#if bottom && tab.icon}
						<span class="tab-icon">
							<Icon name={tab.icon} weight={tab.value === selected ? 'fill' : undefined} />
						</span>
					{/if}{#if !bottom && tab.icon && tab.iconOnly}<Icon name={tab.icon} /><span
							class="visually-hidden">{tab.label}</span
						>{:else}<span>{tab.label}</span>{/if}{#if tab.count}<span class="tab-count"
							><CountBadge count={tab.count} warn={tab.warn} /></span
						>{/if}
				</Tabs.Trigger>
			{/each}
			{#if !bottom}<Tabs.Indicator />{/if}
		</Tabs.List>
		<!-- Over the room left for it, as only tabs go in a list of tabs. -->
		{#if middle && bottom}
			<div
				class="middle"
				style:left={middleAt && `${middleAt.left}px`}
				style:width={middleAt && `${middleAt.width}px`}
			>
				{@render middle()}
			</div>
		{/if}
		{#if toggle && bottom}
			<button type="button" class="toggle" aria-pressed={toggle.pressed} onclick={toggle.onToggle}>
				<span class="tab-icon">
					<Icon name={toggle.icon} weight={toggle.pressed ? 'fill' : undefined} />
				</span><span>{toggle.label}</span>
			</button>
		{/if}
		{#if inMenu.length}
			<Menu
				label={t('common.moreTabs')}
				placement={bottom ? 'top' : 'bottom-end'}
				items={inMenu.map((tab) => ({
					value: tab.value,
					label: tab.label,
					icon: bottom ? tab.icon : undefined,
					count: tab.count,
					warn: tab.warn,
					onSelect: () => (value = tab.value)
				}))}
			/>
		{/if}
		<!-- The tabs' natural widths, unseen, to tell how many fit. -->
		<div
			class="sizes"
			aria-hidden="true"
			data-dense={dense || undefined}
			data-icons={icons || undefined}
			data-segmented={(segmented && !bottom) || undefined}
			data-even={!!even || undefined}
		>
			<div class="faces" bind:this={measure}>
				{#each tabs as tab (tab.value)}<span
						class="face"
						data-face
						data-icon-only={(!bottom && tab.iconOnly) || undefined}
						>{#if bottom && tab.icon}<span class="tab-icon"><Icon name={tab.icon} /></span
							>{/if}{#if !bottom && tab.icon && tab.iconOnly}<Icon
								name={tab.icon}
							/>{:else}{tab.label}{/if}{#if tab.count}<span class="tab-count"
								><CountBadge count={tab.count} /></span
							>{/if}</span
					>{/each}
				{#if toggle && bottom}<span class="face" data-toggle
						><span class="tab-icon"><Icon name={toggle.icon} /></span>{toggle.label}</span
					>{/if}
				{#if middle && bottom}<span class="middle-size" data-middle></span>{/if}
				<span class="more" data-more></span>
			</div>
		</div>
	</div>
	{#if steady}
		<div class="steady">{@render contents()}</div>
	{:else}
		{@render contents()}
	{/if}
</Tabs.Root>

<style>
	.tab-count {
		margin-inline-start: var(--space-1);
	}
	.bar {
		position: relative;
		display: flex;
		align-items: center;
		min-width: 0;
		border-bottom: 1px solid var(--border);
	}
	:global([data-scope='tabs'][data-part='list']) {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
		gap: 0 var(--space-1);
		overflow: hidden;
	}
	.faces {
		display: flex;
		gap: 0 var(--space-1);
		width: max-content;
	}
	/* Unseen and clipped, so it never widens the page. */
	.sizes {
		position: absolute;
		inset-inline: 0;
		top: 0;
		height: 0;
		overflow: hidden;
		visibility: hidden;
	}
	/* The tabs share the row equally, so four tabs are 25% each (Trevor, 2026-10-28: "Would
	   look more balanced"). A label wider than its share keeps its width, and tabs that don't
	   fit move into the ⋯ menu as before. */
	:global([data-scope='tabs'][data-part='trigger']),
	.toggle {
		flex: 1 1 0;
		min-width: max-content;
		justify-content: center;
		text-align: center;
	}
	:global([data-scope='tabs'][data-part='trigger']),
	.toggle,
	.face {
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		white-space: nowrap;
		border: 0;
		background: none;
		color: var(--on-surface-muted);
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
	}
	.face {
		flex: none;
	}
	:global(.dense) :global([data-scope='tabs'][data-part='trigger']),
	.sizes[data-dense] .face {
		padding-inline: var(--space-1);
	}
	:global(.even) > .bar > :global([data-part='list']) > :global([data-part='trigger']) {
		position: relative;
		flex: 0 0 calc((100% - (var(--shares) - 1) * var(--space-1)) / var(--shares));
		min-width: 0;
	}
	:global(.even) > .bar > :global([data-part='list']) > :global([data-part='trigger']),
	.sizes[data-even] .face {
		padding-inline: 0.1em;
		font-size: 0.92em;
	}
	:global(.even) > .bar .tab-count {
		position: absolute;
		inset-block-start: calc(-0.3 * var(--u));
		inset-inline-end: 0;
		margin: 0;
		font-size: 0.65rem;
	}
	/* Icons side by side need no gap: each is a whole tap target. */
	:global(.icons) :global([data-scope='tabs'][data-part='list']),
	.sizes[data-icons] .faces {
		gap: 0;
	}
	/* An icon alone is still a whole tap target wide. */
	:global([data-scope='tabs'][data-part='trigger'][data-icon-only]),
	.face[data-icon-only] {
		min-width: var(--tap-target);
	}
	.middle-room {
		flex: 3 1 0;
		min-width: calc(3 * var(--tap-target));
	}
	.middle {
		position: absolute;
		top: var(--space-1);
		bottom: env(safe-area-inset-bottom);
	}
	.middle-size {
		flex: none;
		width: calc(3 * var(--tap-target));
	}
	.more {
		flex: none;
		width: var(--tap-target);
	}
	:global([data-scope='tabs'][data-part='trigger'][data-selected]),
	.toggle[aria-pressed='true'] {
		color: var(--heading);
	}
	:global([data-scope='tabs'][data-part='indicator']) {
		left: var(--left);
		top: calc(var(--top) + var(--height) - 0.1875 * var(--u));
		width: var(--width);
		height: calc(0.1875 * var(--u));
		background: var(--accent);
	}
	:global([data-scope='tabs'][data-part='content']) {
		padding-top: var(--space-4);
	}
	/* Segmented: a rounded track, the chosen tab a gold pill sliding under its name. The track's
	   padding is the list's, not the bar's: the list clips at its padding's edge, so the pill,
	   measured in whole pixels, is never cut where it meets the track's end. */
	:global(.segmented) > .bar {
		border-bottom: 0;
		border-radius: var(--radius-full);
		background: var(--surface-selected);
	}
	:global(.segmented) :global([data-scope='tabs'][data-part='list']) {
		padding: var(--space-1);
	}
	/* Inside the track's own padding the pill needs less of its own, so four names fit. */
	:global(.segmented) :global([data-scope='tabs'][data-part='trigger']),
	.sizes[data-segmented] .face {
		padding-inline: var(--space-2);
	}
	/* Only this rail's own tabs, so a rail inside one of its panels keeps its own look. */
	:global(.segmented) > .bar > :global([data-part='list']) > :global([data-part='trigger']) {
		position: relative;
		z-index: var(--z-above);
		border-radius: var(--radius-full);
	}
	:global(.segmented)
		> .bar
		> :global([data-part='list'])
		> :global([data-part='trigger'][data-selected]) {
		color: var(--surface);
	}
	:global(.segmented) > .bar > :global([data-part='list']) > :global([data-part='indicator']) {
		top: var(--top);
		height: var(--height);
		border-radius: var(--radius-full);
		background: var(--heading);
	}
	/* The theme's other tab styles (core/themes/styles.ts), on this row's own tabs alone and never
	   the bottom bar. Folder: the chosen tab takes its page's colour, open towards it. */
	:global([data-part='root'][data-style='folder']) > .bar {
		border-bottom: 0;
		border-radius: var(--radius-md) var(--radius-md) 0 0;
		background: var(--surface);
		box-shadow: inset 0 -1px 0 var(--button-edge);
	}
	:global([data-part='root'][data-style='folder']) > .bar > :global([data-part='list']) {
		padding-block: var(--space-1) 0;
	}
	:global([data-part='root'][data-style='folder'])
		> .bar
		> :global([data-part='list'])
		> :global([data-part='indicator']) {
		top: var(--top);
		height: var(--height);
		border: 1px solid var(--button-edge);
		border-bottom: 0;
		border-radius: var(--radius-md) var(--radius-md) 0 0;
		background: var(--surface-raised);
	}
	:global([data-part='root']:is([data-style='folder'], [data-style='filled']))
		> .bar
		> :global([data-part='list'])
		> :global([data-part='trigger']) {
		position: relative;
		z-index: var(--z-above);
	}
	:global([data-part='root'][data-style='folder'])
		> .bar
		> :global([data-part='list'])
		> :global([data-part='trigger'][data-selected]) {
		color: var(--heading);
	}
	/* Filled: the chosen tab in the main colour, with no line under the row. */
	:global([data-part='root'][data-style='filled']) > .bar {
		border-bottom-color: transparent;
	}
	:global([data-part='root'][data-style='filled'])
		> .bar
		> :global([data-part='list'])
		> :global([data-part='indicator']) {
		top: var(--top);
		height: var(--height);
		border-radius: var(--radius-md);
		background: var(--accent);
	}
	:global([data-part='root'][data-style='filled'])
		> .bar
		> :global([data-part='list'])
		> :global([data-part='trigger'][data-selected]) {
		color: var(--on-accent);
	}
	/* All panels in one cell: the hidden ones keep their room but can't be seen or reached. */
	.steady {
		display: grid;
	}
	.steady > :global([data-part='content']) {
		grid-area: 1 / 1;
	}
	.steady > :global([data-part='content'][hidden]) {
		display: block;
		visibility: hidden;
	}
	/* The bottom bar: last on screen though first for screen readers, held to the bottom of
	   whatever scrolls (fillToBottom stretches a short panel so it starts there). */
	:global([data-scope='tabs'][data-part='root'].bottom) {
		display: flex;
		flex-direction: column;
	}
	:global(.bottom) > .bar {
		order: 1;
		position: sticky;
		bottom: 0;
		z-index: var(--z-raised);
		margin-top: auto;
		border-bottom: 0;
		background: var(--surface-raised);
		/* Clear of the phone's gesture bar. */
		padding-bottom: env(safe-area-inset-bottom);
		/* Room for a tab's focus ring under the clip below. */
		padding-top: var(--space-1);
		/* The bar's colour, and the line along its top, reach out through the page's gutter and
		   down past its bottom padding, so they meet the screen's edges; a dialog's scrolling
		   box clips them at its own. */
		box-shadow:
			0 0 0 100vmax var(--surface-raised),
			0 -1px 0 100vmax var(--border); /* px-ok: a hairline, as the top tabs' */
		clip-path: inset(-1px calc(-1 * var(--page-gutter)) -100vmax); /* px-ok: the hairline above */
	}
	:global(.bottom) :global([data-scope='tabs'][data-part='content']) {
		padding-top: 0;
	}
	:global(.bottom) :global([data-scope='tabs'][data-part='trigger']),
	.toggle,
	:global(.bottom) .face {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		gap: calc(0.25 * var(--u));
		padding-block: var(--space-2);
		font-size: 0.85rem;
	}
	/* On its icon, as a rail's (RailTabs), so the bar keeps its height when a count comes. */
	:global(.bottom) :global([data-scope='tabs'][data-part='trigger']),
	:global(.bottom) .face {
		position: relative;
	}
	:global(.bottom) .tab-count {
		position: absolute;
		top: var(--space-1);
		inset-inline-start: 55%;
		margin: 0;
		font-size: 0.65rem;
	}
	.tab-icon {
		display: inline-flex;
		font-size: 1.5em;
		transition: transform var(--duration-fast) var(--ease-out);
	}
	:global(.bottom) :global([data-scope='tabs'][data-part='trigger']:not([data-selected])),
	.toggle:not([aria-pressed='true']) {
		opacity: 0.75;
	}
	:global(.bottom) :global([data-scope='tabs'][data-part='trigger'][data-selected] .tab-icon),
	.toggle[aria-pressed='true'] .tab-icon {
		transform: scale(1.2);
	}
	.toggle {
		cursor: pointer;
	}
</style>
