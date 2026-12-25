<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import FilterOptions from '#lib/ui/table/FilterOptions.svelte';
	import type { ScriptFilters } from './script-search.svelte.ts';

	/**
	 * One column's filters, in the popover from its table header (filters sit in
	 * the header row, not a separate sheet). They apply as they change; typing waits for a pause.
	 */
	interface Props {
		column: string;
		filters: ScriptFilters;
		/** Characters are chosen in a full-screen list, which the picker opens. */
		onchoose: (list: 'include' | 'exclude') => void;
		close: () => void;
	}

	let { column, filters = $bindable(), onchoose, close }: Props = $props();

	const KINDS = [
		['', 'scripts.botc.type.any'],
		['Full', 'scripts.kind.Full'],
		['Teensyville', 'scripts.kind.Teensyville']
	] as const;

	function clearCharacters() {
		filters.include = [];
		filters.exclude = [];
		filters.oneDemon = false;
		filters.officialOnly = false;
	}
</script>

<div class="filter" data-testid="script-filter-{column}">
	{#if column === 'author'}
		<TextField
			label={t('scripts.botc.author')}
			bind:value={filters.author}
			enterkeyhint="search"
			oncommit={close}
		/>
	{:else if column === 'kind'}
		<FilterOptions
			legend={t('scripts.botc.scriptType')}
			hideLegend
			name="script-kind"
			options={KINDS.map(([value, key]) => ({ value, label: t(key) }))}
			value={filters.type}
			onpick={(value) => {
				filters.type = value as typeof filters.type;
				close();
			}}
		/>
	{:else}
		{#each [['include', 'scripts.botc.includes'], ['exclude', 'scripts.botc.leavesOut']] as const as [list, key] (list)}
			<section class="chosen" aria-label={t('scripts.botc.listCharacters', { list: t(key) })}>
				<div class="chosen-head">
					<h3>{t(key)}</h3>
					<Button onclick={() => onchoose(list)}>{t('scripts.botc.choose')}</Button>
				</div>
				<p class="badges" data-testid="filter-{list}">
					{#each filters[list] as id (id)}
						<CharacterPiece template="badge" characterId={id as CharacterId} />
					{:else}
						<NoneState inline />
					{/each}
				</p>
			</section>
		{/each}
		<Toggle
			label={t('scripts.botc.oneDemon')}
			checked={filters.oneDemon}
			onChange={(v) => (filters.oneDemon = v)}
		/>
		<Toggle
			label={t('scripts.botc.officialOnly')}
			checked={filters.officialOnly}
			onChange={(v) => (filters.officialOnly = v)}
		/>
		<!-- Clearing a filter deletes nothing, so it is the clear-X, not the trash can. -->
		<IconButton icon="close" label={t('scripts.botc.clear')} onclick={clearCharacters} />
	{/if}
</div>

<style>
	.filter {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: 1rem;
	}
	.chosen-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.badges {
		margin: 0;
		min-height: var(--tap-target);
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		align-items: center;
	}
</style>
