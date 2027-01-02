<script lang="ts">
	import { onDestroy, type ComponentProps, type Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { pageName, type NamedPage } from '#lib/features/shell/page-names.ts';
	import PageMenuButton from '#lib/features/shell/PageMenuButton.svelte';
	import { showsAppShell } from '#lib/features/shell/shell.ts';
	import { navDrawer } from '#lib/features/shell/nav-drawer.svelte.ts';
	import { fitWords } from '#lib/ui/fit-words.ts';
	import { oneRow } from '#lib/ui/one-row.ts';
	import { stayAtSection } from '#lib/ui/stay-at-section.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type Menu from '#lib/ui/primitives/Menu.svelte';
	import Columns from './Columns.svelte';
	import type { Crumb } from './crumbs.ts';
	import PageBar from './PageBar.svelte';
	import { showPageGlow } from './page-glow.svelte.ts';

	interface Props {
		/**
		 * The page's one `<h1>`; every page has one, so screen readers can find it. Only for a page
		 * named by what it shows (a script, a person): a page with a fixed address takes its name
		 * from page-names.ts, whatever is passed here.
		 */
		title?: string;
		/**
		 * For a page drawn over another's address, such as sign-in over the page that asked: the
		 * address whose name it takes, instead of the route's.
		 */
		at?: NamedPage;
		/** Drawn in place of the title's words, which it must say as text too (the app's logo). */
		heading?: Snippet;
		/** Before the title, in the same heading (the locked draw's script logo). */
		lead?: Snippet;
		/**
		 * The pages above this one, nearest last, as links on the bar's path ("Workshop ›
		 * Categories › Werewolf"). The sidebar's section is there already, and the title ends it.
		 */
		crumbs?: readonly Crumb[];
		/**
		 * The page's own buttons at the end of its bar (Trevor, 2026-12-28, picked "E"): IconButtons
		 * and Menus, each for the page as a whole (Save, Share, Refresh). Their names show beside the
		 * icons while there is room. Three at most, or a phone's title has no room left.
		 */
		actions?: Snippet;
		/** The page's other actions: buttons too where three or fewer fit, else in a ⋯ menu. */
		more?: ComponentProps<typeof Menu>['items'];
		/**
		 * The title on its own line under the action row, so a row of player controls and the
		 * hamburger never squeeze it (Trevor, 2026-10-26: "move the script name down from the
		 * top of player view, still in header area, but lower").
		 */
		titleBelow?: boolean;
		/**
		 * With `titleBelow`: how many buttons the title's row keeps room for, shown or not, so a
		 * button that appears later never moves the title (oneRow).
		 */
		actionSlots?: number;
		/**
		 * A fact or two about what's shown (an author, a date, the script in play), muted after the
		 * title; with `titleBelow`, one line under it. Never a sentence saying what the page is for
		 * (Trevor, 2026-12-26). One of the app's own pages, such as API, has none at all (Trevor,
		 * 2026-12-27: "no pages are allowed text beneath the name of the page"): page-name.test.ts
		 * lists who may.
		 */
		subtitle?: Snippet;
		/**
		 * The page's search, drop-downs and view switches, on its bar before the buttons: the
		 * controls themselves with no box round them, as the bar lays them out. Under the title only
		 * where they don't fit beside it. More than three of them go behind a Filters button.
		 */
		toolbar?: Snippet;
		/**
		 * A column beside the content on a computer window (counts, players, the check), each
		 * scrolling on its own (Columns); above the content on phones and tablets.
		 */
		side?: Snippet;
		/**
		 * Phones and tablets: the side's pieces join the page's flow instead of sitting in one
		 * block, so a sticky piece (setup's counts and search) stays in view while the content
		 * scrolls under it.
		 */
		sideFlow?: boolean;
		/** The content lays out in two columns on a wide computer window (Account). */
		columns?: boolean;
		/** Uses the whole window's width, with no page maximum (the Character Analyzer). */
		wide?: boolean;
		/** No hamburger: a draw locked behind its PIN, the one screen the menu can't leave. */
		locked?: boolean;
		/**
		 * The content fills the rest of the window and scrolls inside itself, so the window
		 * never scrolls and no scrollbar runs down the screen's edge (Trevor, 2026-11-06: the
		 * Library's scrollbar belongs inside the Library).
		 */
		fill?: boolean;
		/**
		 * A work screen with parts of its own (the Library's folders, list and item): the content
		 * runs from the sidebar to the window's edges with no margin or frame, a line between its
		 * parts, and each part brings its own padding (Trevor, 2026-12-23: "might as well use full
		 * space"). A page people read or fill in keeps its margins.
		 */
		full?: boolean;
		/**
		 * Legal text people read through (Terms, Privacy, Security, Ages): its paragraphs and
		 * lists run to both edges (Trevor, 2026-12-25: "use justified text format"), whatever
		 * Settings > Text says for the rest of the app. Left aligned for someone who gave letters
		 * or lines more room there, as uneven gaps between words make that text harder to read.
		 * Their paragraphs and lists are also spaced here, the same on each (Trevor, 2026-12-28),
		 * so no legal page sets its own.
		 */
		legal?: boolean;
		/**
		 * The page's bar has the app's search open already, in its `toolbar` (SearchBox): the
		 * Workshop's Search and Discover. Every other page has its icon at the end of the bar.
		 */
		searchOpen?: boolean;
		/**
		 * A bar held at the foot of the screen under the content (a list's page numbers), in the
		 * same place however little there is above it (Trevor, 2026-12-28). It has the top bar's
		 * ground, and its room is kept, so nothing is hidden under it.
		 */
		foot?: Snippet;
		children: Snippet;
	}

	let {
		title: given = '',
		at,
		heading,
		lead,
		crumbs,
		actions,
		more,
		titleBelow = false,
		actionSlots,
		subtitle,
		toolbar,
		side,
		sideFlow = false,
		columns = false,
		wide = false,
		locked = false,
		fill = false,
		full = false,
		legal = false,
		searchOpen = false,
		foot,
		children
	}: Props = $props();

	const named = $derived(pageName(at ?? page.route?.id));
	const title = $derived(named ? t(named) : given);

	// Before the title: the hamburger while no sidebar shows
	// (phones, tablets, a closed sidebar), since there is no app header (2026-10-22). A game's
	// screens and every step of setting one up have no sidebar at any width, so theirs always
	// shows and opens the drawer (Trevor, 2026-12-24, picked "A: Menu button on every step").
	showPageGlow();
	const showMenu = $derived(!locked && (navDrawer.pageButton || !navDrawer.sidebarMounted));
	let row = $state<HTMLElement>();
	// A byline with no words yet (the player screen's line kept free for the script's author)
	// stays under the band's line, so every page's band ends after its title or its byline
	// (Trevor, 2026-11-12: B).
	let blankSubtitle = $state(false);
	const watchBlank: Attachment<HTMLElement> = (node) => {
		const check = () => (blankSubtitle = !node.textContent?.trim());
		check();
		const observer = new MutationObserver(check);
		observer.observe(node, { childList: true, subtree: true, characterData: true });
		return () => observer.disconnect();
	};

	// A link to a section of a legal page (the forum rules' links to the Terms) stays on it.
	let leaveSection = () => {};
	afterNavigate(({ to }) => {
		leaveSection();
		leaveSection = legal && to?.url.hash ? stayAtSection(to.url.hash) : () => {};
	});
	onDestroy(() => leaveSection());
</script>

<!--
	The frame of every page reached from the sidebar (Trevor, 2026-10-17): one width and gutter
	with no narrower variant, so About and Support match Roadmap and Changelog (Trevor, 2026-10-26);
	its bar (PageBar), then the content.
	No Back button: the sidebar navigates. Overlays (dialogs, sheets) go beside it, not inside.
-->
<main class="page" class:wide class:fill class:full class:legal class:footed={foot}>
	<PageMenuButton show={showMenu} noLogo={!!heading} />
	{#if titleBelow}
		<div class="head">
			<header class="head-grid">
				<span
					class="head-band"
					class:with-subtitle={!!subtitle && !blankSubtitle}
					aria-hidden="true"
				></span>
				<!-- The title on the buttons' row when it fits there at full size, else under them
			     (Trevor, 2026-11-01); the byline under both, across the page. -->
				<div
					class="title-row"
					data-title-below=""
					bind:this={row}
					{@attach oneRow(
						{
							title: () => row?.querySelector('h1'),
							actions: () => row?.querySelector('.actions'),
							others: () => [row?.querySelector('.menu-room')],
							slots: actionSlots,
							// The logo beside the hamburger, whose room the title needs first.
							spare: !heading
						},
						title,
						showMenu
					)}
				>
					{#if showMenu}<span class="menu-room" class:with-logo={!heading} aria-hidden="true"
						></span>{/if}
					<h1>
						{#if lead}{@render lead()}{/if}{#if heading}{@render heading()}{:else}<span
								class="title-text sign-title"
								{@attach fitWords(title)}>{title}</span
							>{/if}
					</h1>
					{#if actions}<div class="actions" data-testid="page-actions">
							{@render actions()}
						</div>{/if}
				</div>
				{#if subtitle}<p class="subtitle" {@attach watchBlank}>{@render subtitle()}</p>{/if}
			</header>
		</div>
	{:else}
		<PageBar
			{title}
			{heading}
			{lead}
			{crumbs}
			facts={subtitle}
			{toolbar}
			{actions}
			{more}
			search={!searchOpen && !locked && showsAppShell(page.data)}
			menuRoom={showMenu}
		/>
	{/if}
	{#if side}
		<Columns
			template="calc(28 * var(--u)) minmax(0, 1fr)"
			start={side}
			flow={sideFlow ? 'start' : undefined}
		>
			<div class="content" class:columns>{@render children()}</div>
		</Columns>
	{:else}
		<div class="content" class:columns>{@render children()}</div>
	{/if}
	{#if foot}<footer class="foot" data-testid="page-foot">{@render foot()}</footer>{/if}
</main>

<style>
	.page {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		max-width: var(--page-max);
		margin: 0 auto;
		/* The title row starts level with the hamburger and the sidebar's name row. */
		padding: var(--menu-inset) var(--page-gutter) var(--space-6);
		--pin-background: var(--page-pin);
	}
	/* Sections are open on the page, with no box round them, only a line between them (Panel;
	   Trevor, 2026-12-28, picked "open page"). */
	.content {
		--panel-page-inset: 0rem;
		--panel-edge: 0;
		--panel-radius: 0;
		--panel-ground: none;
		--panel-column: var(--space-5);
		--panel-lift: calc(-1 * var(--space-2));
	}
	/* On a phone their lines run from edge to edge, the first section straight under the bar. */
	@media (max-width: 40rem) {
		.content {
			--panel-page-inset: var(--page-gutter);
			--panel-reach: calc(-1 * var(--page-gutter));
			--panel-lift: calc(-1 * var(--space-4));
		}
	}
	.page.wide {
		/* Nothing beyond the gutter, so a pane beside the content may reach over it to the
		   screen's edge (BesidePane). */
		--beside-edge: var(--page-gutter);
		max-width: none;
	}
	/* The window's height under the status bar, the content taking what the title leaves. */
	.page.fill,
	.page:has(:global([data-side-by-side])) {
		display: flex;
		flex-direction: column;
		height: calc(var(--screen-height) - var(--app-top) - env(safe-area-inset-bottom));
		padding-bottom: var(--space-4);
	}
	/* Columns side by side (Columns.svelte) keep a readable height: a window shorter than that
	   scrolls as a page. */
	.page:has(:global([data-side-by-side])) {
		min-height: calc(24 * var(--u));
	}
	/* Above a bar held at the screen's foot, whose room is kept below the page with a space over
	   it (base.css), so the page keeps none of its own. */
	:global(body:has(.pinned-bottom)) .page:has(:global([data-side-by-side])) {
		height: calc(
			var(--screen-height) - var(--app-top) - env(safe-area-inset-bottom) - var(--pinned-room) -
				var(--space-4)
		);
		padding-bottom: 0;
	}
	:global(body:has(.pinned-bottom)) .page.fill {
		height: calc(
			var(--screen-height) - var(--app-top) - env(safe-area-inset-bottom) - var(--pinned-room) -
				var(--space-4)
		);
		padding-bottom: 0;
	}
	/* Typing in it, only what is shown above the on-screen keyboard (keyboard-inset.ts), so a
	   chat's name and last lines stay on the screen, as in a game's pane (PaneScreen). */
	:global(html[data-keyboard]) .page.fill {
		position: relative;
		top: var(--keyboard-top, 0rem);
		height: calc(
			var(--screen-height) - var(--app-top) - var(--keyboard-top, 0rem) -
				max(var(--keyboard-inset, 0rem), env(safe-area-inset-bottom))
		);
	}
	.page.fill > .content,
	.page:has(:global([data-side-by-side])) > .content {
		flex: 1;
		min-height: 0;
		grid-template-rows: minmax(0, 1fr);
		align-content: stretch;
	}
	/* At least the window's height, so the bar at its foot is at the screen's. Where a call has a
	   bar there already, its room and the space over it are the body's (base.css). */
	.page.footed {
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		min-height: calc(
			var(--screen-height) - var(--app-top) - env(safe-area-inset-bottom) - var(--foot-under, 0rem)
		);
		padding-bottom: 0;
	}
	:global(body:has(.pinned-bottom)) .page.footed {
		--foot-under: calc(var(--pinned-room) + var(--space-4));
	}
	.page.footed > .content {
		flex: 1;
	}
	.foot {
		position: sticky;
		bottom: var(--pinned-room, 0rem);
		z-index: var(--z-raised);
		margin-inline: calc(
			-1 * var(--bar-reach, var(--page-gutter))
		); /* overlap-ok: the bar takes the page's gutters */
		padding: var(--space-2) var(--page-gutter);
		border-top: 1px solid var(--border); /* px-ok: a hairline, as the top bar's */
		background: var(--dialog-background, var(--surface));
		font-family: var(--font-control);
	}
	/* Over a phone's own bar as well, whose room the page doesn't have. */
	:global(body:not(:has(.pinned-bottom))) .foot {
		margin-bottom: calc(-1 * env(safe-area-inset-bottom)); /* overlap-ok: the room kept for it */
		padding-bottom: calc(var(--space-2) + env(safe-area-inset-bottom));
	}
	/* A work screen: the content starts at the header's line and reaches every edge. */
	.page.full {
		align-content: start;
		gap: 0;
		width: 100%;
		max-width: none;
		min-height: calc(var(--screen-height) - var(--app-top) - env(safe-area-inset-bottom));
		padding-inline: 0;
		padding-bottom: 0;
		--bar-reach: 0rem;
	}
	.page.full:has(:global([data-side-by-side])) {
		min-height: calc(24 * var(--u));
	}
	/* One that fills the window ends above a bar at the screen's foot, as its height does (.fill). */
	:global(body:has(.pinned-bottom)) .page.full.fill {
		min-height: 0;
	}
	/* Its parts scroll themselves, so no room is kept for the window's scrollbar. */
	:global(html:has(.page.full.fill)) {
		scrollbar-gutter: auto;
	}
	/* Keeps the title clear of the hamburger, one spacing step after it. */
	.menu-room {
		flex: none;
		width: max(0rem, calc(var(--menu-inset) + var(--tap-target) - var(--page-gutter)));
	}
	/* And of the logo beside it on laptops and tablets (PageMenuButton), as wide as it is at its
	   usual height, one step wider before the title. */
	@media (min-width: 40.01rem) {
		.menu-room.with-logo {
			width: calc(
				var(--menu-inset) + var(--tap-target) + var(--menu-gap) + 7.9 * var(--u) + var(--space-3) -
					var(--page-gutter)
			);
		}
		/* A title that fits beside its buttons only without the logo has its room (oneRow). */
		.title-row:global([data-no-spare]) .menu-room.with-logo {
			width: max(0rem, calc(var(--menu-inset) + var(--tap-target) - var(--page-gutter)));
		}
		.page:has(> .head .title-row:global([data-no-spare])) > :global(.menu-spot [data-page-logo]) {
			display: none;
		}
	}
	.head {
		container: page-head / inline-size;
	}
	/*
	 * The head's parts on one grid, so the band can end after the title or its byline while a
	 * phone's row of text buttons sits under it. Each part names its row: the title's row,
	 * the byline, then (phones) the buttons.
	 */
	.head-grid {
		display: grid;
		grid-template-columns: [full-start] minmax(0, 1fr) [full-end];
	}
	.head-grid > * {
		grid-column: full;
	}
	.title-row {
		grid-row: 1;
	}
	.subtitle {
		grid-row: 2;
		margin: var(--space-1) 0 0;
		color: var(--on-surface-muted);
	}
	/*
	 * The page's title and byline on a raised band with a line along its foot, set apart from
	 * the content as the bottom tab bar is (Trevor, 2026-11-10: C2), the same on every page:
	 * buttons under the title and a byline with no words yet stay below the line (Trevor,
	 * 2026-11-12: B). The band reaches out over the page's top padding, its gutters and half the
	 * gap under it, so nothing moves; it scrolls away with the page. A plain box behind the
	 * parts, not a layer: no stacking context, so a full-screen stage or a menu inside the page
	 * still rises over the status bar's strip, and the hamburger sits over the band.
	 */
	.head-band {
		--band-foot: calc(0.5 * var(--space-4));
		grid-row: 1 / 2;
		align-self: stretch;
		margin: calc(-1 * var(--menu-inset)) calc(-1 * var(--page-gutter)) calc(-1 * var(--band-foot)); /* overlap-ok: the band takes the page's padding and half the gap under it */
		border-bottom: 1px solid var(--border); /* px-ok: a hairline, as the tab bar's */
		background: var(--surface-raised);
	}
	.head-band.with-subtitle {
		grid-row: 1 / 3;
	}
	.title-row {
		display: grid;
		gap: var(--space-2);
	}
	h1 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		/* As tall as the hamburger, so the two centre on one line. */
		min-height: var(--tap-target);
		margin: 0;
		font-size: var(--page-title-size);
	}
	/* A word never breaks in the middle (2026-10-23): one that wraps shrinks until its longest word
	   fits (fitWords). Only below that, on the narrowest phone at the largest text, does a
	   word break, rather than push the page sideways. */
	.title-text {
		min-width: 0;
		font-size: calc(1em * var(--fit, 1));
		overflow-wrap: break-word;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	/*
	 * `titleBelow`: the buttons alone on the first row, level with the hamburger, with the title
	 * under them from the page's edge; or, when the title fits beside them at its full size,
	 * the title on that row too (oneRow sets data-one-row; Trevor, 2026-11-01). The byline under
	 * both, across the page.
	 */
	.title-row[data-title-below] {
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas:
			'. actions'
			'title title';
		align-items: center;
		row-gap: var(--space-1);
		column-gap: var(--space-3);
	}
	.title-row[data-title-below]:global([data-one-row]) {
		grid-template-areas: 'title actions';
	}
	/* Room for the hamburger before the title, when the title shares the buttons' row. Without
	   it the buttons have the whole first row, the hamburger floating over its empty start. */
	.title-row[data-title-below] > .menu-room {
		display: none;
	}
	.title-row[data-title-below]:global([data-one-row]) > .menu-room {
		display: block;
	}
	.title-row[data-title-below]:global([data-one-row]):has(> .menu-room) {
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas: 'room title actions';
	}
	.title-row[data-title-below] > .menu-room {
		grid-area: room;
	}
	.title-row[data-title-below] > h1 {
		grid-area: title;
	}
	.title-row[data-title-below] > .actions {
		grid-area: actions;
		flex-wrap: nowrap;
		justify-content: flex-end;
		min-height: var(--tap-target);
	}
	.content {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-5);
	}
	.content > :global(*) {
		min-width: 0;
	}
	/* A section's own gap parts its paragraphs and lists, and the items of a list of prose stand a
	   little apart. No specificity, so a page's styled lists keep their own spacing. */
	:global(:where(.page.legal) :where(p, ul)) {
		margin: 0;
	}
	:global(:where(.page.legal) :where(ul:not([class]) > li + li)) {
		margin-top: var(--space-2);
	}
	/* Long words split, so a phone's short lines don't open wide gaps. */
	:global(:root:not([data-roomy-text])) .legal > .content :global(:is(p, li)) {
		text-align: justify;
		hyphens: auto;
	}
	.legal > .content :global(li :is(h3, button)) {
		text-align: start;
		hyphens: manual;
	}
	/*
	 * Two columns once the window has room for both beside an open sidebar (14u), so opening
	 * or closing the sidebar never moves sections between one and two columns (Trevor,
	 * 2026-10-18: Account looked different after toggling it). Decided by the window, not
	 * by the room the sidebar leaves. Each section starts at the top of its row.
	 */
	@media (min-width: 94rem) {
		.content.columns {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
		}
	}
</style>
