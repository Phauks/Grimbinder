<script lang="ts">
	import { MAX_BUTTON_WORDS } from '#lib/core/open-table/script-buttons.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/** Writing in a box that an imported table's scripts put out. */
	interface Props {
		/** The box being written in, if any: its name, what is in it and the most it takes. */
		box: { label?: string; value?: string; longest?: number; lines?: true } | undefined;
		onwrite: (text: string) => void;
		onclose: () => void;
	}
	let { box, onwrite, onclose }: Props = $props();
	let text = $derived(box?.value ?? '');

	function save() {
		onwrite(text.trim());
		onclose();
	}
</script>

<Dialog
	bind:open={() => !!box, (open) => void (!open && onclose())}
	title={box?.label || t('open-table.scripts.write')}
>
	<form
		onsubmit={(event) => {
			event.preventDefault();
			save();
		}}
	>
		<TextField
			label={t('open-table.scripts.write')}
			bind:value={text}
			maxlength={box?.longest ?? MAX_BUTTON_WORDS}
			multiline={box?.lines}
			oncommit={box?.lines ? undefined : save}
		/>
		<ModalActions submit onCancel={onclose} onConfirm={save} />
	</form>
</Dialog>
