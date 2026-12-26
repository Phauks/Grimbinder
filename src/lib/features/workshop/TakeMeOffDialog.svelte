<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';

	/** Asks before someone takes their own name off an item for good. */
	interface Props {
		open: boolean;
		/** The item's name. */
		name: string;
		onConfirm: () => void;
	}
	let { open = $bindable(), name, onConfirm }: Props = $props();
</script>

<ConfirmDialog
	bind:open
	title={t('credits.takeMeOff')}
	description={t('credits.takeMeOffConfirm', { name })}
	danger
	{onConfirm}
/>
