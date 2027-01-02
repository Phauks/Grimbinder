<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import { page } from '$app/state';
	import AppSearch from '#lib/features/search/AppSearch.svelte';
	import { navDrawer } from '#lib/features/shell/nav-drawer.svelte.ts';
	import { navGroups } from '#lib/features/shell/nav-groups.ts';
	import { placeOf } from '#lib/features/shell/nav.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fitBar } from '#lib/ui/fit-bar.ts';
	import { fitTitle } from '#lib/ui/fit-words.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { nameButtons } from '#lib/ui/primitives/named-buttons.ts';
	import type { Crumb } from './crumbs.ts';

	/**
	 * A page's header (Trevor, 2026-12-28, picked "E"): one bar that belongs to the sidebar, in its
	 * ground and its font. The path is the title, "Workshop › Categories › Werewolf", then a fact or
	 * two about what is shown, then everything that acts on the page: its drop-downs and its buttons
	 * with their names. One row while there is room; how it gives way is fit-bar.ts's.
	 */
	interface Props {
		title: string;
		/** Drawn in place of the title's words (the app's logo on Home). */
		heading?: Snippet;
		lead?: Snippet;
		crumbs?: readonly Crumb[];
		facts?: Snippet;
		toolbar?: Snippet;
		actions?: Snippet;
		more?: ComponentProps<typeof Menu>['items'];
		/** The app's search at the end; false where the page has it open already, or isn't the app's. */
		search: boolean;
		/** Keeps room at the start for the hamburger, and the logo beside it. */
		menuRoom: boolean;
	}
	let { title, heading, lead, crumbs, facts, toolbar, actions, more, search, menuRoom }: Props =
		$props();
	/** The search is open over the page's own controls. */
	let searching = $state(false);

	nameButtons();

	/** While what the page opens is loading, its title may be the page above it, said once. */
	const path = $derived((crumbs ?? []).filter((crumb) => crumb.label !== title));

	/** As many of the page's other actions as may stand as buttons of their own. */
	const SPELLED = 3;

	/** The sidebar's section, on the app's own pages: a game's screens are in none. */
	const section = $derived.by(() => {
		if (heading || !navDrawer.sidebarMounted) return undefined;
		const place = placeOf(navGroups(), page.url.pathname);
		return place && { icon: place.icon, label: (t as (key: MessageKey) => string)(place.label) };
	});
</script>

