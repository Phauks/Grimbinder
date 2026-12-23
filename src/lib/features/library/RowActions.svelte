<script lang="ts">
	import type { GameData } from '#lib/core/data/index.ts';
	import { setRowMenu, type ItemActions } from './item-actions.ts';
	import LabelsDialog from './LabelsDialog.svelte';
	import type { LibraryContents } from './library-contents.svelte.ts';
	import OpenedItem from './OpenedItem.svelte';

	/**
	 * What a row's ⋯ needs of its item without opening it (Trevor, 2026-12-23: a ⋯ on every row
	 * "with Play, Edit, Move, Delete in words"): the item's pane, undrawn, telling its actions
	 * and holding the dialogs they open.
	 */
	interface Props {
		itemKey: string;
		contents: LibraryContents;
		data: GameData | undefined;
		/** The item's own actions, whenever they change. */
		onactions: (actions: ItemActions) => void;
		onchanged?: (key: string) => void;
	}

	let { itemKey, contents, data, onactions, onchanged }: Props = $props();
	setRowMenu((actions) => onactions(actions));

	let labelling = $state(false);
	export function editLabels() {
		labelling = true;
	}
</script>

<OpenedItem {itemKey} {contents} {data} inline={false} {onchanged} />
<LabelsDialog bind:open={labelling} {itemKey} />
