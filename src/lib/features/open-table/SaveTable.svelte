<script lang="ts">
	import { MAX_TABLE_NAME } from '#lib/core/open-table/loaded.ts';
	import { readSavedTable } from '#lib/core/open-table/table-file.ts';
	import { hostRoom } from '#lib/features/room/host-storage.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { keepFileScripts } from './kept-scripts.ts';
	import { takeTable } from './save-table.ts';
	import { savedTables } from './saved-tables.svelte.ts';
	import { tableScripts } from './table-scripts.svelte.ts';

	/**
	 * Keeps the table that is out in the Library of the device that runs the room, always as a new
	 * one: a table half way through a game never takes the place of the one it was opened from.
	 */
	interface Props {
		code: string;
		/** The room's own id for its table. */
		place: string;
		/** What it was opened from, when it was. */
		name: string | undefined;
		disabled: boolean;
	}
	let { code, place, name, disabled }: Props = $props();

	let open = $state(false);
	let called = $state('');
	let saving = $state(false);
	let problem = $state('');

	function ask() {
		called = name ?? '';
		problem = '';
		open = true;
	}

	async function save() {
		const key = hostRoom.read()?.key;
		if (saving || !called.trim() || !key) return;
		saving = true;
		problem = '';
		try {
			const id = `table-${crypto.randomUUID()}`;
			const taken = await takeTable({ code, key }, place, { id, name: called });
			if (!taken.ok) return void (problem = t(`open-table.save.${taken.why}`));
			// As it will be read back, so what is listed now is what is there later.
			const read = readSavedTable(taken.table);
			if (!read.ok) return void (problem = t(`open-table.problem.${read.problem}`));
			await savedTables.add(read.table);
			const scripts = tableScripts.kept;
			if (scripts) await keepFileScripts(id, { source: scripts.source, saved: scripts.saved });
			open = false;
			const { missing } = taken;
			toast(
				t('open-table.save.done'),
				missing ? t('open-table.save.noPictures', { count: missing }) : undefined
			);
		} catch {
			problem = t('open-table.save.failed');
		} finally {
			saving = false;
		}
	}
</script>

<ActionRow icon="save" label={t('open-table.save')} {disabled} onclick={ask} />
<Dialog bind:open title={t('open-table.save')}>
	<TextField
		label={t('open-table.save.name')}
		bind:value={called}
		maxlength={MAX_TABLE_NAME}
		oncommit={() => {
			void save();
			return false;
		}}
	/>
	<p role="alert">{problem}</p>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void save()}
			disabled={saving || !called.trim()}
		/>
	{/snippet}
</Dialog>

<style>
	/* Its line is kept while there is nothing to say, so a problem moves nothing. */
	p {
		min-height: 1.5em;
		margin: var(--space-3) 0 0;
	}
</style>
