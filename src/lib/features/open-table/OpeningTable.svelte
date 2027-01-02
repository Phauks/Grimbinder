<script lang="ts">
	import { screenPictures } from '#lib/core/tabletop-simulator/screen-pictures.ts';
	import { hostRoom } from '#lib/features/room/host-storage.ts';
	import { needsSignIn } from './sheet.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { keepLinks } from './kept-links.ts';
	import { fileScripts, type FileScripts } from './kept-scripts.ts';
	import { opening, type Opening } from './opening.svelte.ts';
	import { openInRoom, tableCopies } from './room-pictures.ts';

	/**
	 * Opens the kept table that is on its way here, once the room is ready for it: asks first when there are pieces on the table already, then copies its pictures.
	 */
	interface Props {
		/** The room the table stands in, once it does. */
		code: string | undefined;
		/** The room's own id for its table. */
		place: string | undefined;
		/** Whether anything is on the table. */
		taken: boolean;
		/** It is out; with what its scripts need, when it has any. */
		onopened: (scripts: FileScripts | undefined) => void;
	}
	let { code, place, taken, onopened }: Props = $props();

	const next = $derived(code ? opening.waiting : undefined);
	let current = $state.raw<Opening>();
	let done = $state(0);
	let all = $state(0);
	const nameOf = (next: Opening | undefined) => next?.table.name ?? '';

	$effect(() => {
		if (next && !taken && !current) void open();
	});

	async function open() {
		const key = hostRoom.read()?.key;
		const taking = opening.take();
		if (!taking || !code || !place || !key) return;
		const { table, leftOut, lostCards } = taking;
		current = taking;
		done = 0;
		const scripts = await fileScripts(table.id);
		const screens = scripts ? screenPictures(scripts.source.json) : [];
		const wanted = tableCopies(table.pieces, screens);
		all = wanted.length;
		const there = await openInRoom(table, screens, { code, key }, (count) => (done = count));
		current = undefined;
		if (!there) return void toast(t('open-table.openFailed'), t('open-table.openFailedLine'));
		const { missing, links, screens: pictures, copies } = there;
		await keepLinks({ table: place, links, ...(table.imported ? { imported: true } : {}) });
		const lines = [
			lostCards ? t('open-table.lostCards', { count: lostCards }) : '',
			missing ? t('open-table.noPictures', { count: missing }) : '',
			needsSignIn(wanted.map(({ link }) => link)) ? t('table-import.signIn') : '',
			leftOut ? t('open-table.leftOut', { count: leftOut }) : ''
		];
		onopened(scripts && { ...scripts, source: { ...scripts.source, pictures, copies } });
		toast(t('open-table.opened'), lines.filter(Boolean).join(' '));
	}
</script>

<ConfirmDialog
	bind:open={
		() => !!next && taken && !current, (open) => void (!open && !current && opening.take())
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
