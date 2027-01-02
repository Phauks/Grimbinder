<script lang="ts">
	import type { ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
	import type { TableLayout } from '#lib/core/tabletop-simulator/to-table.ts';
	import { hostRoom } from '#lib/features/room/host-storage.ts';
	import { tableImport } from '#lib/features/tabletop-simulator/table-import.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { tableOpening } from './table-opening.svelte.ts';

	/**
	 * Opens the imported Tabletop Simulator table that is on its way here, once the room is ready
	 * for it (`tableOpening`): asks first when there are pieces on the table already.
	 */
	interface Props {
		/** The room the table stands in, once it does. */
		code: string | undefined;
		/** Whether anything is on the table. */
		taken: boolean;
		/** It is out with its pictures; with what its scripts need, when it has any. */
		onopened: (scripts: ScriptSource | undefined) => void;
	}
	let { code, taken, onopened }: Props = $props();

	const next = $derived(code ? tableImport.opening : undefined);

	$effect(() => {
		if (code) start(tableImport.resume(code), true);
	});
	$effect(() => {
		if (next && !taken) open();
	});
	$effect(() => {
		const opened = code && !tableOpening.in(code) ? tableOpening.takeOpened(code) : undefined;
		if (opened) onopened(opened.scripts);
	});

	const open = () => start(tableImport.takeOpening());
	function start(layout: TableLayout | undefined, out = false) {
		const key = hostRoom.read()?.key;
		if (layout && code && key) void tableOpening.open(layout, { code, key }, out);
	}
</script>

<ConfirmDialog
	bind:open={() => !!next && taken, (open) => void (!open && tableImport.takeOpening())}
	title={t('open-table.replace', { name: next?.name || t('table-import.unnamed') })}
	description={t('open-table.replaceLine')}
	danger
	onConfirm={open}
/>
