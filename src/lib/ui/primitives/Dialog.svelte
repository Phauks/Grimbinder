<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { oneRow } from '#lib/ui/one-row.ts';
	import { Dialog } from '@ark-ui/svelte/dialog';
	import { Portal } from '@ark-ui/svelte/portal';
	import { setOverlayLook } from './overlay-look.ts';
	import { usePortalTarget } from './portal-target.ts';
	import { fieldTakesEscape } from './own-escape.ts';
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { layerStyle, openLayer } from './layers.ts';
	import { stepsAside } from './steps-aside.svelte.ts';

	interface Props {
		open?: boolean;
		title: string;
		description?: string;
		/** Use `alertdialog` for confirmations that interrupt the user. */
		role?: 'dialog' | 'alertdialog';
		/**
		 * `full` fills a phone screen and becomes a large panel on wider screens; `max` fills
		 * a phone screen and nearly all of a wider one; `screen` fills the screen at every
		 * width, its lead in the game toolbar's spot, so ☰ and the grim cover don't move
		 * between the board and the day sheet (GameLead, Trevor 2026-10-28);
		 * `side` is a full-height panel sliding in from the left edge (the navigation drawer);
		 * `wide` is a plain dialog with room for two columns on a tablet or computer (the
		 * board's ⋯ menu, Trevor 2026-10-27).
		 */
		size?: 'normal' | 'wide' | 'full' | 'max' | 'screen' | 'side';
		children: Snippet;
		actions?: Snippet;
		/** Shown before the title, e.g. a character badge for the seat a menu acts on. */
		lead?: Snippet;
		/** Replaces the title's text, e.g. with a reminder token (names show as badges). */
		heading?: Snippet;
		/** Replaces the description's text, e.g. with a character badge. */
		subtitle?: Snippet;
		/** Extra icon buttons in the header, just before Close (e.g. "Open wiki"). */
		headActions?: Snippet;
		/**
		 * The title is read out but not drawn, so `headActions` start the header (the phone's
		 * Game sheet on the Day: its counts in the title's place, Trevor 2026-11-19).
		 */
		titleHidden?: boolean;
		/**
		 * The title on its own line under the header's buttons, as on the player screen whose
		 * copy this is (the board's Script, Trevor 2026-10-26).
		 */
		titleBelow?: boolean;
		/**
		 * With `titleBelow`: how many head buttons the title's row keeps room for, shown or not,
		 * so a button that appears later never moves the title (oneRow).
		 */
		actionSlots?: number;
		/** False hides the ✕, for a dialog whose `lead` already closes it (the menu drawer). */
		closeButton?: boolean;
		/**
		 * A `full` or `max` dialog scrolls its content under a fixed header. False for content
		 * that fills the space and handles its own scrolling or panning (the scratch pad).
		 */
		scroll?: boolean;
		/**
		 * A second pane: on the left once the dialog is wide enough, and on top on a phone,
		 * e.g. a preview beside the settings it shows (Trevor, 2026-10-24: the QR settings).
		 * Each pane scrolls on its own; the dialog itself doesn't.
		 */
		aside?: Snippet;
		/**
		 * On a phone, the aside stays on top while the rest scrolls under it (the default, for
		 * a preview that has to stay in view); false scrolls the two together (a tall aside).
		 */
		pinAside?: boolean;
		/**
		 * The aside's column once the panes sit side by side (a grid track); a third of the width
		 * by default. A form of settings beside its preview asks for room to read (Print).
		 */
		asideColumn?: string;
		/**
		 * Asked when ✕, Escape or a tap outside would close it; false keeps it open (a form
		 * with unsaved changes asks first).
		 */
		beforeClose?: () => boolean;
		/**
		 * Shown to players (Share's join code and QR): whatever is behind it is blurred on every
		 * screen, not just over the board, so they can't read it (Trevor, 2026-10-26).
		 */
		shownToPlayers?: boolean;
		/**
		 * Asks about what is on the board, so the board stays sharp and undimmed to check first,
		 * and the dialog sits at the foot of the screen, off the seats (End night; Trevor,
		 * 2026-12-29: "otherwise it is a blind confirmation").
		 */
		boardInView?: boolean;
		/**
		 * The element focused on opening, instead of the first one that can be (a new ∞
		 * token's Text, so typing starts at once).
		 */
		initialFocus?: () => HTMLElement | null;
	}

	let {
		open = $bindable(false),
		title,
		description,
		role = 'dialog',
		size = 'normal',
		children,
		actions,
		lead,
		heading,
		subtitle,
		headActions,
		titleHidden = false,
		titleBelow = false,
		actionSlots,
		closeButton = true,
		scroll = true,
		aside,
		pinAside = true,
		asideColumn,
		beforeClose,
		shownToPlayers = false,
		boardInView = false,
		initialFocus
	}: Props = $props();
	let head = $state<HTMLElement>();
	/** Inside a full-screen view (the grim cover), into it; else the body (portal-target.ts). */
	const portalTarget = usePortalTarget();
	setOverlayLook();

	// Drawn above every overlay opened before it (layers.ts); kept after closing so the exit
	// animation stays where it was.
	let layer = $state(1);
	/** Away while the sign-in page is up over it, though still open to its opener. */
	const asideNow = stepsAside(
		() => open,
		() => layer
	);
	const shown = $derived(open && !asideNow.away);
	$effect(() => {
		if (!shown) return;
		const taken = openLayer();
		layer = taken.layer;
		return taken.close;
	});

	/**
	 * The overlay under this one closed. Zag would close this one from inside that close, with
	 * a flushSync that crashes Svelte 5.57 (null batch), so close it just after, through `open`.
	 */
	function dismissedByParent(event: { preventDefault(): void }) {
		event.preventDefault();
		queueMicrotask(() => asideNow.away || (open = false));
	}

	/** Keeps the dialog open when `beforeClose` says no. */
	function guard(event: { preventDefault(): void }) {
		if (beforeClose?.() === false) event.preventDefault();
	}
