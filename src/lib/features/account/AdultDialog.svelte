<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { adultCheck } from './adult-check.svelte.ts';

	let adult = $state(false);

	// Each question starts unticked: saying so is always the person's own tap.
	$effect(() => {
		if (adultCheck.asking) adult = false;
	});

	/** Closed any other way than Confirm counts as no; Confirm answers first. */
	function isOpen(): boolean {
		return adultCheck.asking;
	}
	function setOpen(value: boolean): void {
		if (!value) queueMicrotask(() => adultCheck.answer(false));
	}
</script>

<!-- Asked once per account, before its first public game or forum post (adult-check.svelte.ts). -->
<ConfirmDialog
	bind:open={isOpen, setOpen}
	title={t('account.adult.title')}
	disabled={!adult}
	onConfirm={() => adultCheck.answer(true)}
>
	<p>
		{adultCheck.reason === 'forum' ? t('account.adult.forum') : t('account.adult.body')}
	</p>
	<Toggle label={t('account.adult.confirm')} checked={adult} onChange={(on) => (adult = on)} />
</ConfirmDialog>
