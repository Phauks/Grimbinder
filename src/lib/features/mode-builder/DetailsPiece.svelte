<script lang="ts">
	import { topFields } from '#lib/core/modes/builder.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderField from './BuilderField.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import BuilderTable from './BuilderTable.svelte';
	import { BASE_GAMES, NEW_GAME } from './designer.svelte.ts';
	import TableStart from './table/TableStart.svelte';
	import type { PieceProps } from './designer-pieces.ts';

	/**
	 * The file's own details: the game it is for first (Trevor picked one form with a Game
	 * drop-down, 2026-12-17), then its id, name, credits and the rest of its top fields.
	 */
	let { designer }: PieceProps = $props();

	/** Fields only a game of one's own has. */
	const GAME_ONLY = new Set(['version', 'fitsFrom', 'categories']);
	// A rule's group and token make it a Fabled or Loric (M103), and its switches are its own
	// choices on New game; a mode or game has none of them.
	const RULE_ONLY = new Set(['group', 'token', 'switches']);
	const shownTop = (name: string) =>
		name !== 'games' &&
		(!designer.tableKind || !HOSTED_ONLY.has(name)) &&
		(!GAME_ONLY.has(name) || designer.kind === 'game') &&
		(!RULE_ONLY.has(name) || designer.kind === 'special-rule');
	/** Fields only a game a host runs has. */
	const HOSTED_ONLY = new Set(['rules', 'unconfirmed']);
	const file = $derived(designer.file);
	const fields = $derived(topFields().filter((f) => shownTop(f.name)));
	// A mode or rule in a game is for that game alone.
	const gameOptions = $derived.by(() => {
		const holder = designer.holder;
		if (holder) return [{ value: holder.id, label: holder.name || t('common.none') }];
		return [
			...BASE_GAMES.map((g) => ({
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
	<BuilderRow
		label={t('modes.builder.game')}
		name="games"
		path="games"
		field="games"
		labelId="builder-game"
		onGuide={() => designer.guide({ section: 'top', field: 'games' })}
	>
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
			onChange={(v) => designer.set([field.name], v)}
			onGuide={() => designer.guide({ section: 'top', field: field.name })}
		/>
	{/each}
</BuilderTable>
