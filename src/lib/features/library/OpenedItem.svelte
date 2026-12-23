<script lang="ts">
	import type { GameData } from '#lib/core/data/index.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CharacterPane from './CharacterPane.svelte';
	import CollectionPane from './CollectionPane.svelte';
	import { storeItemAt } from './item-files.ts';
	import ItemPane from './ItemPane.svelte';
	import type { LibraryContents } from './library-contents.svelte.ts';
	import ScriptPane from './ScriptPane.svelte';
	import StorePane from './StorePane.svelte';

	/** The Library item at `itemKey`, in its kind's pane; beside the list, one saying None. */
	interface Props {
		open?: boolean;
		itemKey: string | undefined;
		contents: LibraryContents;
		data: GameData | undefined;
		inline: boolean;
		/** The item it became, after Change kind. */
		onchanged?: (key: string) => void;
	}

	let { open = $bindable(false), itemKey, contents, data, inline, onchanged }: Props = $props();
	const script = $derived(contents.script(itemKey));
	const saved = $derived(contents.character(itemKey));
	const collection = $derived(contents.collection(itemKey));
</script>

{#if script}
	<ScriptPane bind:open row={script} {data} {inline} {onchanged} />
{:else if saved}
	<CharacterPane bind:open {saved} {data} {inline} {onchanged} />
{:else if collection}
	<CollectionPane bind:open {collection} {data} {inline} {onchanged} />
{:else if itemKey && storeItemAt(itemKey)}
	<StorePane bind:open {itemKey} {data} {inline} />
{:else if inline}
	<ItemPane title={t('library.pane')} inline><NoneState /></ItemPane>
{/if}
