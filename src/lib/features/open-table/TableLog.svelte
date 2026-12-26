<script lang="ts">
	import type { TableLine } from '#lib/core/open-table/acts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { didWords } from './piece-words.ts';
	import type { TableSaid } from './table-link.svelte.ts';

	/**
	 * What was done at the open table and what its scripts said, the latest first; Undo takes back
	 * the top one that can be.
	 */
	interface Props {
		log: readonly TableLine[];
		said: readonly TableSaid[];
	}
	let { log, said }: Props = $props();
	const lines = $derived([...log, ...said].toSorted((a, b) => b.at - a.at));
</script>

{#if lines.length}
	<ol data-testid="open-table-log">
		{#each lines as line (line.id)}
			<li>
				{#if 'did' in line}
					{#if line.by}<PlayerBadge name={line.by} />{/if}
					{didWords(line)}
				{:else}{line.words}{/if}
			</li>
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
