<script lang="ts">
	import { onMount } from 'svelte';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ScriptName from './ScriptName.svelte';
	import { ScriptSearch } from './script-search.svelte.ts';
	import { libraryConnectors } from './library-connectors.svelte.ts';
	import type { ScriptListing } from './script-providers.ts';

	/**
	 * Scripts from the Workshop or from connectors as a list to choose from, for the script
	 * chooser (Trevor, 2026-11-06, option B: online scripts found without leaving New game). The
	 * same search as the Search page (`ScriptSearch`).
	 */
	interface Props {
		/** The Workshop, every connector in the Library, or one of them by its item. */
		source: 'workshop' | 'connectors' | (string & {});
		term: string;
		/** A script was chosen. */
		onpick: (listing: ScriptListing) => void;
		disabled?: boolean;
		/** How many rows show while nothing is typed; the rest are behind `onall`. */
		first?: number;
		onall?: () => void;
	}

	let { source, term, onpick, disabled = false, first, onall }: Props = $props();

	const search = new ScriptSearch({
		get workshop() {
			return source === 'workshop';
		},
		get connectors() {
			return source === 'connectors'
				? libraryConnectors.list
				: libraryConnectors.list.filter((c) => c.item === source);
		},
		get term() {
			return term;
		}
	});
	$effect(() => {
		search.shownCount = search.shown.length;
	});

	const rows = $derived(first && !term.trim() ? search.shown.slice(0, first) : search.shown);
	/** Names line up beside logos, and take their room back when no script here has one. */
	const logos = $derived(rows.some((l) => l.row.logo));
	/** With more than one site in the list, each row says which. */
	const named = $derived(source === 'connectors' && libraryConnectors.list.length > 1);

	onMount(() => {
		loadOfficialData().then(
			(d) => (search.data = d),
			(e) => reportError(e, { area: 'scripts', notify: false })
		);
	});

	/** A site's next page loads as the end of the list comes into view (no More button). */
	function more(node: HTMLElement) {
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((e) => e.isIntersecting)) search.loadMore();
		});
		observer.observe(node);
		return () => observer.disconnect();
	}
</script>

<ul class="rows" data-testid="online-scripts">
	{#each rows as listing (listing.row.key)}
		<li>
			<button type="button" class="row" {disabled} onclick={() => onpick(listing)}>
				<ScriptName name={listing.row.name} logo={listing.row.logo} logoRoom={logos}>
					{#snippet sub()}{[
							listing.row.author ? t('player.byAuthor', { author: listing.row.author }) : '',
							named ? listing.row.sourceName : ''
						]
							.filter(Boolean)
							.join(' · ')}{/snippet}
				</ScriptName>
				{#if listing.row.unknown}
					<span class="mark"><Icon name="convert" /> {t('scripts.online.needsConverting')}</span>
				{/if}
			</button>
		</li>
	{/each}
</ul>
{#if rows.length < search.shown.length}
	<div class="all">
		<Button variant="quiet" onclick={() => onall?.()}>
			{t('scripts.online.showAll', { count: search.shown.length })}
		</Button>
	</div>
{:else if search.rest > 0}<div class="end" {@attach more}></div>{/if}
<p
	class="status"
	class:visually-hidden={rows.length > 0 && !search.failing}
	role="status"
	data-testid="online-status"
>
	{search.status}
</p>

<style>
	.rows {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-1) var(--space-2);
		border: 0;
		border-radius: var(--card-radius);
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
	}
	.row:hover {
		background: var(--choice-background);
	}
	.row:focus-visible {
		outline: 3px solid var(--focus); /* px-ok: focus ring */
		outline-offset: -3px; /* px-ok: focus ring */
	}
	.mark {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--space-1);
		margin-inline-start: auto;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.all {
		justify-self: start;
	}
	.end {
		block-size: 1px; /* px-ok: a line to watch for */
	}
	.status {
		margin: 0;
		padding-inline: var(--space-2);
		color: var(--on-surface-muted);
	}
</style>
