<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';

	/**
	 * Asks before a Workshop download replaces something else in the Library with the same id
	 * (security review W6): open while `name`, the Library item it would replace, is set.
	 */
	interface Props {
		name: string | undefined;
		onConfirm: () => void;
	}
	let { name = $bindable(), onConfirm }: Props = $props();
</script>

<ConfirmDialog
	bind:open={() => name !== undefined, (open) => !open && (name = undefined)}
	title={t('workshop.replaceTitle', { name: name ?? '' })}
	description={t('workshop.replaceText', { name: name ?? '' })}
	danger
	{onConfirm}
/>
