<script lang="ts">
	import type { PictureUse, TablePicture } from '#lib/core/tabletop-simulator/table-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { tableImport } from './table-import.svelte.ts';
	import Picture from './TablePicture.svelte';

	/** What one picture of the table is brought in as. Every field keeps its place. */
	interface Props {
		picture: TablePicture;
		/** The pictures brought in as characters, for whose reminder it is. */
		characters: readonly TablePicture[];
	}
	let { picture, characters }: Props = $props();

	const USES = ['character', 'reminder', 'out'] as const satisfies PictureUse[];
	const change = (to: Partial<TablePicture>) => tableImport.change([picture], to);
	const owners = $derived(
		picture.use === 'reminder'
			? characters.map((c) => ({ value: c.key, label: c.name || t('table-import.noName') }))
			: []
	);
</script>

<div class="sort" data-testid="sort-picture">
	<div class="big"><Picture {picture} /></div>
	<ChoiceGroup
		label={t('table-import.use')}
		layout="joined"
		value={picture.use}
		options={USES.map((value) => ({ value, label: t(`table-import.use.${value}`) }))}
		onChange={(use) => change({ use })}
	/>
	<TextField
		label={t('table-import.name')}
		value={picture.name}
		disabled={picture.use === 'out'}
		oninput={(name) => change({ name })}
	/>
	{#if picture.use === 'reminder'}
		<Select
			label={t('table-import.whose')}
			value={owners.some((o) => o.value === picture.of) ? picture.of : undefined}
			placeholder={t('table-import.whoseNone')}
			options={owners}
			disabled={!owners.length}
			onChange={(of) => change({ of })}
		/>
	{:else}
		<Select
			label={t('table-import.team')}
			value={picture.side}
			options={(['good', 'evil'] as const).map((value) => ({
				value,
				label: t(`table-import.side.${value}`)
			}))}
			disabled={picture.use === 'out'}
			onChange={(side) => change({ side })}
		/>
	{/if}
	<TextField
		label={t('table-import.ability')}
		multiline
		rows={4}
		value={picture.words}
		disabled={picture.use !== 'character'}
		oninput={(words) => change({ words })}
	/>
</div>

<style>
	.sort {
		display: grid;
		gap: var(--space-3);
	}
	.big {
		width: min(58%, 13rem);
		margin-inline: auto;
	}
</style>
