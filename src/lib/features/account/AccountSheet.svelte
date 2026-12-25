<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import AccountSettings from './AccountSettings.svelte';

	/**
	 * The account's settings over the Profile (Trevor, 2026-12-18, A): a sheet
	 * on a phone and a dialog on a computer, so the Profile stays where it was.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<BottomSheet bind:open title={t('account.title')}>
	<AccountSettings inSheet />
</BottomSheet>
