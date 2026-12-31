<script lang="ts">
	import { goto } from '$app/navigation';
	import SettingsIndex from '#lib/features/settings/SettingsIndex.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import { Everything } from './everything.svelte.ts';
	import { FEW, type Result } from './results.ts';

	/**
	 * What the words typed in the app's search find, by part of the app. The rows are links, or
	 * buttons where a result opens over the page; the arrow keys, pressed in the search box, move
	 * between them (`move`), and Enter there opens the one they are on (`open`).
	 */
	interface Props {
		id: string;
		query: string;
		/** The row the arrow keys are on, by its element's id. */
		active?: string;
		/** The first result is ready to open with Enter, before any arrow key. */
		first?: boolean;
		/** Says "No matches"; left out where the page has a list of its own that does. */
		none?: boolean;
		/** A result is opening: the search is done. */
		onopen: () => void;
	}
	// eslint-disable-next-line no-useless-assignment -- bound: the search box reads it
	let { id, query, active = $bindable(), first = false, none = false, onopen }: Props = $props();

	const everything = new Everything();
	$effect(() => {
		everything.load();
		return () => everything.stop();
	});
	$effect(() => everything.askForum(query));

	const groups = $derived(everything.find(query));
	/** Groups shown whole, for these words. */
	let whole = $state<{ query: string; ids: readonly string[] }>({ query: '', ids: [] });
	const shown = $derived(
		groups.map((group) => {
			const all = whole.query === query && whole.ids.includes(group.id);
			return { ...group, all, rows: all ? group.results : group.results.slice(0, FEW) };
		})
	);
	const rows = $derived(shown.flatMap((group) => group.rows));
	const rowId = (result: Result) => `${id}-${result.id}`;

	/** The arrow keys' row; typing on goes back to the start. */
	let picked = $state<{ query: string; id: string }>();
	const at = $derived(
		picked?.query === query ? rows.findIndex((row) => row.id === picked?.id) : first ? 0 : -1
	);
	$effect(() => {
		active = rows[at] && rowId(rows[at]);
	});

	export function move(by: 1 | -1): void {
		if (rows.length === 0) return;
		const next = at < 0 ? (by > 0 ? 0 : rows.length - 1) : (at + by + rows.length) % rows.length;
		picked = { query, id: rows[next].id };
		document.getElementById(rowId(rows[next]))?.scrollIntoView({ block: 'nearest' });
	}

	/** Opens the row the arrow keys are on; false when they are on none. */
	export function open(): boolean {
		const row = rows[at];
		if (!row) return false;
		go(row);
		return true;
	}

	function go(row: Result): void {
		onopen();
		row.open?.();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- each result's address is resolved
		if (row.href) void goto(row.href);
	}
</script>

{#snippet inside(row: Result)}
	<Icon name={row.icon} />
	<span class="name">{row.name}</span>
	<span class="where">{row.where}</span>
{/snippet}

<div
	{id}
	class="results"
	role="region"
	aria-label={t('search.results')}
	data-testid="app-search-results"
>
	{#each shown as group (group.id)}
		<section aria-labelledby="{id}-{group.id}">
			<div class="head">
				<h2 id="{id}-{group.id}">{group.label}</h2>
				{#if group.rows.length < group.results.length}
					<button
						type="button"
						class="all"
						onclick={() =>
							(whole = {
								query,
								ids: [...(whole.query === query ? whole.ids : []), group.id]
							})}>{t('search.all', { count: group.results.length })}</button
					>
				{/if}
			</div>
			<ul>
				{#each group.rows as row (row.id)}
					<li>
						{#if row.href}
							<!-- eslint-disable svelte/no-navigation-without-resolve -- each result's address is resolved -->
							<a
								id={rowId(row)}
								class="row"
								href={row.href}
								data-active={rows[at] === row ? '' : undefined}
								onclick={onopen}>{@render inside(row)}</a
							>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{:else}
							<button
								type="button"
								id={rowId(row)}
								class="row"
								data-active={rows[at] === row ? '' : undefined}
								onclick={() => go(row)}>{@render inside(row)}</button
							>
						{/if}
					</li>
				{:else}
					<li class="row"><Placeholder /></li>
				{/each}
			</ul>
		</section>
	{:else}
		{#if none && query.trim()}<NoneState icon="search" text={t('none.matches')} />{/if}
	{/each}
</div>
{#if query.trim() && !everything.settings}
	<SettingsIndex onread={(found) => (everything.settings = found)} />
{/if}

<style>
	.results {
		display: grid;
		font-family: var(--font-control);
	}
	section + section {
		margin-block-start: var(--space-2);
		padding-block-start: var(--space-2);
		border-block-start: 1px solid var(--border); /* px-ok: a hairline between groups */
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 2rem;
		padding-inline: var(--space-3);
	}
	h2 {
		margin: 0;
		color: var(--on-surface-muted);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 700;
	}
	.all {
		position: relative;
		padding: 0;
		border: 0;
		background: none;
		color: var(--heading);
		font: inherit;
		font-size: 0.9rem;
		cursor: pointer;
	}
	/* One short line of words, so its tap area grows past it. */
	.all::after {
		content: '';
		position: absolute;
		inset: 50% calc(-1 * var(--space-3)) auto;
		height: var(--tap-target);
		translate: 0 -50%;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		box-sizing: border-box;
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-1) var(--space-3);
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--on-surface);
		font: inherit;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
		--icon-size: 1.25rem;
	}
	.row[data-active],
	.row:is(a, button):hover {
		background: var(--surface-selected);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.where {
		flex: none;
		max-width: 45%;
		overflow: hidden;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
