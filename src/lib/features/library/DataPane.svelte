<script lang="ts">
	import type { DataPack } from '#lib/core/word-games/data-pack.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { dataPacks } from '#lib/features/word-games/data-packs.svelte.ts';
	import PackContents from '#lib/features/word-games/PackContents.svelte';
	import FilePane from './FilePane.svelte';
	import { entry } from './item-actions.ts';
	import { dataKey } from './library-items.ts';

	/**
	 * A data pack in the Library's pane: its lists and questions, and Edit, Download, Publish to
	 * the Workshop and Delete.
	 */
	interface Props {
		open?: boolean;
		pack: DataPack;
		inline: boolean;
	}

	let { open = $bindable(false), pack, inline }: Props = $props();
	let editing = $state(false);
</script>

<FilePane
	bind:open
	{inline}
	file={pack}
	itemKey={dataKey(pack.id)}
	testid="library-data"
	authorLabel={t('library.author')}
	text={() => JSON.stringify(pack)}
	edit={entry('edit', () => (editing = true))}
	publish={{ kind: 'data-pack', file: pack }}
	remove={{
		confirm: t('library.deleteItemConfirm', { name: pack.name }),
		onConfirm: () => dataPacks.remove(pack.id)
	}}
>
	<PackContents {pack} />
</FilePane>

{#if editing}<LazyDialog
		load={() => import('#lib/features/word-games/DataPackDialog.svelte')}
		bind:open={editing}
		{pack}
	/>{/if}
