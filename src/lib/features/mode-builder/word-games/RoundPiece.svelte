<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
	import { canWrite, withMaster, withRounds, withWord } from '#lib/core/word-games/edit.ts';
	import { WORD_LISTS } from '#lib/core/word-games/word-lists.ts';
	import { fieldLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';

	/**
	 * What a round of a secret word game starts from: where its word comes from and what is shown
	 * of it, or the clues players give of it.
	 */
	let { designer, part }: { designer: Designer; part: 'word' | 'clues' } = $props();

	/** As many as a table plays (`read-word.ts`); one word shown would be the secret one. */
	const GRID_MOST = 25;
	const GRIDS = [0, ...Array.from({ length: GRID_MOST - 1 }, (_, i) => i + 2)];
	const ROUNDS_MOST = 5;
	const BY: readonly WordParts['clues']['by'][] = ['say', 'draw'];

	const game = $derived(designer.wordParts);
	const { word, clues } = $derived(game);
</script>

{#snippet row(name: string, control: Snippet<[string]>, wide = false)}
	<BuilderRow
		label={fieldLabel(part, name)}
		{name}
		path="game.{part}.{name}"
		{wide}
		onGuide={() => designer.guideTo(`game.${part}.${name}`)}
	>
		{@render control(fieldLabel(part, name))}
	</BuilderRow>
{/snippet}

{#snippet list(label: string)}
	<Select
		{label}
		hideLabel
		value={word.list}
		options={WORD_LISTS.map(({ id, name }) => ({ value: id, label: name }))}
		placeholder={t('common.none')}
		onChange={(id) => designer.changeWord((g) => withWord(g, 'list', id))}
		onClear={() => designer.changeWord((g) => withWord(g, 'list', undefined))}
		testid="word-list"
	/>
{/snippet}
{#snippet grid(label: string)}
	<NumberSelect
		{label}
		hideLabel
		max={GRID_MOST}
		values={GRIDS}
		value={word.grid ?? 0}
		format={(count) => (count ? String(count) : t('common.none'))}
		onchange={(n) => designer.changeWord((g) => withWord(g, 'grid', n || undefined))}
		testid="word-grid"
	/>
{/snippet}
{#snippet master(label: string)}
	<TextField
		{label}
		hideLabel
		value={word.master?.one ?? ''}
		placeholder={t(canWrite(game) ? 'word-designer.noWriter' : 'word-designer.cannotWrite')}
		disabled={!canWrite(game)}
		oninput={(one) => designer.changeWord((g) => withMaster(g, one.trim() ? one : undefined))}
		testid="word-writer"
	/>
{/snippet}
{#snippet by(label: string)}
	<Select
		{label}
		hideLabel
		value={clues.by}
		options={BY.map((value) => ({ value, label: t(`word-designer.by.${value}`) }))}
		onChange={(value) => designer.changeWord((g) => ({ ...g, clues: { ...g.clues, by: value } }))}
		testid="word-by"
	/>
{/snippet}
{#snippet rounds()}
	<div class="fields">
		<NumberSelect
			label={fieldLabel('rounds', 'most')}
			min={1}
			max={ROUNDS_MOST}
			value={clues.rounds?.most ?? 1}
			onchange={(most) => designer.changeWord((g) => withRounds(g, { most }))}
			testid="word-rounds"
		/>
		<NumberSelect
			label={fieldLabel('rounds', 'first')}
			min={1}
			max={clues.rounds?.most ?? 1}
			value={clues.rounds?.first ?? 1}
			disabled={!clues.rounds}
			onchange={(first) => designer.changeWord((g) => withRounds(g, { first }))}
		/>
	</div>
{/snippet}

{#if part === 'word'}
	{@render row('list', list)}
	{@render row('grid', grid)}
	{@render row('master', master)}
{:else}
	{@render row('by', by, true)}
	{@render row('rounds', rounds, true)}
{/if}

<style>
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
</style>
