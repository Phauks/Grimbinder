<script lang="ts">
	import type { ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
	import type { TableLayout } from '#lib/core/tabletop-simulator/to-table.ts';
	import { hostRoom } from '#lib/features/room/host-storage.ts';
	import { tableImport } from '#lib/features/tabletop-simulator/table-import.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import { tableOpening } from './table-opening.svelte.ts';

	/**
	 * Opens the imported Tabletop Simulator table that is on its way here, once the room is ready
	 * for it, and shows how far it is (`tableOpening`): asks first when there are pieces on the
	 * table already.
	 */
	interface Props {
		/** The room the table stands in, once it does. */
		code: string | undefined;
		/** Whether anything is on the table. */
		taken: boolean;
		/** It is out; with what its scripts need, when it has any. */
		onopened: (scripts: ScriptSource | undefined) => void;
	}
	let { code, taken, onopened }: Props = $props();

	const next = $derived(code ? tableImport.opening : undefined);
	const current = $derived(tableOpening.in(code));
	const { done, all } = $derived(tableOpening);
	const nameOf = (layout: TableLayout | undefined) => layout?.name || t('table-import.unnamed');

	$effect(() => {
		if (code && !taken) tableImport.resume(code);
	});
	$effect(() => {
		if (next && !taken) open();
	});
	$effect(() => {
		const opened = code && !current ? tableOpening.takeOpened(code) : undefined;
		if (opened) onopened(opened.scripts);
	});

	function open() {
		const key = hostRoom.read()?.key;
		const layout = tableImport.takeOpening();
		if (layout && code && key) void tableOpening.open(layout, { code, key });
	}
</script>

<ConfirmDialog
	bind:open={() => !!next && taken, (open) => void (!open && tableImport.takeOpening())}
	title={t('open-table.replace', { name: nameOf(next) })}
	description={t('open-table.replaceLine')}
	danger
	onConfirm={open}
/>
<Dialog
	open={!!current}
	title={t('open-table.opening', { name: nameOf(current) })}
	closeButton={false}
	beforeClose={() => false}
>
	<div class="opening" data-testid="open-table-opening">
		<Meter have={done} of={all} />
		<p role="status">{t('open-table.openingLine', { done, all })}</p>
	</div>
</Dialog>

<style>
	.opening {
		display: grid;
		gap: var(--space-3);
	}
	p {
		margin: 0;
	}
</style>
