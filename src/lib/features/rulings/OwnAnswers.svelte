<script lang="ts">
	import {
		cleanPicks,
		MAX_OWN_PICKS,
		MAX_PICK
	} from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';

	/** The Storyteller's own answers to choose from: at least two, kept only on Confirm. */
	interface Props {
		open: boolean;
		answers: readonly string[];
		onConfirm: (answers: string[]) => void;
	}
	let { open = $bindable(), answers, onConfirm }: Props = $props();

	let rows = $state.raw<string[]>([]);
	$effect(() => {
		if (open) rows = answers.length ? [...answers] : ['', ''];
	});
	const written = $derived(cleanPicks(rows) ?? []);

	function confirm(): void {
		if (!written.length) return;
		onConfirm(written);
		open = false;
	}
</script>

<Dialog bind:open title={t('rulings.kind.list')}>
	<form
		onsubmit={(event) => {
			event.preventDefault();
			confirm();
		}}
	>
		<TextListField
			label={t('rulings.picks')}
			values={rows}
			maxlength={MAX_PICK}
			max={MAX_OWN_PICKS}
			onChange={(values) => (rows = values)}
			rowLabel={(number) => t('rulings.pick', { number })}
			removeLabel={(number) => t('rulings.pick.remove', { number })}
			addLabel={t('rulings.pick.add')}
		/>
		<ModalActions onCancel={() => (open = false)} submit disabled={!written.length} />
	</form>
</Dialog>

<style>
	form {
		display: grid;
		gap: var(--space-3);
	}
</style>