{#snippet step(crumb: Crumb)}
	{#if crumb.href}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves href -->
		<a href={crumb.href} data-way-back={crumb.wayBack ? '' : undefined}
			><span class="label">{crumb.label}</span></a
		>
	{:else}<span class="label">{crumb.label}</span>{/if}
	<span class="sep" aria-hidden="true"><Icon name="forward" /></span>
{/snippet}

<header
	class="bar"
	class:room={menuRoom}
	class:logo={!heading}
	data-testid="page-bar"
	{@attach fitBar()}
>
	{#if section && section.label !== title}<span class="step section"
			><Icon name={section.icon} />{section.label}<span class="sep" aria-hidden="true"
				><Icon name="forward" /></span
			></span
		>{/if}
	{#if path.length}
		<nav class="step above" aria-label={t('common.crumbs')}>
			{#each path as crumb (crumb.label)}{@render step(crumb)}{/each}
		</nav>
	{/if}
	<h1>
		{#if lead}{@render lead()}{/if}{#if heading}{@render heading()}{:else}<span
				class="title-text sign-title"
				{@attach fitTitle(title)}>{title}</span
			>{/if}
	</h1>
	{#if facts}<p class="facts" data-testid="page-facts">{@render facts()}</p>{/if}
	{#if toolbar}<div class="toolbar" inert={searching} data-testid="page-toolbar">
			{@render toolbar()}
		</div>{/if}
	{#if actions || more?.length}
		<div class="actions" inert={searching} data-testid="page-actions">
			{#if actions}{@render actions()}{/if}
			{#if more?.length}
				{#if more.length <= SPELLED}<div class="spelled">
						{#each more as item (item.value)}<Button
								variant="quiet"
								icon={item.icon}
								disabled={item.disabled}
								onclick={item.onSelect}>{item.label}</Button
							>{/each}
					</div>{/if}
				<div class="menu" class:always={more.length > SPELLED}>
					<Menu label={t('common.morePageActions')} short={t('common.more')} items={more} />
				</div>
			{/if}
		</div>
	{/if}
	{#if search}<div class="search"><AppSearch bind:open={searching} /></div>{/if}
</header>

<style>
	.bar {
		/* Where the title starts: the page's gutter, or past the hamburger and the logo beside it,
		   as wide as it is at its usual height (PageMenuButton). */
		--bar-start: var(--page-gutter);
		--bar-end: var(--page-gutter);
		position: relative;
		display: flex;
		flex: none;
		align-items: center;
		column-gap: var(--space-3);
		box-sizing: content-box;
		min-height: var(--tap-target);
		/* Over the page's top padding and its gutters. */
		margin: calc(-1 * var(--menu-inset)) calc(-1 * var(--bar-reach, var(--page-gutter))) 0; /* overlap-ok: the bar takes the page's padding */
		padding: var(--menu-inset) var(--bar-end) var(--menu-inset) var(--bar-start);
		border-bottom: 1px solid var(--border); /* px-ok: a hairline, as the sidebar's edge */
		/* The sidebar's own ground. */
		background: var(--dialog-background, var(--surface));
		font-family: var(--font-control);
	}
	.bar.room {
		--bar-start: calc(var(--menu-inset) + var(--tap-target) + var(--menu-gap));
	}
	@media (min-width: 40.01rem) {
		.bar.room.logo {
			--bar-start: calc(
				var(--menu-inset) + var(--tap-target) + var(--menu-gap) + 7.9 * var(--u) + var(--space-3)
			);
		}
	}
	.step {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--space-2);
		color: var(--on-surface-muted);
		white-space: nowrap;
	}
	.section {
		--icon-size: 1.3rem;
	}
	/* A phone's row is the title's; its menu says the section. */
	@media (max-width: 40rem) {
		.section {
			display: none;
		}
	}
	.sep {
		display: inline-flex;
		--icon-size: 0.85rem;
		opacity: 0.7;
	}
	.step + .step,
	.step + h1 {
		margin-inline-start: calc(
			-1 * var(--space-1)
		); /* overlap-ok: one path, closer than its controls */
	}
	.above a {
		position: relative;
		display: block;
		min-width: 0;
		min-height: 0;
		color: inherit;
		text-decoration: none;
	}
	.above a:hover {
		color: var(--on-surface);
		text-decoration: underline;
	}
	/* One short line of words, so each link's tap area grows past it. */
	.above a::after {
		content: '';
		position: absolute;
		inset: 50% 0 auto;
		height: var(--tap-target);
		translate: 0 -50%;
	}
	.label {
		display: block;
		overflow: hidden;
		max-width: 16rem;
		text-overflow: ellipsis;
	}
	h1 {
		display: flex;
		flex: 0 1 auto;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		margin: 0;
		font-family: inherit;
		font-size: clamp(1.15rem, 0.95rem + 1vw, 1.5rem);
		line-height: calc(1.2 * var(--line-spacing));
	}
	/* Beside its controls the title fits whole (fit-bar.ts measured it), so they give way, not it. */
	.bar:not(:global([data-stacked])) h1 {
		flex: none;
	}
	/* Stays on one line by shrinking a little (fitTitle), then wraps between words. */
	.title-text {
		min-width: 0;
		font-size: calc(1em * var(--fit, 1));
		overflow-wrap: break-word;
	}
	/* Closer on a phone, where the title shares a short row with its buttons. */
	@media (max-width: 40rem) {
		.title-text.sign-title {
			letter-spacing: 0.02em;
		}
	}
	.facts {
		flex: 0 1 auto;
		min-width: 0;
		margin: 0;
		overflow: hidden;
		color: var(--on-surface-muted);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.toolbar,
	.actions,
	.spelled {
		display: flex;
		align-items: center;
	}
	.toolbar {
		--tool-width: calc(12.5 * var(--u));
		flex: 0 1 auto;
		gap: var(--space-2);
		min-width: 0;
		margin-inline-start: auto;
	}
	.toolbar > :global([data-scope='select'][data-part='root']) {
		flex: 0 1 auto;
		width: var(--tool-width);
		min-width: calc(8.5 * var(--u));
	}
	/* Two joined buttons keep their words on one line. */
	.toolbar > :global([data-scope='radio-group'][data-part='root']) {
		flex: none;
		width: calc(18 * var(--u));
		max-width: 100%;
		white-space: nowrap;
	}
	/* A field's edge never makes the bar taller. */
	.bar:not(:global([data-stacked])) .toolbar {
		height: var(--tap-target);
	}
	/* A search box takes what is left of the row. */
	.toolbar:has(> :global(:is(.search-field, .search-box))) {
		flex: 1 1 auto;
		justify-content: flex-end;
	}
	.toolbar > :global(:is(.search-field, .search-box)) {
		flex: 0 1 calc(26 * var(--u));
		min-width: calc(13 * var(--u));
	}
	.actions {
		flex: none;
		margin-inline-start: auto;
	}
	.search {
		flex: none;
		margin-inline-start: auto;
	}
	.toolbar + .actions,
	:is(.toolbar, .actions) + .search {
		margin-inline-start: 0;
	}
	/* Icons alone touch, their own tap targets the space between them. */
	.bar:global([data-names]) :is(.actions, .spelled) {
		gap: var(--space-2);
	}
	.bar:not(:global([data-names])) .actions + .search {
		margin-inline-start: calc(-1 * var(--space-3)); /* overlap-ok: takes back the bar's gap */
	}
	/* The last icon's own tap target is part of the space at the end. */
	.bar:has(.search),
	.bar:not(:global([data-names])):has(.actions) {
		--bar-end: calc(var(--page-gutter) - 0.5 * var(--space-4));
	}
	.bar:not(:global([data-spelled])) .spelled,
	.bar:global([data-spelled]) .menu:not(.always) {
		display: none;
	}

	/* The title and its buttons, then the way back and the facts, then the page's controls. */
	.bar:global([data-stacked]) {
		flex-wrap: wrap;
	}
	.bar:global([data-stacked]):has(.above, .facts, .toolbar)::after {
		content: '';
		order: 2;
		flex: 0 0 100%;
	}
	.bar:global([data-short]) .section {
		display: none;
	}
	.bar:global([data-stacked]) h1 {
		flex: 1 1 0;
		min-height: var(--tap-target);
	}
	.bar:global([data-stacked]) :is(h1, .above) {
		margin-inline-start: 0;
	}
	.bar:global([data-stacked]) :is(.actions, .search) {
		order: 1;
	}
	.bar:global([data-stacked]) .above {
		order: 3;
		flex: 0 1 auto;
		min-width: 0;
	}
	/* The title is above it, not after it. */
	.bar:global([data-stacked]) .above > .sep:last-child {
		display: none;
	}
	.bar:global([data-stacked]) .facts {
		order: 4;
		flex: 1 1 0;
	}
	.bar:global([data-stacked]) .toolbar {
		--tool-width: calc(9 * var(--u));
		order: 5;
		/* A whole row, from the page's own edge under the hamburger to its other one. */
		flex: 0 0 calc(100% + var(--bar-start) + var(--bar-end) - 2 * var(--page-gutter));
		flex-wrap: wrap;
		justify-content: flex-start;
		margin-block-start: var(--space-1);
		margin-inline: calc(var(--page-gutter) - var(--bar-start))
			calc(var(--page-gutter) - var(--bar-end));
	}
	.bar:global([data-stacked]) .toolbar > :global([data-scope='select'][data-part='root']) {
		flex: 1 1 var(--tool-width);
	}
	/* Two drop-downs and the Filters button share a phone's row. */
	@media (max-width: 40rem) {
		.bar:global([data-stacked]) .toolbar:has(> :global(.more-filters)) {
			--tool-width: calc(6.5 * var(--u));
		}
		.bar:global([data-stacked]) .toolbar > :global([data-scope='select'][data-part='root']) {
			min-width: 0;
		}
	}
	.bar:global([data-stacked]) .toolbar > :global(:is(.search-field, .search-box)) {
		flex: 1 1 calc(13 * var(--u));
	}

	@media (max-width: 40rem) {
		.bar:global([data-stacked]) .toolbar > :global(:is(.search-field, .search-box)) {
			flex-basis: calc(9 * var(--u));
			min-width: calc(9 * var(--u));
		}
		/* Two drop-downs share the row under the search box. */
		.bar:global([data-stacked])
			.toolbar:has(> :global([data-scope='select'] ~ [data-scope='select']))
			> :global(:is(.search-field, .search-box)) {
			flex-basis: 100%;
		}
		/* Beside the search box, before the drop-downs' row. */
		.bar:global([data-stacked])
			.toolbar:has(> :global(:is(.search-field, .search-box)))
			> :global(:is([data-scope='select'][data-part='root'], [data-scope='radio-group'])) {
			order: 1;
		}
	}

	/* Tabs (setup's steps) take a row of their own. */
	.bar:global([data-measuring]) .toolbar:has(:global([role='tablist'])) {
		min-width: 100%;
	}
	/* While fit-bar.ts measures: everything on one line, each part as narrow as it may be. */
	.bar:global([data-measuring]) {
		flex-wrap: nowrap;
	}
	.bar:global([data-measuring]) :is(h1, .facts, .above) {
		flex: none;
	}
	.bar:global([data-measuring]) .title-text {
		font-size: 1em;
		white-space: nowrap;
	}
	.bar:global([data-measuring]) .facts {
		max-width: 20rem;
	}
	.bar:global([data-measuring]) .toolbar {
		--tool-width: calc(8.5 * var(--u));
		flex: none;
	}
	.bar:global([data-measuring]) .toolbar > :global(:is(.search-field, .search-box)) {
		flex-basis: calc(13 * var(--u));
	}
	.bar:global([data-measuring][data-stacked]) :is(.above, .facts, .toolbar) {
		display: none;
	}
</style>
