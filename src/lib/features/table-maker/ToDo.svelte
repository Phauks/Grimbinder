<script lang="ts">
	import { draftProblems, type DraftProblem } from '#lib/core/open-table/table-draft.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { makerTable, tableDraft } from './draft.svelte.ts';
	import { nameOf } from './piece-names.ts';

	/** What is still to do on the table being made; one leads to where it is done. */
	let { onGo }: { onGo: (section: string) => void } = $props();

	const problems = $derived(draftProblems(tableDraft.name, makerTable.now.pieces));
	function words({ what, key, count = 0 }: DraftProblem): string {
		const piece = key && makerTable.now.pieces.find((one) => one.key === key);
		return what === 'blank' && piece
			? t('table-maker.problem.blank', { count, name: nameOf(piece) })
			: t(what === 'no-name' ? 'table-maker.problem.no-name' : 'table-maker.problem.no-pieces');
	}
</script>

<ul data-testid="table-maker-problems">
	{#each problems as problem (`${problem.what} ${problem.key}`)}
		<li>
			<button type="button" onclick={() => onGo(problem.key ?? 'details')}>
				<Icon name="warning" /><span>{words(problem)}</span>
			</button>
		</li>
	{:else}
		<NoneState as="li" icon="warning" text={t('none.problems')} />
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: var(--space-3);
		list-style: none;
	}
	li + li {
		border-top: var(--card-border);
	}
	button {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	button :global(svg) {
		flex: none;
		color: var(--accent);
	}
</style>
