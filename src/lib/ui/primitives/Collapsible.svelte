<script lang="ts" module>
	import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

	const PREFIX = 'grim-games:collapsed:';
	const GROUP_PREFIX = 'grim-games:collapsed-group:';

	// '1' closed, '0' opened (only stored for a section that starts closed), else the default.
	function readOpen(key: string, defaultOpen: boolean): boolean {
		const stored = readStoredText(PREFIX + key);
		return stored === undefined ? defaultOpen : stored !== '1';
	}

	// Storage blocked: the section still opens and closes for this visit.
	function writeOpen(key: string, open: boolean, defaultOpen = true): void {
		writeStoredText(PREFIX + key, open === defaultOpen ? undefined : open ? '0' : '1');
	}

	/**
	 * Which section of each group is open: one at a time, so a long list of sections (the pane's
	 * Theme) never runs on (Trevor, 2026-11-18: "collapsible may go on way too long").
	 */
	const groupOpen = $state<Record<string, string | undefined>>({});

	/** Opens a remembered section before it is shown, e.g. a link straight to its content. */
	export function rememberOpen(key: string): void {
		writeStoredText(PREFIX + key, '0');
	}

	/** Opens the section `key` of `group` before it is shown, or closes it if it was the open one. */
	export function showSection(group: string, key: string, open: boolean): void {
		const now = groupOpen[group] ?? readStoredText(GROUP_PREFIX + group);
		groupOpen[group] = open ? key : now === key ? undefined : now;
		writeStoredText(GROUP_PREFIX + group, groupOpen[group]);
	}

	/*
	 * A pinned header is only filled while it is stuck, with rows passing under it. At rest it
	 * shows whatever box it sits in, so a section in a card, panel or banner never shows the
	 * page's backdrop as a band behind its title (Trevor, 2026-11-06). One listener for every
	 * pinned header; it is stuck when it has moved down from the top of its own section.
	 */
	// Not reactive state: only the scroll listener reads it.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const pinnedHeads = new Set<HTMLElement>();
	let frame = 0;

	function markStuck(head: HTMLElement): void {
		const section = head.parentElement;
		if (!section) return;
		// Where it sits unstuck: under its section's top line and padding, plus its own margin.
		const box = getComputedStyle(section);
		const rest =
			section.clientTop +
			(parseFloat(box.paddingTop) || 0) +
			(parseFloat(getComputedStyle(head).marginTop) || 0);
		const top = head.getBoundingClientRect().top;
		const stuck = top - section.getBoundingClientRect().top - rest > 0.5;
		head.toggleAttribute('data-stuck', stuck);
		// Stuck a scroll box's top padding below its edge, rows passed by in that strip above it
		// (Trevor, 2026-11-18: "i can see behind the collapsible menus"). The fill reaches up over
		// the strip; no further, so it never covers a bar or a parent's header pinned above it.
		const scroller = stuck ? scrollBoxOf(head) : undefined;
		const gap = scroller ? top - scroller.getBoundingClientRect().top - scroller.clientTop : 0;
		const padding = scroller ? parseFloat(getComputedStyle(scroller).paddingTop) || 0 : 0;
		if (gap > 0.5 && gap <= padding + 0.5) head.style.setProperty('--pin-reach', `${gap}px`);
		else head.style.removeProperty('--pin-reach');
	}

	/** The nearest box above `element` that scrolls up and down itself; none for the page. */
	function scrollBoxOf(element: HTMLElement): HTMLElement | undefined {
		for (let node = element.parentElement; node; node = node.parentElement) {
			// By the element's own document: a game's pane can be in another window (PaneWindow).
			if (node === node.ownerDocument.body || node === node.ownerDocument.documentElement)
				return undefined;
			const { overflowY } = getComputedStyle(node);
			if (overflowY === 'auto' || overflowY === 'scroll') return node;
		}
		return undefined;
	}

	function markAll(): void {
		frame = 0;
		for (const head of pinnedHeads) markStuck(head);
	}

	function schedule(): void {
		if (!frame) frame = requestAnimationFrame(markAll);
	}

	function watchPinned(head: HTMLElement): () => void {
		// Its own document's: a game's pane can be in another window (PaneWindow). Added again for
		// each header there, which a browser takes as one.
		const page = head.ownerDocument;
		// Capture: a dialog's or sheet's own scroll box scrolls without the page.
		page.addEventListener('scroll', schedule, { capture: true, passive: true });
		page.defaultView?.addEventListener('resize', schedule, { passive: true });
		pinnedHeads.add(head);
		markStuck(head);
		// Opening, closing or rows changing above it moves it without a scroll.
		const resized = new ResizeObserver(schedule);
		if (head.parentElement) resized.observe(head.parentElement);
		return () => {
			resized.disconnect();
			pinnedHeads.delete(head);
			head.removeAttribute('data-stuck');
			head.style.removeProperty('--pin-reach');
			if (![...pinnedHeads].some((other) => other.ownerDocument === page)) {
				page.removeEventListener('scroll', schedule, { capture: true });
				page.defaultView?.removeEventListener('resize', schedule);
			}
		};
	}
