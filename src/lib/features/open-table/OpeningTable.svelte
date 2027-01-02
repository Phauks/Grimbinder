<script lang="ts">
	import { hasScripts, type ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
	import type { TableLayout } from '#lib/core/tabletop-simulator/to-table.ts';
	import { screenPictures } from '#lib/core/tabletop-simulator/screen-pictures.ts';
	import { hostRoom } from '#lib/features/room/host-storage.ts';
	import { needsSignIn } from '#lib/features/tabletop-simulator/sheet.ts';
	import { openInRoom, tableCopies } from '#lib/features/tabletop-simulator/table-pictures.ts';
	import { tableImport } from '#lib/features/tabletop-simulator/table-import.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { importedJson } from './kept-scripts.ts';

	/**
	 * Opens the imported Tabletop Simulator table that is on its way here, once the room is ready
	 * for it: asks first when there are pieces on the table already, then copies its pictures.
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
	let current = $state.raw<TableLayout>();
	let done = $state(0);
	let all = $state(0);
	const nameOf = (layout: TableLayout | undefined) => layout?.name || t('table-import.unnamed');

	$effect(() => {
		if (next && !taken && !current) void open();
	});

	async function open() {
		const key = hostRoom.read()?.key;
		const layout = tableImport.takeOpening();
		if (!layout || !code || !key) return;
		current = layout;
		done = 0;
		const json = await importedJson();
		const screens = json ? screenPictures(json) : [];
		const wanted = tableCopies(layout, screens);
		all = wanted.length;
		const made = await openInRoom(layout, screens, { code, key }, (count) => (done = count));
		current = undefined;
		if (!made) return void toast(t('open-table.openFailed'), t('open-table.openFailedLine'));
		const { missing, screens: pictures, copies } = made;
		const lines = [
			layout.lostCards ? t('open-table.lostCards', { count: layout.lostCards }) : '',
			missing ? t('open-table.noPictures', { count: missing }) : '',
			needsSignIn(wanted.map(({ link }) => link)) ? t('table-import.signIn') : '',
			layout.leftOut ? t('open-table.leftOut', { count: layout.leftOut }) : ''
		];
		const { size, origin, far } = layout;
		const source = { size, origin, far, pictures, copies };
		onopened(json && hasScripts(json) ? { ...source, json } : undefined);
		toast(t('open-table.opened'), lines.filter(Boolean).join(' '));
	}
</script>

<ConfirmDialog
	bind:open={
		() => !!next && taken && !current,
		(open) => void (!open && !current && tableImport.takeOpening())
	}
	title={t('open-table.replace', { name: nameOf(next) })}
	description={t('open-table.replaceLine')}
	danger
	onConfirm={() => void open()}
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