</script>

<Dialog.Root
	bind:open={() => shown, (next) => asideNow.away || (open = next)}
	{role}
	lazyMount
	unmountOnExit
	onEscapeKeyDown={(event) => fieldTakesEscape(event) || guard(event)}
	onInteractOutside={guard}
	onRequestDismiss={dismissedByParent}
	initialFocusEl={initialFocus}
>
	<Portal container={portalTarget()}>
		<Dialog.Backdrop
			style={layerStyle(layer, 'backdrop')}
			data-players={shownToPlayers ? '' : undefined}
			data-board-in-view={boardInView ? '' : undefined}
		/>
		<Dialog.Positioner
			style={layerStyle(layer, 'content')}
			data-board-in-view={boardInView ? '' : undefined}
		>
			<Dialog.Content {@attach moreGlow} data-size={size} data-panes={aside ? '' : undefined}>
				<div
					class="head"
					data-title-below={titleBelow || undefined}
					data-title-hidden={titleHidden || undefined}
					bind:this={head}
					{@attach titleBelow
						? oneRow(
								{
									title: () => head?.querySelector('.titled'),
									actions: () => head?.querySelector('.head-actions'),
									others: () => [head?.querySelector('[data-part="close-trigger"]')],
									slots: actionSlots
								},
								title
							)
						: undefined}
				>
					<div class="titled" class:with-lead={!!lead} class:visually-hidden={titleHidden}>
						{#if lead}<span class="lead">{@render lead()}</span>{/if}
						<Dialog.Title
							>{#if heading}{@render heading()}{:else}{title}{/if}</Dialog.Title
						>
					</div>
					<!-- Under the title, across the dialog (Trevor, 2026-10-31). -->
					{#if titleBelow && subtitle}<Dialog.Description class="below"
							>{@render subtitle()}</Dialog.Description
						>{/if}
					{#if headActions}<span class="head-actions" data-testid="dialog-head-actions"
							>{@render headActions()}</span
						>{/if}
					{#if closeButton}
						<!-- A plain button that sets `open`, not Ark's CloseTrigger: zag's own close runs a
						     flushSync that can crash Svelte 5.57 (null batch) about one close in three. -->
						<button
							type="button"
							data-scope="dialog"
							data-part="close-trigger"
							aria-label="Close"
							onclick={() => {
								if (beforeClose?.() !== false) open = false;
							}}><Icon name="close" /></button
						>
					{/if}
				</div>
				{#if subtitle && !titleBelow}<Dialog.Description>{@render subtitle()}</Dialog.Description
					>{:else if description}<Dialog.Description>{description}</Dialog.Description>{/if}
				{#if aside}
					<div
						class="panes"
						{@attach moreGlow}
						data-pin={pinAside || undefined}
						style:--aside-column={asideColumn}
					>
						<div class="aside" {@attach moreGlow} data-testid="dialog-aside">{@render aside()}</div>
						<div class="pane" {@attach moreGlow} data-testid="dialog-pane">
							{@render children()}
						</div>
					</div>
				{:else if size === 'full' || size === 'max' || size === 'screen' || size === 'side'}
					<div class="body" {@attach moreGlow} data-scroll={scroll || undefined}>
						{@render children()}
					</div>
				{:else}
					{@render children()}
				{/if}
				{#if actions}<div class="actions">{@render actions()}</div>{/if}
			</Dialog.Content>
		</Dialog.Positioner>
	</Portal>
</Dialog.Root>

<style>
	/* Over the grimoire board, the board behind is blurred as well as dimmed, so nothing on it
	   can be read while it isn't the main screen (Trevor, 2026-10-23: "for game integrity").
	   GrimoireBoard marks the page while it is shown (board-cover.ts). */
	:global(:root[data-board-shown] [data-scope='dialog'][data-part='backdrop']),
	:global([data-scope='dialog'][data-part='backdrop'][data-players]) {
		-webkit-backdrop-filter: blur(var(--u));
		backdrop-filter: blur(var(--u));
	}
	:global([data-scope='dialog'][data-part='backdrop']) {
		position: fixed;
		inset: 0;
		z-index: calc(var(--z-overlay) + var(--layer, 0));
		background: var(--backdrop);
	}
	:global(:root [data-scope='dialog'][data-part='backdrop'][data-board-in-view]) {
		background: none;
		-webkit-backdrop-filter: none;
		backdrop-filter: none;
	}
	/* Above the on-screen keyboard, so the field being typed in and Confirm stay in view
	   (keyboard-inset.ts; Trevor, 2026-10-25), and from the top of what is shown, so the header
	   stays put when the browser scrolls to the field (Trevor, 2026-10-30). */
	:global([data-scope='dialog'][data-part='positioner']) {
		position: fixed;
		inset: var(--keyboard-top, 0) 0 var(--keyboard-inset, 0) 0;
		z-index: calc(var(--z-overlay) + var(--layer, 1));
		display: grid;
		place-items: center;
		padding: var(--space-4);
	}
	:global([data-scope='dialog'][data-part='positioner'][data-board-in-view]) {
		place-items: end center;
		padding-bottom: calc(var(--space-4) + env(safe-area-inset-bottom));
	}
	/* A wide screen's pane is at the right of its board, so there the dialog is over the pane. */
	@media (orientation: landscape) {
		:global([data-scope='dialog'][data-part='positioner'][data-board-in-view]) {
			place-items: end;
		}
		/* A person can move that pane to the left (PanelMover). */
		:global(
			:root:has([data-panel='sidebar'][data-side='left'])
				[data-scope='dialog'][data-part='positioner'][data-board-in-view]
		) {
			place-items: end start;
		}
	}
	:global([data-scope='dialog'][data-part='content']) {
		width: min(100%, calc(28 * var(--u)));
		max-height: min(85dvh, 100%);
		overflow-y: auto;
		padding: var(--space-4);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--dialog-background);
		color: var(--dialog-color);
		/* Pinned section headers stop at the dialog's own top, in its colour. */
		--pin-top: 0rem;
		--pin-background: var(--dialog-background);
		box-shadow: var(--shadow);
	}
	/* Two panes (`aside`): wider than a plain dialog, its panes scrolling inside it. */
	:global([data-scope='dialog'][data-part='content'][data-panes]) {
		display: flex;
		flex-direction: column;
		width: min(100%, calc(48 * var(--u)));
		overflow: hidden;
		container: dialog-panes / inline-size;
	}
	@media (min-width: 40rem) {
		:global([data-scope='dialog'][data-part='content'][data-size='wide']) {
			width: min(100%, calc(46 * var(--u)));
		}
	}
	:global([data-scope='dialog'][data-part='content'][data-size='full']) {
		display: flex;
		flex-direction: column;
		width: min(100%, calc(56 * var(--u)));
		height: min(100%, calc(46 * var(--u)));
		max-height: none;
		overflow: hidden;
	}
	:global([data-scope='dialog'][data-part='content'][data-size='max']) {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		max-height: none;
		overflow: hidden;
	}
	@media (max-width: 40rem) {
		:global([data-scope='dialog'][data-part='positioner']:has([data-size='full'])),
		:global([data-scope='dialog'][data-part='positioner']:has([data-size='max'])) {
			padding: 0;
		}
		:global([data-scope='dialog'][data-part='content'][data-size='full']),
		:global([data-scope='dialog'][data-part='content'][data-size='max']) {
			width: 100%;
			height: 100%;
			border: 0;
			border-radius: 0;
			padding-top: calc(var(--space-4) + env(safe-area-inset-top));
			padding-bottom: env(safe-area-inset-bottom);
		}
		/* Its actions stand off the screen's edge as they do off a panel's. */
		:global([data-scope='dialog'][data-part='content'][data-size='full']):has(> .actions),
		:global([data-scope='dialog'][data-part='content'][data-size='max']):has(> .actions) {
			padding-bottom: calc(var(--space-4) + env(safe-area-inset-bottom));
		}
	}
	/* The whole screen at every width, clear of the status bar and notch as the board is. */
	:global([data-scope='dialog'][data-part='positioner']:has([data-size='screen'])) {
		padding: 0;
	}
	:global([data-scope='dialog'][data-part='content'][data-size='screen']) {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		max-height: none;
		overflow: hidden;
		border: 0;
		border-radius: 0;
		/*
		 * The bottom as far in as the sides, above the home indicator: the actions sit on the
		 * padding's edge, and with none Execution touched the screen's bottom (Trevor, 2026-10-30).
		 */
		padding: calc(var(--app-top) + var(--menu-inset))
			calc(env(safe-area-inset-right) + var(--space-4))
			calc(env(safe-area-inset-bottom) + var(--space-4))
			calc(env(safe-area-inset-left) + var(--space-4));
	}
	/* The header's buttons --menu-inset from the edges, where the game toolbar's are. */
	:global([data-size='screen']) > .head {
		margin-inline: calc(var(--menu-inset) - var(--space-4));
	}
	:global([data-scope='dialog'][data-part='positioner']:has([data-size='side'])) {
		place-items: stretch start;
		padding: 0;
	}
	/*
	 * The side drawer scrolls its body, not itself, so its top padding (the status bar and
	 * --menu-inset) stays put; the menu in it scrolls its own columns.
	 */
	:global([data-scope='dialog'][data-part='content'][data-size='side']) {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		width: min(85vw, calc(18 * var(--u)));
		max-height: none;
		height: 100%;
		border: 0;
		border-right: var(--card-border);
		border-radius: 0;
		/* Its hamburger in the spot every screen's is (--menu-inset), so it closes where it opened. */
		padding-top: calc(var(--menu-inset) + env(safe-area-inset-top));
		padding-left: calc(var(--menu-inset) + env(safe-area-inset-left));
		padding-right: var(--menu-inset);
	}
	/*
	 * Its own layer for as long as it is open, not only while it fades or slides. Without this the
	 * browser makes a new layer as the animation starts, and a phone could show a frame or two
	 * before that was drawn: the panel vanished, its rows still there over the page (Trevor,
	 * 2027-01-01: "weird flickering between screens"). e2e/animations.e2e.ts checks it.
	 */
	:global([data-scope='dialog']:is([data-part='backdrop'], [data-part='content'])) {
		will-change: opacity;
	}
	:global([data-scope='dialog'][data-part='content'][data-size='side']) {
		will-change: transform;
	}
	:global([data-scope='dialog'][data-part='content'][data-size='side'][data-state='open']) {
		animation: side-in var(--duration-normal) var(--ease-out);
	}
	:global([data-scope='dialog'][data-part='content'][data-size='side'][data-state='closed']) {
		animation: side-out var(--duration-fast) var(--ease-in) forwards;
	}
	:global([data-scope='dialog'][data-state='open']) {
		animation: dialog-in var(--duration-normal) var(--ease-out);
	}
	:global([data-scope='dialog'][data-state='closed']) {
		animation: dialog-out var(--duration-fast) var(--ease-in) forwards;
	}
	:global([data-scope='dialog'][data-part='title']) {
		margin: 0;
		font-family: var(--font-heading);
		font-weight: var(--font-heading-weight);
		font-size: 1.25rem;
		color: var(--heading);
	}
	:global([data-scope='dialog'][data-part='close-trigger']) {
		display: grid;
		place-items: center;
		flex: none;
		padding: 0;
		border: 0;
		/* Not `background: none`: that would reset the shared hover tint (base.css). */
		background-color: transparent;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	/*
	 * `titleBelow`: the buttons and Close alone on the first row, the title under them; or, when
	 * the title fits beside them at its full size, the title on that row too (oneRow sets
	 * data-one-row; Trevor, 2026-11-01). The byline under both, across the dialog.
	 */
	.head[data-title-below] {
		flex-wrap: wrap;
		row-gap: var(--space-1);
	}
	.head[data-title-below] .titled {
		order: 1;
		flex-basis: 100%;
	}
	.head[data-title-below] .head-actions {
		margin-left: auto;
	}
	.head[data-title-below] > :global(.below) {
		order: 2;
		flex-basis: 100%;
		margin: 0;
	}
	.head[data-title-below]:global([data-one-row]) .titled {
		order: 0;
		flex: 1 1 0;
	}
	/* The title's line as tall as the buttons, so the two centre on one line. */
	.head[data-title-below] .titled.with-lead {
		grid-template-rows: minmax(var(--tap-target), auto);
	}
	.head[data-title-below] .titled:not(.with-lead) > :global([data-part='title']) {
		display: flex;
		align-items: center;
		min-height: var(--tap-target);
	}
	.head-actions {
		flex: none;
		display: flex;
		align-items: center;
	}
	/* Close sits as close to the last icon as the icons sit to each other (Trevor, 2026-10-23:
	   uneven gaps); the head's gap stays between the title and the icons. */
	.head-actions + :global([data-part='close-trigger']) {
		margin-left: calc(var(--space-3) * -1);
	}
	/* With the title not drawn, the head's actions start the row and Close keeps the end. */
	.head[data-title-hidden] .head-actions + :global([data-part='close-trigger']) {
		margin-left: auto;
	}
	.titled {
		flex: 1;
		min-width: 0;
	}
	/*
	 * Beside a lead, the lead and the title share the room evenly, each up to its full width,
	 * so a short title stays on one line and a wide badge shrinks with its name ending in "…"
	 * (CharacterBadge's inline ellipsis). A large Names in text size no longer squeezes the
	 * title to a letter per line (Trevor, 2026-10-19). A row of flex items can't share that
	 * way without also shrinking the title.
	 */
	.titled.with-lead {
		display: grid;
		grid-template-columns: minmax(var(--tap-target), auto) minmax(min-content, max-content);
		justify-content: start;
		align-items: center;
		gap: var(--space-3);
	}
	.lead {
		display: flex;
		min-width: 0;
	}
	.lead > :global(.badge) {
		min-width: 0;
		max-width: 100%;
	}
	/*
	 * Full and max dialogs keep the header in place and scroll what is under it, so no caller
	 * has to build its own scroll area (two "can't scroll" bugs came from that, 2026-10-18).
	 * A caller's own `flex: 1` scroll area still fills the body as before.
	 */
	.body {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		/* Clipped top and bottom only, so what reaches into the dialog's side padding (a
		   character type's band, Collapsible) keeps its ends. */
		overflow-x: visible;
		overflow-y: clip;
	}
	/* A scroll box clips sideways too, so it reaches out into the dialog's side padding and
	   gives that room back inside: a character type's band, which reaches into the gutter,
	   is drawn whole (Trevor, 2026-11-01: the Script view's Townsfolk band "still covered"). */
	.body[data-scroll] {
		margin-inline: calc(-1 * var(--space-3));
		padding-inline: var(--space-3);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	/*
	 * Two panes: stacked on a phone, the aside on top (held there while the other scrolls,
	 * unless `pinAside` is false), and side by side, the aside first, once there is room.
	 */
	.panes {
		display: grid;
		flex: 1;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr);
		gap: var(--space-3);
		min-height: 0;
		margin-top: var(--space-3);
		/* Each pane scrolls, and a scroll box clips sideways too, so the panes and each pane
		   reach out into the dialog's side padding and give that room back inside: a character
		   type's band, which reaches into the gutter (Collapsible), is drawn whole (Trevor,
		   2026-11-01: Add late player's Townsfolk band cut off). */
		margin-inline: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.aside,
	.pane {
		min-width: 0;
		margin-inline: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
	}
	.panes[data-pin] {
		overflow: hidden;
	}
	.panes[data-pin] > .pane {
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	@container dialog-panes (min-width: 36rem) {
		.panes,
		.panes[data-pin] {
			grid-template-columns: var(--aside-column, minmax(0, 1fr)) minmax(0, 2fr);
			grid-template-rows: minmax(0, 1fr);
			gap: var(--space-4);
			overflow: hidden;
		}
		.aside,
		.pane,
		.panes[data-pin] > .pane {
			overflow-y: auto;
			overscroll-behavior: contain;
		}
	}
	/* Bottom right, and in view at the bottom of a long dialog (Trevor, 2026-10-17). */
	.actions {
		--modal-actions-background: var(--dialog-background);
		position: sticky;
		bottom: calc(-1 * var(--space-4));
		/* Over a section heading that scrolls under it, which took the taps meant for Cancel. */
		z-index: var(--z-pinned-top);
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
		margin-top: var(--space-4);
		padding-bottom: var(--space-4);
		margin-bottom: calc(
			-1 * var(--space-4)
		); /* overlap-ok: gives back the padding that lets the pinned actions meet the edge */
		background: var(--dialog-background);
	}
	.actions :global(.modal-actions) {
		position: static;
		padding-top: 0;
	}

	@keyframes -global-dialog-in {
		from {
			opacity: 0;
		}
	}
	@keyframes -global-side-in {
		from {
			transform: translateX(-100%);
		}
	}
	@keyframes -global-side-out {
		to {
			transform: translateX(-100%);
		}
	}
	@keyframes -global-dialog-out {
		to {
			opacity: 0;
		}
	}
</style>