</script>

<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from './CountBadge.svelte';
	import { useLook } from '#lib/ui/themes/look.ts';
	import type { TypeTone } from '#lib/core/data/character-type.ts';

	interface Props {
		title: string;
		/** Remembers open or closed on this device under this key; leave out to not remember. */
		storageKey?: string;
		/** Heading level of the title. */
		level?: 2 | 3 | 4;
		/** A section of a page (PageSection), its title in sign capitals like the others. */
		ofPage?: boolean;
		/** A character type's colour family (`typeTone`). */
		tone?: TypeTone;
		/**
		 * A band for a section among type bands that isn't a character type: `outline` has no
		 * fill, only a gold edge (the Script sheet's Jinxes; Trevor, 2026-11-03, picked "B");
		 * `fill` is filled like a type band (the Script sheet's Players; Trevor, 2026-11-13).
		 */
		band?: 'outline' | 'fill';
		/**
		 * Shown open regardless of the remembered choice, e.g. while a search is typed so every
		 * match is visible. The header can't close it meanwhile; the remembered choice is kept.
		 */
		forceOpen?: boolean;
		/**
		 * Nothing to show but "None": closed, and opened again as soon as something appears
		 * (Trevor, 2026-10-18). The header still opens it meanwhile; nothing is remembered.
		 */
		empty?: boolean;
		/**
		 * Starts closed every time, whatever was remembered, and its opening isn't remembered:
		 * for a section rarely needed, like setup's Travellers (Trevor, 2026-10-18).
		 */
		startClosed?: boolean;
		/** Extra content at the end of the header row (a count, a badge); not part of the tap. */
		aside?: Snippet;
		/**
		 * Content at the start of the header row, before the caret and not part of the tap, e.g.
		 * a player's avatar, which opens their profile (Trevor, 2026-10-31: Players).
		 */
		lead?: Snippet;
		/**
		 * Replaces the title's text inside the tap, for a heading that is more than words, e.g. a
		 * player's name and character badges and status marks. Nothing in it may be a control.
		 * Its text names the button; `title` is then unused on screen.
		 */
		label?: Snippet;
		/**
		 * The aside sits right after the title instead of at the row's far end, e.g. an (i)
		 * that explains the heading (Trevor, 2026-10-18).
		 */
		asideByTitle?: boolean;
		/**
		 * How many items it holds, shown beside the title while closed, so a closed section
		 * still says what is inside (Trevor, 2026-10-19).
		 */
		count?: number;
		/** Shows the count while open too, e.g. a list whose length changes as it is filtered. */
		countOpen?: boolean;
		/** Starts closed until opened (e.g. About's Advanced part); remembered like any other. */
		defaultOpen?: boolean;
		/**
		 * What it holds is only made while it is open, e.g. one of many rows that each open to a
		 * list of their own (Players' rows).
		 */
		lazy?: boolean;
		/** Kept in place but can't open yet, e.g. while what it holds is still loading. */
		disabled?: boolean;
		/**
		 * The header stays at the top of whatever scrolls while its section passes under it, and
		 * the next section's header pushes it off (Trevor, 2026-10-31: "probably just for
		 * everything"). `--pin-top` and `--pin-background` say where it stops and what fills it;
		 * off only where something else already holds that spot.
		 */
		pinned?: boolean;
		/**
		 * Sections with the same group open one at a time: opening one closes the others, and the
		 * open one is remembered on this device. Each needs its own `storageKey` (or title).
		 */
		group?: string;
		children: Snippet;
	}

	let {
		title,
		storageKey,
		level = 2,
		ofPage = false,
		tone,
		band,
		forceOpen = false,
		empty = false,
		startClosed = false,
		aside,
		lead,
		label,
		asideByTitle = false,
		count,
		countOpen = false,
		defaultOpen = true,
		disabled = false,
		lazy = false,
		pinned = true,
		group,
		children
	}: Props = $props();

	const look = useLook();
	/** The theme's heading style; a type's band and a row with its own label keep theirs. */
	const style = $derived(tone || band || label ? undefined : look.current.headings);

	// Open by default; a section closed before stays closed. Read again if the key changes.
	let open = $derived(
		!startClosed && (storageKey ? readOpen(storageKey, defaultOpen) : defaultOpen)
	);
	let openWhileEmpty = $state(false);
	// Something appeared: open it, even if it was closed before.
	let wasEmpty = untrack(() => empty);
	$effect.pre(() => {
		if (wasEmpty && !empty) {
			open = true;
			if (storageKey) writeOpen(storageKey, true, defaultOpen);
		}
		if (empty && !wasEmpty) openWhileEmpty = false;
		wasEmpty = empty;
	});
	const member = $derived(storageKey ?? title);
	untrack(() => {
		if (group && !(group in groupOpen)) groupOpen[group] = readStoredText(GROUP_PREFIX + group);
	});
	const shown = $derived(
		!disabled &&
			(forceOpen || (empty ? openWhileEmpty : group ? groupOpen[group] === member : open))
	);
	const id = $props.id();
	let head = $state<HTMLElement>();
	$effect(() => {
		if (pinned && head) return watchPinned(head);
	});

	function toggle() {
		if (forceOpen || disabled) return;
		if (empty) {
			openWhileEmpty = !openWhileEmpty;
			return;
		}
		if (group) {
			groupOpen[group] = groupOpen[group] === member ? undefined : member;
			writeStoredText(GROUP_PREFIX + group, groupOpen[group]);
			return;
		}
		open = !open;
		if (storageKey && !startClosed) writeOpen(storageKey, open, defaultOpen);
	}
