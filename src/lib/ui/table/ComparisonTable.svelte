<script lang="ts" module>
	/** Not there yet: a star, and what it means under the table (Trevor, 2026-12-26). */
	export const SOON = Symbol('soon');
	/** A tick, "No", words of its own, a tick with what it depends on, or `SOON`. */
	type Has = string | boolean | typeof SOON | { when: string };
	/** What it is, then what each side has of it. */
	export type ComparisonRow = readonly [label: string, first: Has, second: Has];
	export interface ComparisonGroup {
		title: string;
		rows: readonly ComparisonRow[];
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * Two things side by side, what differs first and then what both have: Free and Pro on the
	 * Plans page, the web app and the desktop app on Downloads (Trevor, 2026-12-26: "properly
	 * delineate the difference in features").
	 */
	interface Props {
		/** What is compared, for screen readers. */
		caption: string;
		first: Snippet;
		second: Snippet;
		groups: readonly ComparisonGroup[];
		/** The second side's words stand out: it is the one with more. */
		strong?: boolean;
	}
	let { caption, first, second, groups, strong = false }: Props = $props();
	const soon = $derived(groups.some(({ rows }) => rows.some((row) => row.includes(SOON))));
</script>

{#snippet has(what: Has)}
	{#if what === SOON}
		<span class="star" aria-hidden="true">★</span>
		<span class="visually-hidden">{t('plans.soon')}</span>
	{:else if typeof what === 'string'}
		{what}
	{:else if what}
		<span class="tick"><Icon name="check" /></span>
		<span class="visually-hidden">{t('plans.included')}</span>
		{#if what !== true}<span class="when">{what.when}</span>{/if}
	{:else}{t('plans.no')}{/if}
{/snippet}

<table class:strong>
	<caption class="visually-hidden">{caption}</caption>
	<thead>
		<tr>
			<th scope="col"><span class="visually-hidden">{t('plans.feature')}</span></th>
			<th scope="col">{@render first()}</th>
			<th scope="col">{@render second()}</th>
		</tr>
	</thead>
	{#each groups as { title, rows } (title)}
		<tbody>
			<tr class="group"><th scope="rowgroup" colspan="3">{title}</th></tr>
			{#each rows as [label, one, two] (label)}
				<tr>
					<th scope="row">{label}</th>
					<td>{@render has(one)}</td>
					<td>{@render has(two)}</td>
				</tr>
			{/each}
		</tbody>
	{/each}
</table>
{#if soon}<p><span class="star" aria-hidden="true">★</span> {t('plans.soon')}</p>{/if}

<style>
	table {
		width: 100%;
		table-layout: fixed;
		border-collapse: separate;
		border-spacing: 0;
	}
	th,
	td {
		padding: calc(0.7 * var(--u)) var(--space-2);
		line-height: calc(1.3 * var(--line-spacing));
		text-align: center;
		overflow-wrap: break-word;
	}
	thead th {
		/* The shared table's thin lines (DataTable), none under a group's name. */
		border-bottom: 1px solid var(--head-line);
		vertical-align: top;
	}
	thead th:first-child {
		width: 38%;
	}
	tbody tr:not(.group, .group + tr) > * {
		border-top: 1px solid var(--row-line);
	}
	tbody th {
		padding-inline-start: 0;
		font-weight: var(--text-weight);
		text-align: start;
	}
	.group th {
		padding-block: var(--space-4) var(--space-1);
		font-weight: 700;
		color: var(--heading);
	}
	td {
		color: var(--on-surface-muted);
	}
	p {
		margin: var(--space-2) 0 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.star,
	.tick {
		color: var(--heading);
	}
	.when {
		display: block;
		color: var(--on-surface);
		font-size: 0.9rem;
	}
	.strong td:last-child {
		color: var(--on-surface);
		font-weight: 700;
	}
</style>
