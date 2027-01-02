<script lang="ts" generics="T extends string, V extends string = never">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { Snippet } from 'svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import BesidePane from './BesidePane.svelte';
	import type { PaneWindow } from './pane-window.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { rootRem, type BesidePlacement } from './beside.ts';
	import { SIDEBAR, VIDEOS, placeOf, type PanelId, type Place, type Side } from './arrangement.ts';
	import type { BesidePanel } from './BesidePane.svelte';
	import PanelEdge from './PanelEdge.svelte';
	import { setVideosPlace, type PanelLayout } from './panel-layout.svelte.ts';
	import { colourBar } from '#lib/ui/bar-colour.ts';
	import { book } from '#lib/ui/themes/ledger/book.svelte.ts';
	import { styleOf } from '#lib/ui/themes/ledger/theme.ts';
	import '#lib/ui/themes/ledger/leather.css';
	import '#lib/ui/themes/ledger/frame.css';

	/**
	 * A game's screen: its board, and a pane of what goes with it (the day, the night, the
	 * players, the rest). Where there is room the pane is beside the board or under it
	 * (BesidePane), always shown. On a phone a bar along the bottom picks what fills the screen
	 * above it: the board, its first tab, or one of the pane's subjects over the board (Trevor,
	 * 2026-12-17, picked "B Bottom tabs" for players and Storytellers alike). The board stays laid
	 * out under the pane, so it keeps its size and scroll, and can't be reached while covered.
	 */
	interface Props {
		/** Where the pane shows beside the board; none on a phone, which gets the bar. */
		placement: BesidePlacement | undefined;
		/** The pane's name, read out for its landmark and the bar. */
		label: string;
		/**
		 * The height the screen has within its safe areas (a CSS length). On a phone the bar
		 * reaches down into the bottom one, clear of the gesture bar by its own padding.
		 */
		room: string;
		/** The bar's tabs: the board first, then the pane's subjects. */
		tabs: { value: T; label: string; icon: IconSlot; count?: number; warn?: boolean }[];
		/** The tab chosen on a phone: the board's, or the subject the pane shows over it. */
		value: T;
		onChoose: (value: T) => void;
		/**
		 * Its foot is the screen's bottom edge, so on a phone the bar reaches down into the safe
		 * area there; false inside a dialog, which keeps clear of it itself.
		 */
		edge?: boolean;
		/** Showing the board to someone: the bar can't be used, so the pane stays shut. */
		locked?: boolean;
		/**
		 * On a phone, a board taller than the room above the bar scrolls in that room (a
		 * player's grim keeps its size on a short phone, Trevor 2026-11-16), so the bar and the
		 * pane over the board stay put.
		 */
		scroll?: boolean;
		/**
		 * On a phone, the board's own row over it (a CSS length) that stays in view and in use
		 * while the pane is over the board, which then starts under it: the host keeps the rest
		 * of its board out of reach (a player's toolbar, with where the game is up to).
		 */
		overTop?: string;
		/**
		 * Where the pane would be beside the board, the pane fills the screen over it instead,
		 * under `overTop` (a player's Script on a laptop, Trevor 2026-12-18); Escape or the
		 * host's own switch puts it back beside.
		 */
		wide?: boolean;
		/**
		 * The pane's own window: while it is out the pane is drawn there, and the board has the
		 * whole screen.
		 */
		own?: PaneWindow;
		/** Where the pane, and views taken out of it, are round the board (plan M225). */
		layout?: PanelLayout<V>;
		/** On a phone, the buttons in the middle of the bar, on every tab (the call's own). */
		barMiddle?: Snippet;
		/** Names its parts for tests: `<testid>-bar` and `<testid>-over`. */
		testid?: string;
		/**
		 * A strip across the whole screen's foot, whatever fills it above: on a phone over the
		 * bar, so it stays on every tab (a call's captions). It gives its own height, which the
		 * board and the pane give up; hidden, in place, while `locked`.
		 */
		foot?: Snippet;
		/**
		 * A card floating low over the board, or over a phone's pane, above the bar (how was the
		 * game?). It covers and never moves what is under it, and brings its own way to close.
		 */
		notice?: Snippet;
		/** The pane, or one view of it alone in a panel of its own. */
		pane: Snippet<[V?]>;
		children: Snippet;
	}

	let {
		placement,
		label,
		room,
		tabs,
		value,
		onChoose,
		edge = true,
		locked = false,
		scroll = false,
		overTop,
		wide = false,
		own,
		layout,
		barMiddle,
		testid = 'pane',
		foot,
		notice,
		pane,
		children
	}: Props = $props();

	/** In place of a column's own, for the closed sidebar's. */
	const STRIP = -1;
	setVideosPlace(() => layout);
	const board = $derived(tabs[0]?.value);
	const over = $derived(placement ? wide : value !== board);
	const out = $derived(!!own?.out);

	/** Closed down to a strip of its tabs at the screen's edge. */
	const shut = $derived(!!layout?.shut && !!placement && !out && !wide);

	let width = $state(0);
	$effect.pre(() => {
		if (!layout) return;
		layout.room = placement === 'side' ? width / rootRem() : 0;
	});
	$effect(() => () => {
		if (!layout) return;
		layout.room = 0;
		layout.moving = false;
	});

	/** The columns on each side, without the pane while it is in its window or over the screen. */
	const columns = $derived.by(() => {
		const inside = (side: Side) =>
			(layout?.shown[side] ?? (side === 'right' ? [[[SIDEBAR]]] : []))
				.map((column, at) => ({
					at,
					all: column,
					places: column.filter((place) => !place.includes(SIDEBAR) || !(wide || out || shut))
				}))
				.filter(({ places }) => places.length);
		const sides = { left: inside('left'), right: inside('right') };
		if (!shut) return sides;
		// Its strip is at the screen's own edge, whatever shared its column.
		const strip = {
			at: STRIP,
			all: [[SIDEBAR]],
			places: [[SIDEBAR]]
		} as (typeof sides)['left'][number];
		return layout?.shown.left.flat(2).includes(SIDEBAR)
			? { ...sides, left: [strip, ...sides.left] }
			: { ...sides, right: [...sides.right, strip] };
	});
	const panels = $derived(
		(['left', 'right'] as const).flatMap((side) =>
			columns[side].flatMap(({ places, all }, i) => {
				const top = places.length < 2 ? undefined : layout?.share(all);
				return places.map((place, at): BesidePanel => {
					// A place goes by its first panel, so turning its tabs draws nothing again.
					const id = place[0];
					const placed = {
						id,
						label: id === SIDEBAR ? label : (layout?.face(layout.front(place))?.label ?? ''),
						side,
						column: i + 1 + (side === 'right' ? columns.left.length + 1 : 0)
					};
					if (top === undefined) return placed;
					return at
						? { ...placed, half: 'under', from: top, share: 1 - top }
						: { ...placed, half: 'over', from: 0, share: top };
				});
			})
		)
	);
	const widths = (side: Side) =>
		columns[side].map(({ places, at }) => {
			if (at === STRIP) return 'var(--strip-width)';
			const width = layout?.width(side, at);
			if (width !== undefined) return `${width}rem`;
			return places.flat().includes(SIDEBAR) ? 'var(--pane-width)' : 'var(--panel-width)';
		});
	/** What a side's columns take, for a card kept over the board alone. */
	const takes = (side: Side) =>
		widths(side).length ? `calc(${widths(side).join(' + ')})` : undefined;

	/** The height two panels have between them, in px. */
	const tall = (places: readonly Place<V>[]) =>
		places.reduce(
			(sum, [id]) =>
				sum + (screen?.querySelector(`[data-panel="${id}"]`)?.getBoundingClientRect().height ?? 0),
			0
		) || 1;

	/** What draws the pane's own window, downloaded when it is first opened. */
	async function windowView() {
		try {
			return (await import('./PaneWindowView.svelte')).default;
		} catch (error) {
			// The pane goes back beside the board, and the app's own handler reports it.
			own?.close();
			throw error;
		}
	}
	let barHeight = $state(0);
	let footHeight = $state(0);
	const low = $derived(!placement || foot ? `${barHeight}px` : undefined);
	let screen = $state<HTMLElement>();

	/**
	 * Escape goes back to the board, as it closed the sheet the pane replaced: from the pane or
	 * its bar, or with nothing open over them; a dialog or menu open over them closes alone.
	 */
	function onkeydown(event: KeyboardEvent) {
		if (!over || event.key !== 'Escape' || event.defaultPrevented) return;
		const target = event.target;
		const inside = target instanceof Node && !!screen?.contains(target);
		const layer = target instanceof Element && !!target.closest('[data-state="open"]');
		if (inside || !layer) onChoose(board);
	}
	/** Again for each look, whose leather is another colour. */
	const inBarColour = (strip: Element) => {
		void book.look;
		return colourBar(strip);
	};