</script>

<!--
	A section whose whole header row opens and closes it, with a caret like a menu. Closed
	sections keep their header, so only the content below moves. Every caret in the app is this
	one (`grim/caret-section`), so they share one indent, spacing and count badge, and a line
	above it whenever something sits above it (wrapped ones: SectionStack) (Trevor, 2026-10-27).
-->
<section
	class="collapsible"
	data-open={shown ? '' : undefined}
	data-pinned={pinned ? '' : undefined}
	data-style={style}
>
	<div
		bind:this={head}
		class="head"
		data-type-band={tone ?? band}
		data-aside-by-title={asideByTitle ? '' : undefined}
	>
		{#if lead}<div class="lead">{@render lead()}</div>{/if}
		<svelte:element this={`h${level}`} class="title">
			<button
				type="button"
				class="toggle"
				aria-expanded={shown}
				aria-disabled={forceOpen ? 'true' : undefined}
				{disabled}
				aria-controls="{id}-body"
				onclick={toggle}
			>
				<span class="caret" aria-hidden="true" data-caret><Icon name="expand" /></span>
				{#if label}<span class="label custom">{@render label()}</span>{:else}<span
						class="label"
						class:sign-title={ofPage}>{title}</span
					>{/if}
				{#if count !== undefined && (countOpen || !shown)}<span
						class="count"
						aria-hidden="true"
						data-testid="section-count"><CountBadge {count} /></span
					>{/if}
			</button>
		</svelte:element>
		{#if aside}<div class="aside">{@render aside()}</div>{/if}
	</div>
	<div id="{id}-body" class="body" hidden={!shown}>
		{#if shown || !lazy}{@render children()}{/if}
	</div>
</section>

<style>
	/* A line between it and anything above it in the same box (Trevor, 2026-10-27); a stack of
	   wrapped sections gets the same line from SectionStack. */
	.collapsible:not(:first-child) {
		border-top: 1px solid var(--border);
	}
	/* A character type's band marks where its list starts, so no line above it or under its
	   list's end (Trevor, 2026-10-31: "not sure we need the additional horizontal line"). */
	.collapsible:has(> .head[data-type-band]),
	.collapsible:has(> .head[data-type-band]) + :global(*) {
		border-top: 0;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	/* A header only sticks within its own section, so the next one's takes over at the top. */
	.collapsible[data-pinned] > .head {
		position: sticky;
		top: var(--pin-top, 0rem);
		/* Over the rows passing under it, under any band, bar or heading pinned above it. */
		z-index: var(--z-pinned);
	}
	/* Filled only while stuck, so at rest it is the box it sits in (no band behind it). */
	/* data-stuck is set by watchPinned above, so Svelte cannot see it in the markup. */
	.collapsible[data-pinned] > .head:global([data-stuck]) {
		background: var(--pin-background, var(--surface));
		background-attachment: fixed;
	}
	/* Up over a scroll box's top padding, where the header stops below the box's edge. */
	.collapsible[data-pinned] > .head:global([data-stuck])::after {
		content: '';
		position: absolute;
		inset-inline: 0;
		bottom: 100%;
		height: var(--pin-reach, 0rem);
		background: var(--pin-background, var(--surface));
		background-attachment: fixed;
		pointer-events: none;
	}
	/* A section inside a pinned one stops under its parent's header. */
	.collapsible[data-pinned] :global(.collapsible[data-pinned] > .head) {
		top: calc(var(--pin-top, 0rem) + var(--tap-target));
	}
	.title {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: inherit;
	}
	.head[data-aside-by-title] .title {
		flex: 0 1 auto;
	}
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--collapsible-heading, var(--heading));
		font: inherit;
		font-size: var(--section-title-size);
		font-weight: 600;
		text-align: start;
		cursor: pointer;
		touch-action: manipulation;
	}
	:global(:where(:root[data-quiet-headings])) .toggle:where(:not(:global([data-board-colours] *))) {
		color: var(--collapsible-heading, var(--on-surface));
	}
	.label.sign-title {
		font-size: var(--section-sign-size);
	}
	/* A character type's heading is a band in its tokens' colour, like the name band on its
	   characters' rows (Trevor, 2026-10-31, picked "B · Band"; colours in base.css). The band
	   is drawn behind the row, so a header pinned over a list keeps its own background round
	   the band's ends. It reaches out into the gutter rather than pushing its caret in, so
	   every caret keeps one indent (e2e/caret-dividers.e2e.ts). */
	.head[data-type-band] {
		position: relative;
		forced-color-adjust: none;
		isolation: isolate;
		/* Padding, not margin, so a pinned band's fill covers the room round it too and no row
		   shows above or under it as it passes (Trevor, 2026-11-18). */
		padding-block: var(--space-1);
		margin-inline: calc(-1 * var(--band-reach));
		padding-inline: var(--band-reach);
	}
	.head[data-type-band]::before {
		content: '';
		position: absolute;
		inset: var(--space-1) 0;
		z-index: var(--z-under);
		border-radius: var(--radius-full);
		background: var(--type-band);
		box-shadow: var(--type-band-ring, var(--button-ring));
	}
	.head[data-type-band] .toggle {
		color: var(--on-type-band);
	}
	/* A quiet button on a band (Announcements' prevented count) has no box of its own, which
	   stopped short of the band's edge (Trevor, 2026-11-17: "doesn't touch the edge"). */
	/* A bare icon on a band in the band's own text colour, not the page's (which faded into a
	   gold band, Trevor 2026-11-18: Info tokens' Character-specific (i)). */
	.head[data-type-band] .aside :global(.icon-button:not([data-outlined])) {
		color: var(--on-type-band);
	}
	.head[data-type-band] .aside :global(.button[data-variant='quiet']) {
		box-shadow: none;
	}
	/* An icon button on a band (Players' eye) takes the band's text colour, as its title does
	   (Trevor, 2026-11-18: "eyeball in players should match color of text in row"). */
	.head[data-type-band] .aside :global(.icon-button) {
		color: var(--on-type-band);
	}
	/* The theme's other heading styles (core/themes/styles.ts), in place of the line above.
	   Ruled: a line from the words to the end of the row. */
	.collapsible:is([data-style='ruled'], [data-style='band']):not(:first-child) {
		border-top-color: transparent;
	}
	.collapsible[data-style='ruled'] > .head .toggle::after {
		content: '';
		flex: 1;
		min-width: var(--space-4);
		height: 1px;
		margin-inline: var(--space-2);
		background: linear-gradient(90deg, var(--heading), transparent);
	}
	/* Band: a soft fill behind the row, under any fill it has while pinned. */
	.collapsible[data-style='band'] > .head {
		isolation: isolate;
	}
	.collapsible[data-style='band'] > .head .toggle {
		color: var(--collapsible-heading, var(--heading-on-band));
	}
	.collapsible[data-style='band']:not([data-pinned]) > .head {
		position: relative;
	}
	.collapsible[data-style='band'] > .head::before {
		content: '';
		position: absolute;
		inset: calc(0.125 * var(--u)) calc(-1 * var(--space-2));
		z-index: var(--z-under);
		border-radius: var(--radius-sm);
		background: var(--surface-selected);
	}
	.toggle[aria-disabled='true'] {
		cursor: default;
	}
	.toggle:disabled {
		cursor: default;
		opacity: 0.5;
	}
	/* Room under open content before the next section's line. */
	.body {
		padding-bottom: var(--space-3);
	}
	/* Mouse only: a tap leaves :hover stuck on touch screens, underlining the last title. */
	@media (hover: hover) {
		.toggle:not([aria-disabled='true'], :disabled):hover .label {
			text-decoration: underline;
		}
	}
	.caret {
		display: grid;
		place-items: center;
		flex: none;
		transition: transform var(--duration-fast) ease;
	}
	.collapsible:not([data-open]) .caret {
		transform: rotate(-90deg);
	}
	.label {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.lead {
		display: flex;
		flex: none;
		align-items: center;
	}
	.label.custom {
		display: flex;
		flex: 1;
		align-items: center;
		color: var(--on-surface);
		font-size: 1rem;
		font-weight: var(--text-weight);
	}
	.aside {
		display: flex;
		flex: none;
		align-items: center;
	}
	.count {
		flex: none;
		font-size: 0.75em;
	}
</style>
