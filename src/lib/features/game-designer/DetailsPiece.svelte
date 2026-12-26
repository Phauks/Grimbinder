<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BackgroundRow from './BackgroundRow.svelte';
	import BuilderField from './BuilderField.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import BuilderTable from './BuilderTable.svelte';
	import { baseGames, NEW_GAME } from './designer.svelte.ts';
	import { fileFields } from './file-fields.ts';
	import TableStart from './table/TableStart.svelte';
	import type { PieceProps } from './designer-pieces.ts';

	/**
	 * The file's own details: the game it is for first (Trevor picked one form with a Game
	 * drop-down, 2026-12-17), then its name, what it is and who made it. Its id writes itself from
	 * the name (`Designer.setName`).
	 */
	let { designer }: PieceProps = $props();

	const file = $derived(designer.file);
	const fields = $derived(fileFields(designer).details);
	// A mode or rule in a game is for that game alone.
	const gameOptions = $derived.by(() => {
		const holder = designer.holder;
		if (holder) return [{ value: holder.id, label: holder.name || t('common.none') }];
		return [
			...baseGames().map((g) => ({
				value: g.id,
				label: g.name,
				description: t('modes.builder.gameVersion', { version: g.version })
			})),
			{
				value: NEW_GAME,
				label: t('modes.builder.newGame'),
				description: t('modes.builder.newGameAbout')
			}
		];
	});
</script>

<BuilderTable path="details">
	{#snippet head()}{t('modes.builder.details')}{/snippet}
	<BuilderRow label={t('modes.builder.game')} path="games" field="games" labelId="builder-game">
		<Select
			label={t('modes.builder.game')}
			labelledBy="builder-game"
			value={designer.gameChoice}
			options={gameOptions}
			placeholder={t('common.none')}
			onChange={(id) => designer.chooseGame(id)}
		/>
	</BuilderRow>
	{#if designer.kind === 'game'}<TableStart {designer} />{/if}
	{#each fields as field (field.name)}
		<BuilderField
			{field}
			parent="file"
			path={field.name}
			value={file[field.name]}
			onChange={(v) =>
				field.name === 'name'
					? designer.setName(typeof v === 'string' ? v : '')
					: designer.set([field.name], v)}
		/>
	{/each}
	{#if designer.kind === 'game' && !designer.tableKind}<BackgroundRow {designer} />{/if}
</BuilderTable>
