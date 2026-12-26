<script lang="ts">
	import type { TableLine } from '#lib/core/open-table/acts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { didWords } from './piece-words.ts';

	/** What was done at the open table, the latest first; Undo takes back the top one. */
	let { log }: { log: readonly TableLine[] } = $props();
</script>

{#if log.length}
	<ol data-testid="open-table-log">
		{#each log.toReversed() as line (line.id)}
			<li><PlayerBadge name={line.by} /> {didWords(line)}</li>
		{/each}
	</ol>
{:else}<NoneState icon="history" text={t('open-table.logEmpty')} fill />{/if}

<style>
	ol {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		overflow-wrap: anywhere;
	}
</style>
