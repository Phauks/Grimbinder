<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { packedTableText } from '#lib/core/open-table/kept-pictures.ts';
	import type { SavedTable } from '#lib/core/open-table/table-file.ts';
	import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
	import { opening } from '#lib/features/open-table/opening.svelte.ts';
	import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FilePane from './FilePane.svelte';
	import { entry } from './item-actions.ts';
	import { tableKey } from './library-items.ts';

	/** A table in the Library's pane: how much is on it, and Open on table, Download and Delete. */
	interface Props {
		open?: boolean;
		table: SavedTable;
		inline: boolean;
	}

	let { open = $bindable(false), table, inline }: Props = $props();
</script>

<FilePane
	bind:open
	{inline}
	file={table}
	itemKey={tableKey(table.id)}
	testid="library-saved-table"
	authorLabel={t('library.author')}
	text={async () => packedTableText(table, await keptPictures.packed(table))}
	main={{
		value: 'use',
		label: t('library.openTable'),
		icon: 'deal',
		onSelect: () => {
			opening.send({ table });
			void goto(resolve('/open-table'));
		}
	}}
	edit={entry('edit', () => void goto(resolve(`/game-designer#table=${table.id}`)))}
	remove={{
		confirm: t('library.deleteItemConfirm', { name: table.name }),
		onConfirm: () => void savedTables.remove(table.id)
	}}
>
	{#snippet facts()}
		<dt>{t('library.tablePieces')}</dt>
		<dd>{table.pieces.length}</dd>
		{#if table.players}
			<dt>{t('table-maker.players')}</dt>
			<dd>{t('library.tablePlayers', { ...table.players })}</dd>
		{/if}
	{/snippet}
</FilePane>
