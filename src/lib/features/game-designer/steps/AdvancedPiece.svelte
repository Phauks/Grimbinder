<script lang="ts">
	import { fieldLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import BuilderField from '../BuilderField.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import BuilderTable from '../BuilderTable.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import { fileFields } from '../file-fields.ts';
	import { cardLabel, entryIds, guideOf, isGameCard, textFields } from './steps.ts';

	/**
	 * What only someone writing or sharing files needs (Trevor, 2026-12-24: the file's own writing
	 * was hard to understand): ids, versions and the few settings typed as file text, with the File
	 * guide beside them.
	 */
	let { designer }: PieceProps = $props();

	const fields = $derived(fileFields(designer).advanced);
	const texts = $derived(designer.tableKind ? [] : textFields(designer));
	const ids = $derived(designer.tableKind ? [] : entryIds(designer));
	const rootOf = (card: string) => (isGameCard(card) ? 'game' : 'setup');
	const objectOf = (v: unknown) => (typeof v === 'object' && v !== null ? v : {});
	const valueOf = (card: string, name: string) => {
		const parts = isGameCard(card) ? designer.gameParts : designer.setupParts;
		return (objectOf(parts[guideOf(card).part]) as Record<string, unknown>)[name];
	};
</script>

<BuilderTable path="advanced">
	{#snippet head()}
		<div class="head">
			<span>{t('modes.designer.advanced')}</span>
			<Button variant="field" icon="fileGuide" onclick={() => designer.openGuide()}>
				{t('modes.guide.open')}
			</Button>
		</div>
	{/snippet}
	{#each fields as field (field.name)}
		<BuilderField
			{field}
			parent="file"
			path={field.name}
			value={designer.file[field.name]}
			onChange={(v) => designer.set([field.name], v)}
		/>
	{/each}
	{#each ids as entry (entry.path)}
		<BuilderRow label={t('modes.designer.idOf', { name: entry.name })} path={entry.path} field="id">
			<TextField
				label={t('modes.designer.idOf', { name: entry.name })}
				hideLabel
				spellcheck={false}
				value={entry.id}
				oninput={(id) => designer.set(entry.at, id)}
			/>
		</BuilderRow>
	{/each}
	{#each texts as { card, field } (`${card}.${field.name}`)}
		{@const { part } = guideOf(card)}
		<BuilderField
			{field}
			parent={part}
			label={t('modes.designer.settingOf', {
				part: cardLabel(card),
				setting: fieldLabel(part, field.name)
			})}
			path="{rootOf(card)}.{part}.{field.name}"
			value={valueOf(card, field.name)}
			onChange={(v) => designer.set([rootOf(card), part, field.name], v)}
		/>
	{/each}
</BuilderTable>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
</style>
