<script lang="ts">
	import {
		TABLE_SIZES,
		tableSizeIdOf,
		type TableSizeId
	} from '#lib/core/open-table/piece-sizes.ts';
	import { withSize, type DraftTable } from '#lib/core/open-table/table-draft.ts';
	import {
		MAX_TABLE_ABOUT,
		MAX_TABLE_AUTHOR,
		MAX_TABLE_PLAYERS
	} from '#lib/core/open-table/table-file.ts';
	import BuilderRow from '#lib/features/game-designer/BuilderRow.svelte';
	import BuilderTable from '#lib/features/game-designer/BuilderTable.svelte';
	import PlayedChoice, { ON_TABLE } from '#lib/features/game-designer/table/PlayedChoice.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { makerTable, tableDraft } from './draft.svelte.ts';
	import { making } from './making.svelte.ts';

	/** What a table being made is called, who made it, how many play it, and how big it is. */
	const table = $derived(makerTable.now);
	const players = $derived(table.players ?? { min: 2, max: 4 });
	const sizeId = $derived(tableSizeIdOf(table.size));
	const change = (next: Partial<DraftTable>, field?: string) =>
		makerTable.change({ ...table, ...next }, field);
</script>

<BuilderTable path="details" testid="table-maker-details">
	{#snippet head()}{t('modes.builder.details')}{/snippet}
	<BuilderRow label={t('table-maker.name')} path="name" wide>
		<TextField
			label={t('table-maker.name')}
			hideLabel
			bind:value={tableDraft.name}
			maxlength={tableDraft.maxName}
			testid="table-maker-name"
		/>
	</BuilderRow>
	<BuilderRow label={t('table-maker.about')} path="about" wide>
		<TextField
			label={t('table-maker.about')}
			hideLabel
			multiline
			rows={3}
			value={table.about ?? ''}
			maxlength={MAX_TABLE_ABOUT}
			oninput={(about) => change({ about: about || undefined }, 'about')}
		/>
	</BuilderRow>
	<BuilderRow label={t('table-maker.author')} path="author" wide>
		<TextField
			label={t('table-maker.author')}
			hideLabel
			value={table.author ?? ''}
			maxlength={MAX_TABLE_AUTHOR}
			oninput={(author) => change({ author: author || undefined }, 'author')}
		/>
	</BuilderRow>
	<BuilderRow label={t('table-maker.players')} path="players" wide>
		<div class="players">
			<NumberSelect
				label={t('table-maker.fewest')}
				value={players.min}
				min={1}
				max={MAX_TABLE_PLAYERS}
				onchange={(min) => change({ players: { min, max: Math.max(min, players.max) } })}
			/>
			<NumberSelect
				label={t('table-maker.most')}
				value={players.max}
				min={1}
				max={MAX_TABLE_PLAYERS}
				onchange={(max) => change({ players: { min: Math.min(max, players.min), max } })}
			/>
		</div>
	</BuilderRow>
	<BuilderRow label={t('table-maker.tableSize')} labelId="table-maker-size" path="size" wide>
		<Select
			label={t('table-maker.tableSize')}
			labelledBy="table-maker-size"
			value={sizeId ?? 'own'}
			options={[
				...(Object.keys(TABLE_SIZES) as TableSizeId[]).map((id) => ({
					value: id,
					label: t(`table-maker.size.${id}`)
				})),
				...(sizeId ? [] : [{ value: 'own' as const, label: t('table-maker.size.own') }])
			]}
			onChange={(id) => id !== 'own' && makerTable.change(withSize(table, TABLE_SIZES[id]))}
		/>
	</BuilderRow>
	<PlayedChoice value={ON_TABLE} onChange={(way) => way !== ON_TABLE && making.playAs(way)} />
</BuilderTable>

<style>
	.players {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}
</style>