</script>

<svelte:window {onkeydown} />

{#if own?.out}{#await windowView() then View}<View
			{own}
			title={t('room.pane.window')}
			pane={sidebar}
		/>{/await}{/if}

{#snippet sidebar()}{@render pane()}{/snippet}
{#snippet panelEdge({ id, side }: BesidePanel, which: 'side' | 'line')}
	{@const column = columns[side].find(({ places }) => places.some((place) => place[0] === id))}
	{#if layout && column && column.at !== STRIP}
		<PanelEdge
			quiet
			{layout}
			{side}
			at={column.at}
			column={column.all}
			split={which === 'line' ? () => tall(column.places) : undefined}
		/>
	{/if}
{/snippet}
{#snippet panel(id?: string)}
	{@const place = id !== SIDEBAR && layout && placeOf(layout.shown, id as PanelId<V>)}
	{#if layout && place}{#await import('./PanelBook.svelte') then { default: PanelBook }}<PanelBook
				{layout}
				{place}
				content={page}
			/>{/await}
	{:else}{@render pane()}{/if}
{/snippet}
{#snippet page(id: PanelId<V>)}
	{#if id === VIDEOS}<div class="videos">{@render layout?.videos?.content()}</div>
	{:else}{@render pane(id as V)}{/if}
{/snippet}

<!-- One structure whatever the screen, so turning a tablet never mounts the board again. On a
     phone the board gets the room above the bar (--panel-room), and a backdrop fixed to the
     screen stops at the bar too (--beside-bottom). -->
<div
	class="pane-screen"
	bind:this={screen}
	bind:clientWidth={width}
	data-phone={!placement || undefined}
	data-foot={!!foot || undefined}
	data-over={over || undefined}
	data-edge={edge || undefined}
	style={styleOf(book.look.frame)}
	style:--screen-room={room}
	style:--bar-height={low}
	style:--beside-bottom={low}
	style:--foot-height={foot ? `${footHeight}px` : undefined}
	style:--over-top={overTop}
	style:--takes-start={takes('left')}
	style:--takes-end={takes('right')}
>
	<!-- Every screen of a game has it, so the top of a phone stays as it is from tab to tab. -->
	{#if edge}<div data-frame="edge" aria-hidden="true" {@attach inBarColour}></div>{/if}
	<div
		class="content"
		{@attach moreGlow}
		inert={(over && !overTop) || layout?.moving}
		data-scroll={(!placement && scroll) || undefined}
	>
		<BesidePane
			{placement}
			{label}
			room={placement && foot ? 'var(--room-above)' : room}
			pane={placement && panels.length ? panel : undefined}
			{panels}
			{shut}
			edge={layout ? panelEdge : undefined}
			columns={{
				widths: [...widths('left'), 'minmax(0, 1fr)', ...widths('right')].join(' '),
				content: columns.left.length + 1
			}}>{@render children()}</BesidePane
		>
	</div>
	{#if over}
		<section class="over" aria-label={label} data-testid="{testid}-over">
			{@render pane()}
		</section>
	{/if}
	{#if !placement || foot}
		<div class="bar" bind:offsetHeight={barHeight}>
			{#if foot}<div
					class="foot"
					inert={locked}
					data-locked={locked || undefined}
					bind:offsetHeight={footHeight}
				>
					{@render foot()}
				</div>{/if}
			{#if !placement}
				<div class="tabs" data-frame="foot" data-testid="{testid}-bar" inert={locked}>
					<Tabs
						bind:value={() => value, (chosen) => onChoose(chosen)}
						{tabs}
						{label}
						placement="bottom"
						middle={barMiddle}
						dense={!!barMiddle}
					/>
				</div>
			{/if}
		</div>
	{/if}
	{#if layout?.moving && placement === 'side' && !locked}
		{#await import('./PanelMover.svelte') then { default: PanelMover }}<PanelMover
				{layout}
				{screen}
			/>{/await}
	{/if}
	{#if notice && !locked}<div class="notice" data-beside={placement}>{@render notice()}</div>{/if}
</div>

<style>
	.pane-screen {
		position: relative;
		/* Room for the rail and a readable view beside it, on a small laptop or a tablet on its
		   side too, and never more than the board can give up. */
		--pane-width: max(30%, min(26rem, 45%));
		/* A view in a column of its own (arrangement.ts). */
		--panel-width: 20rem;
		/* The closed sidebar's tabs alone. */
		--strip-width: calc(5 * var(--u));
		/* A panel's edge is dragged from under the top bar, which runs over the gap. */
		--under-bar: var(--board-toolbar-height);
		--room-above: max(
			0rem,
			calc(var(--screen-room) + var(--edge-inset, 0rem) - var(--bar-height, 0rem))
		);
	}
	/* A strip at the foot takes its height from a board beside the pane too. */
	:is(.pane-screen[data-phone], .pane-screen[data-foot]) > .content {
		--panel-room: var(--room-above);
	}
	.content[data-scroll] {
		height: var(--room-above);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	/* Over the board, edge to edge, in the board's own room above the bar. */
	.over {
		position: absolute;
		inset: var(--over-top, 0rem) 0 auto;
		z-index: var(--z-raised);
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		height: calc(var(--room-above) - var(--over-top, 0rem));
		/* The pane keeps its own inset inside each scroll box, so scroll bars meet the edge. */
		padding-inline: env(safe-area-inset-left) env(safe-area-inset-right);
		--pin-top: 0rem;
		--pin-background: var(--dialog-background, var(--surface));
		background: var(--dialog-background, var(--surface));
	}
	.bar {
		position: relative;
		z-index: var(--z-raised);
		--page-gutter: 0rem;
	}
	/* Typing in the pane on a phone, it fills what is shown above the on-screen keyboard
	   (keyboard-inset.ts), from the top of it: the browser scrolls the screen up to show the
	   field, which took a chat's name and lines off it (Trevor, 2026-12-23: "Couldn't see
	   previously typed message or header"). The bar makes way until the keyboard closes; the
	   strip over it stays, just above the keyboard. */
	:global(html[data-keyboard]) .pane-screen[data-phone][data-edge] > .over {
		--start: max(var(--over-top, 0rem), var(--keyboard-top, 0rem));
		top: var(--start);
		height: max(
			0rem,
			calc(
				var(--screen-room) + var(--edge-inset) - var(--foot-height, 0rem) -
					var(--keyboard-inset, 0rem) - var(--start)
			)
		);
	}
	:global(html[data-keyboard]) .pane-screen[data-phone][data-edge][data-over] > .bar {
		pointer-events: none;
	}
	:global(html[data-keyboard]) .pane-screen[data-phone][data-edge][data-over] > .bar > .tabs {
		visibility: hidden;
	}
	:global(html[data-keyboard]) .pane-screen[data-phone][data-edge][data-over] > .bar > .foot {
		pointer-events: auto;
		translate: 0
			calc(var(--bar-height, 0rem) - var(--foot-height, 0rem) - var(--keyboard-inset, 0rem));
	}
	/* The call's faces on a page of their own (PanelBook). */
	.videos {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: var(--space-1) var(--pane-gutter);
	}
	/* Low over the board, clear of the tray at its foot; on a phone just above the bar. Its own
	   box lets taps through round the card. */
	.notice {
		position: absolute;
		inset: auto 0 calc(var(--bar-height, 0rem) + var(--space-3));
		z-index: var(--z-raised);
		display: flex;
		justify-content: center;
		padding-inline: var(--space-3);
		pointer-events: none;
	}
	.notice > :global(*) {
		pointer-events: auto;
	}
	.notice[data-beside] {
		bottom: calc(var(--bar-height, 0rem) + 8.5 * var(--u));
	}
	.notice[data-beside='side'] {
		left: var(--takes-start, 0rem);
		right: var(--takes-end, 0rem);
	}
	/* The pane under the board takes two fifths of the room (BesidePane). */
	.notice[data-beside='under'] {
		bottom: calc(var(--bar-height, 0rem) + 0.4 * var(--room-above) + 8.5 * var(--u));
	}
	/* Showing the board to someone: what was said isn't theirs to read. */
	.foot[data-locked] {
		visibility: hidden;
	}
	/* Beside, nothing is under the strip, so it keeps clear of the safe area itself. */
	.pane-screen:not([data-phone]) > .bar {
		background: var(--surface);
		padding-bottom: var(--edge-inset, 0rem);
	}
	/* Held to the bottom of whatever scrolls, should what is above it run taller than the room. */
	.pane-screen > .bar {
		position: sticky;
		bottom: 0;
	}
	/* At the screen's foot the bar takes the safe area below the room given, clear of the
	   gesture bar by its own padding; inside a dialog it has none to take. */
	.pane-screen[data-edge] {
		--edge-inset: env(safe-area-inset-bottom);
	}
	.pane-screen:not([data-edge]) > .bar :global([data-bottom-bar]) {
		padding-bottom: 0;
	}
</style>
