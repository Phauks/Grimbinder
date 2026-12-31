<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import { FITS } from './how-it-fits.ts';
	import { searchHref } from './search-kind.ts';
	import { workshopList } from './workshop-list.svelte.ts';
	import { kindIcon } from './workshop-text.ts';

	/**
	 * How the Workshop is put together, as a picture (plan M223; Trevor, 2026-12-31, picked "A: How
	 * It Fits Together"): an item's way into a game along the top, then every kind of item inside
	 * what it belongs to. Each opens Search on that kind.
	 */
	onMount(() => void workshopList.load());
	const many = (kind: WorkshopKind) => workshopList.items.filter((i) => i.kind === kind).length;
	const path = $derived([
		{ icon: 'publish', name: t('shell.navSectionWorkshop'), line: t('workshop.fits.find') },
		{ icon: 'library', name: t('shell.navLibrary'), line: t('workshop.fits.add') },
		{ icon: 'resume', name: t('workshop.fits.yours'), line: t('workshop.fits.play') }
	] as const);
</script>

{#snippet kinds(list: readonly WorkshopKind[], lead = false)}
	{#each list as kind (kind)}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- searchHref resolves it -->
		<a class="kind" class:lead href={searchHref(kind)} data-kind={kind}>
			<span class="icon"><Icon name={kindIcon(kind)} /></span>
			<span class="name">{t(`workshop.kinds.${kind}`)}</span>
			<span class="line">{t(`workshop.fits.kind.${kind}`)}</span>
			<!-- Blank until it is known, and for a kind with none yet. -->
			<span class="count"
				>{#if many(kind)}<CountBadge count={many(kind)} plain />{/if}</span
			>
		</a>
	{/each}
{/snippet}

<Page crumbs={[{ label: t('workshop.discover.title'), href: resolve('/workshop/discover') }]}>
	<ol class="path">
		{#each path as { icon, name, line } (icon)}
			<li>
				<span class="disc"><Icon name={icon} /></span>
				<span class="step"><strong>{name}</strong><span>{line}</span></span>
			</li>
		{/each}
	</ol>

	<div class="map">
		<div class="game">
			{@render kinds(FITS.game, true)}
			<div class="inside">
				<div class="script">
					{@render kinds(FITS.script, true)}
					<div class="held">{@render kinds(FITS.inScript)}</div>
					<div class="from">
						<h2>{t('workshop.fits.scripts')}</h2>
						{@render kinds(FITS.moreScripts)}
					</div>
				</div>
				<div class="stack">
					<div class="group">
						<h2>{t('workshop.fits.rules')}</h2>
						{@render kinds(FITS.rules)}
					</div>
					<div class="group">
						<h2>{t('workshop.fits.extras')}</h2>
						{@render kinds(FITS.extras)}
					</div>
				</div>
			</div>
		</div>
		<div class="any">
			<h2>{t('workshop.fits.any')}</h2>
			{@render kinds(FITS.any)}
		</div>
		<div class="bundle">{@render kinds(FITS.bundle, true)}</div>
	</div>
</Page>

<style>
	.path {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-5);
		margin: 0 0 var(--space-4);
		padding: 0;
		list-style: none;
	}
	.path li {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	/* The arrow on to the next step. */
	.path li:not(:last-child)::after {
		content: '';
		flex: 1;
		height: 0.125rem;
		margin-inline-end: 0.35rem;
		background: var(--accent);
	}
	.path li:not(:last-child)::before {
		content: '';
		position: absolute;
		right: 0.35rem;
		width: 0.55rem;
		height: 0.55rem;
		border: solid var(--accent);
		border-width: 0.125rem 0.125rem 0 0;
		transform: rotate(45deg);
	}
	.disc {
		display: grid;
		place-items: center;
		flex: none;
		width: 3rem;
		height: 3rem;
		border-radius: 50%;
		background: var(--accent);
		color: var(--on-accent);
		font-size: 1.5rem;
	}
	.step {
		display: grid;
		color: var(--on-surface-muted);
	}
	.step strong {
		color: var(--heading);
		font-size: 1.1rem;
	}
	.map {
		display: grid;
		grid-template-columns: minmax(0, 2.6fr) minmax(0, 1fr);
		gap: var(--space-3);
	}
	.game,
	.any,
	.bundle {
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.game {
		border: 0.125rem solid var(--accent);
	}
	.any {
		display: grid;
		align-content: space-between;
	}
	.bundle {
		grid-column: 1 / -1;
		padding-block: var(--space-2);
		border-style: dashed;
	}
	.inside {
		display: grid;
		grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		gap: var(--space-3);
		margin-top: var(--space-2);
	}
	/* What a script holds, on a line down from its icon. */
	.held {
		margin-top: var(--space-1);
		margin-inline-start: 1.35rem;
		padding-inline-start: var(--space-3);
		border-inline-start: 0.125rem solid var(--border);
	}
	.script,
	.group {
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
	}
	.stack {
		display: grid;
		gap: var(--space-3);
	}
	.from {
		margin-top: var(--space-2);
		padding-top: var(--space-2);
		border-top: 1px solid var(--border);
	}
	h2 {
		margin: 0;
		color: var(--heading);
		font-size: 1rem;
		font-weight: 700;
	}
	.group h2 {
		margin-bottom: var(--space-1);
	}
	.any h2 {
		font-size: 1.25rem;
	}
	.kind {
		display: grid;
		grid-template-columns: 2.7rem minmax(0, 1fr) auto;
		align-items: center;
		align-content: center;
		min-height: 3.1rem;
		color: inherit;
		text-decoration: none;
	}
	.icon {
		grid-row: span 2;
		color: var(--heading);
		font-size: 1.45rem;
	}
	.name {
		grid-column: 2;
		align-self: end;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.line {
		grid-column: 2;
		align-self: start;
		color: var(--on-surface-muted);
		font-size: 0.9em;
		line-height: calc(1.35 * var(--line-spacing));
	}
	.count {
		grid-area: 1 / 3 / span 2;
		min-width: 2rem;
		text-align: end;
	}
	.lead .name {
		color: var(--heading);
		font-size: 1.25rem;
		font-weight: 700;
	}
	.lead .icon {
		font-size: 1.9rem;
	}
	.bundle .kind {
		grid-template-columns: 2.7rem auto minmax(0, 1fr) auto;
		column-gap: var(--space-2);
	}
	.bundle .icon,
	.bundle .count {
		grid-row: 1;
	}
	.bundle .name,
	.bundle .line {
		grid-column: auto;
		align-self: center;
	}
	.bundle .count {
		grid-column: 4;
	}
	@media (max-width: 60rem) {
		.map,
		.inside {
			grid-template-columns: minmax(0, 1fr);
		}
		.path {
			gap: var(--space-2);
		}
		.path li {
			display: grid;
			justify-items: center;
			align-content: start;
			text-align: center;
			font-size: 0.9rem;
		}
		.path li:not(:last-child)::after {
			position: absolute;
			top: 1.45rem;
			left: calc(50% + 1.9rem);
			width: calc(100% - 3.6rem);
			margin: 0;
		}
		.path li:not(:last-child)::before {
			top: 1.24rem;
			right: calc(-50% + 1.75rem);
		}
		.game,
		.any,
		.bundle,
		.script,
		.group {
			padding: var(--space-2) var(--space-3);
		}
		.bundle .kind {
			grid-template-columns: 2.7rem minmax(0, 1fr) auto;
		}
		.bundle .line {
			grid-column: 2;
		}
		.bundle .icon,
		.bundle .count {
			grid-row: span 2;
		}
		.bundle .count {
			grid-column: 3;
			grid-row: 1 / span 2;
		}
	}
</style>
